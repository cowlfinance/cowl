/* cowl deploy page: sends each contract-creation transaction through the user's own wallet.
   No key ever reaches this page. Results are kept in localStorage and posted to serve.py,
   which writes deployed.json next to this file. */
(() => {
  const CHAIN = {
    id: 4663, hex: '0x1237', name: 'Robinhood Chain',
    rpcs: ['https://robinhood.drpc.org', 'https://robinhood-rpc.publicnode.com'],
    explorer: 'https://robinhoodchain.blockscout.com',
    currency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
  };
  const SEL = {
    approve: '095ea7b3', allowance: 'dd62ed3e', balanceOf: '70a08231', transfer: 'a9059cbb',
    notifyRewardAmount: '3c6b16ab', lockToken: '15d7f88b', lockNft: '837ea292', getApproved: '081812fc',
  };
  // ?token=0x…  the token was launched elsewhere (on Pons): only staking (and optional vesting) is deployed for it
  // ?lock=0x…   the CowlLock already on-chain, reused: it takes any token and any position NFT
  const Q = new URLSearchParams(location.search);
  const qAddr = (k) => (/^0x[0-9a-fA-F]{40}$/.test(Q.get(k) || '') ? Q.get(k) : '');
  const TOKEN = qAddr('token'), LOCK = qAddr('lock');
  const KEY = 'cowl.deploy.' + CHAIN.id + (TOKEN ? '.' + TOKEN.toLowerCase() : '');
  const $ = (s) => document.querySelector(s);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  let provider = null;
  let account = null;
  let busy = false;
  let state = load();
  if (TOKEN) {
    state.token = TOKEN;
    state.out.COWL = { contract: 'launched token', address: TOKEN, external: true };
    if (LOCK) state.out.lock = { contract: 'CowlLock', address: LOCK, external: true };
  }
  // which steps this run deploys: for a launched token, not the token itself, not a lock that exists, and no governor (it needs a token with votes)
  const shown = (s) => !(TOKEN && (s.key === 'COWL' || s.key === 'governor' || (s.key === 'lock' && LOCK)));

  function load() {
    try { return JSON.parse(localStorage.getItem(KEY)) || { out: {} }; } catch { return { out: {} }; }
  }
  function save() {
    localStorage.setItem(KEY, JSON.stringify(state));
    fetch('/deployed' + (TOKEN ? '?token=' + TOKEN : ''), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(state) }).catch(() => {});
  }

  // ------------------------------------------------------------------ encoding
  const isAddr = (a) => /^0x[0-9a-fA-F]{40}$/.test(a || '');
  function word(type, v) {
    if (type === 'address') {
      if (!isAddr(v)) throw new Error('Not an address: ' + (v || '(empty)'));
      return v.slice(2).toLowerCase().padStart(64, '0');
    }
    const n = BigInt(v);
    if (n < 0n) throw new Error('Negative number');
    const h = n.toString(16);
    if (h.length > 64) throw new Error('Number too large');
    return h.padStart(64, '0');
  }
  const encode = (args) => args.map(([t, v]) => word(t, v)).join('');
  const call = (sel, args) => '0x' + sel + encode(args);
  function units(s, dec = 18) {
    s = String(s || '').trim().replace(/[,_\s]/g, '');
    if (!/^\d+(\.\d+)?$/.test(s)) throw new Error('Not an amount: ' + (s || '(empty)'));
    const [i, f = ''] = s.split('.');
    if (f.length > dec) throw new Error('Too many decimals');
    const v = BigInt(i) * 10n ** BigInt(dec) + BigInt((f + '0'.repeat(dec)).slice(0, dec));
    if (v === 0n) throw new Error('Amount must be more than zero');
    return v;
  }
  function fmt(v, dec = 18) {
    const s = v.toString().padStart(dec + 1, '0');
    const i = s.slice(0, -dec).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    const f = s.slice(-dec).replace(/0+$/, '').slice(0, 4);
    return f ? i + '.' + f : i;
  }
  function dateToTs(id) {
    const v = $(id).value;
    if (!v) throw new Error('Pick a date');
    const ts = Math.floor(Date.parse(v + 'T00:00:00Z') / 1000);
    if (ts <= Date.now() / 1000) throw new Error('The date must be in the future');
    return ts;
  }

  // ------------------------------------------------------------------ the contracts
  const addrOr = (id) => ($(id).value.trim() || account);
  const STEPS = [
    { key: 'COWL', name: 'Cowl', title: 'COWL token', what: '100,000,000 COWL, fixed. No owner, no mint, no fees.',
      args: () => [['address', addrOr('#recipient')]] },
    { key: 'staking', name: 'CowlStaking', title: 'Staking', what: 'Stake COWL, earn COWL.',
      args: () => [['address', need('COWL')], ['address', need('COWL')], ['address', addrOr('#stakingOwner')]] },
    { key: 'lock', name: 'CowlLock', title: 'Lock', what: 'Public time-locks for COWL and LP positions. No admin.',
      args: () => [] },
    { key: 'governor', name: 'CowlGovernor', title: 'Governor', what: 'COWL holders propose and vote.',
      args: () => [['address', need('COWL')]] },
    { key: 'vesting', name: 'CowlVesting', title: 'Team vesting', what: 'Optional. Linear release with a cliff.', optional: true,
      args: () => {
        const start = dateToTsAny('#vStart');
        const months = (id) => { const m = Number($(id).value); if (!(m >= 0)) throw new Error('Months must be a number'); return Math.round(m * 30.4375 * 86400); };
        const dur = months('#vMonths'), cliff = months('#vCliff');
        if (dur === 0) throw new Error('Vesting length must be more than zero');
        if (cliff > dur) throw new Error('The cliff cannot be longer than the vesting');
        return [['address', $('#vBen').value.trim()], ['uint64', start], ['uint64', dur], ['uint64', cliff]];
      } },
  ];
  function dateToTsAny(id) {
    const v = $(id).value;
    if (!v) throw new Error('Pick a start date');
    return Math.floor(Date.parse(v + 'T00:00:00Z') / 1000);
  }
  function need(key) {
    const a = state.out[key] && state.out[key].address;
    if (!a) throw new Error('Deploy ' + key + ' first');
    return a;
  }

  // ------------------------------------------------------------------ wallet
  const wallets = [];
  window.addEventListener('eip6963:announceProvider', (e) => {
    if (!wallets.some((w) => w.info.uuid === e.detail.info.uuid)) wallets.push(e.detail);
    renderWallets();
  });
  // some wallets announce late: ask again for a few seconds
  [0, 400, 1200, 3000].forEach((ms) => setTimeout(() => { window.dispatchEvent(new Event('eip6963:requestProvider')); renderWallets(); }, ms));

  function renderWallets() {
    const box = $('#wallets');
    if (account) { box.innerHTML = ''; return; }
    const list = wallets.length ? wallets : (window.ethereum ? [{ info: { name: 'Browser wallet', uuid: 'legacy' }, provider: window.ethereum }] : []);
    if (!list.length) { box.innerHTML = '<span class="sub">No wallet found in this browser. Open this page in the browser that has your wallet.</span>'; return; }
    box.innerHTML = '';
    for (const w of list) {
      const b = document.createElement('button');
      b.textContent = 'Connect ' + w.info.name;
      b.onclick = () => connect(w.provider).catch(fail);
      box.appendChild(b);
    }
  }

  const req = (method, params = []) => provider.request({ method, params });

  async function connect(p) {
    provider = p;
    const accs = await req('eth_requestAccounts');
    account = accs[0];
    await ensureChain();
    if (provider.on) {
      provider.on('accountsChanged', (a) => { account = a[0] || null; refresh(); });
      provider.on('chainChanged', () => refresh());
    }
    log('Connected ' + account);
    refresh();
  }

  async function ensureChain() {
    const id = parseInt(await req('eth_chainId'), 16);
    if (id === CHAIN.id) return;
    try {
      await req('wallet_switchEthereumChain', [{ chainId: CHAIN.hex }]);
    } catch (e) {
      if (e && (e.code === 4902 || /unrecognized|not been added|unknown chain/i.test(e.message || ''))) {
        await req('wallet_addEthereumChain', [{ chainId: CHAIN.hex, chainName: CHAIN.name, nativeCurrency: CHAIN.currency, rpcUrls: CHAIN.rpcs, blockExplorerUrls: [CHAIN.explorer] }]);
      } else throw e;
    }
    if (parseInt(await req('eth_chainId'), 16) !== CHAIN.id) throw new Error('Switch your wallet to Robinhood Chain');
  }

  async function waitReceipt(hash) {
    for (let i = 0; i < 240; i++) {
      const r = await req('eth_getTransactionReceipt', [hash]);
      if (r) {
        if (r.status !== '0x1') throw new Error('Transaction failed: ' + hash);
        return r;
      }
      await sleep(1500);
    }
    throw new Error('No receipt after 6 minutes: ' + hash);
  }

  async function send(tx, label) {
    if (!account) throw new Error('Connect a wallet first');
    await ensureChain();
    log(label + ': approve it in your wallet…');
    const hash = await req('eth_sendTransaction', [{ from: account, ...tx }]);
    log(label + ': sent ' + hash);
    const r = await waitReceipt(hash);
    log(label + ': confirmed in block ' + parseInt(r.blockNumber, 16) + ', gas ' + parseInt(r.gasUsed, 16).toLocaleString());
    return r;
  }

  async function read(to, data) {
    return BigInt(await req('eth_call', [{ to, data }, 'latest']));
  }

  // ------------------------------------------------------------------ actions
  async function deploy(step) {
    const args = step.args();
    const enc = encode(args);
    const r = await send({ data: window.ARTIFACTS[step.name].bytecode + enc }, 'Deploy ' + step.title);
    const address = r.contractAddress;
    const code = await req('eth_getCode', [address, 'latest']);
    if (!code || code === '0x') throw new Error('No code at ' + address);
    state.chainId = CHAIN.id;
    state.deployer = account;
    state.out[step.key] = {
      contract: step.name, address, tx: r.transactionHash, block: parseInt(r.blockNumber, 16),
      gasUsed: parseInt(r.gasUsed, 16), args: args.map(([t, v]) => [t, String(v)]), constructorArgs: '0x' + enc,
    };
    save();
    log(step.title + ' is at ' + address);
    render();
  }

  async function approveIfNeeded(token, spender, amount, label) {
    const have = await read(token, call(SEL.allowance, [['address', account], ['address', spender]]));
    if (have >= amount) return;
    await send({ to: token, data: call(SEL.approve, [['address', spender], ['uint256', amount]]) }, label + ' · allow');
  }

  async function balanceCheck(amount) {
    const bal = await read(need('COWL'), call(SEL.balanceOf, [['address', account]]));
    if (bal < amount) throw new Error('This wallet has ' + fmt(bal) + ' COWL, less than ' + fmt(amount));
  }

  const actions = {
    async fund() {
      const amt = units($('#fundAmt').value);
      await balanceCheck(amt);
      await approveIfNeeded(need('COWL'), need('staking'), amt, 'Fund rewards');
      await send({ to: need('staking'), data: call(SEL.notifyRewardAmount, [['uint256', amt]]) }, 'Fund rewards');
      (state.after = state.after || []).push({ action: 'fundRewards', amount: amt.toString() });
      save();
    },
    async lockT() {
      const amt = units($('#lockAmt').value);
      const at = dateToTs('#lockDate');
      await balanceCheck(amt);
      await approveIfNeeded(need('COWL'), need('lock'), amt, 'Lock COWL');
      await send({ to: need('lock'), data: call(SEL.lockToken, [['address', need('COWL')], ['uint256', amt], ['uint64', at], ['address', account]]) }, 'Lock COWL');
      (state.after = state.after || []).push({ action: 'lockToken', amount: amt.toString(), unlockAt: at });
      save();
    },
    async lockN() {
      const nft = $('#nftAddr').value.trim();
      if (!isAddr(nft)) throw new Error('Enter the position NFT contract address');
      const raw = $('#nftId').value.trim();
      if (!/^\d+$/.test(raw)) throw new Error('Enter the position id, a whole number');
      const id = BigInt(raw);
      const at = dateToTs('#nftDate');
      const approved = '0x' + (await read(nft, call(SEL.getApproved, [['uint256', id]]))).toString(16).padStart(40, '0');
      if (approved.toLowerCase() !== need('lock').toLowerCase()) {
        await send({ to: nft, data: call(SEL.approve, [['address', need('lock')], ['uint256', id]]) }, 'Lock position · allow');
      }
      await send({ to: need('lock'), data: call(SEL.lockNft, [['address', nft], ['uint256', id], ['uint64', at], ['address', account]]) }, 'Lock position');
      (state.after = state.after || []).push({ action: 'lockNft', nft, id: id.toString(), unlockAt: at });
      save();
    },
    async fundV() {
      const amt = units($('#vestAmt').value);
      await balanceCheck(amt);
      await send({ to: need('COWL'), data: call(SEL.transfer, [['address', need('vesting')], ['uint256', amt]]) }, 'Fund vesting');
      (state.after = state.after || []).push({ action: 'fundVesting', amount: amt.toString() });
      save();
    },
  };

  async function run(fn) {
    if (busy) return;
    busy = true; render();
    try { await fn(); } catch (e) { fail(e); } finally { busy = false; render(); }
  }

  // ------------------------------------------------------------------ view
  function log(msg, err) {
    const d = document.createElement('div');
    if (err) d.className = 'err';
    d.textContent = new Date().toLocaleTimeString() + '  ' + msg;
    $('#log').prepend(d);
  }
  function fail(e) {
    const m = (e && (e.data && e.data.message)) || (e && e.message) || String(e);
    log(e && e.code === 4001 ? 'You rejected it in your wallet.' : m, true);
  }

  async function refresh() {
    if (!account) { $('#who').textContent = 'Not connected.'; renderWallets(); render(); return; }
    let line = '<span class="addr">' + account + '</span>';
    try {
      const id = parseInt(await req('eth_chainId'), 16);
      const bal = BigInt(await req('eth_getBalance', [account, 'latest']));
      line += '<div class="sub">' + (id === CHAIN.id ? 'Robinhood Chain' : '<b style="color:var(--red)">Wrong network (' + id + ')</b>') + ' · ' + fmt(bal) + ' ETH</div>';
    } catch (e) { /* shown on next action */ }
    $('#who').innerHTML = line;
    renderWallets();
    render();
  }

  function render() {
    const vest = $('#wantVesting').checked;
    $('#vest').hidden = !vest;
    const box = $('#steps');
    box.innerHTML = '';
    STEPS.forEach((s, i) => {
      if (!shown(s) || (s.optional && !vest && !state.out[s.key])) return;
      const o = state.out[s.key];
      const el = document.createElement('div');
      el.className = 'card step' + (o ? ' done' : '');
      el.innerHTML = '<div class="dot">' + (o ? '✓' : i + 1) + '</div><div><b>' + s.title + '</b> <span class="sub">' + s.name + '</span><div class="sub">' +
        (o ? '<a class="addr" target="_blank" rel="noopener" href="' + CHAIN.explorer + '/address/' + o.address + '">' + o.address + '</a>' : s.what) + '</div></div>';
      const b = document.createElement('button');
      b.textContent = o ? 'Done' : 'Deploy';
      b.disabled = !!o || busy || !account;
      b.onclick = () => run(() => deploy(s));
      el.appendChild(b);
      box.appendChild(el);
    });
    const left = STEPS.filter((s) => shown(s) && !state.out[s.key] && (!s.optional || vest));
    $('#all').disabled = busy || !account || !left.length;
    $('#all').textContent = left.length ? 'Deploy what is left (' + left.length + ')' : 'All deployed';
    $('#fund').disabled = busy || !account || !state.out.staking;
    $('#lockT').disabled = busy || !account || !state.out.lock;
    $('#lockN').disabled = busy || !account || !state.out.lock;
    $('#fundV').disabled = busy || !account || !state.out.vesting;
    const keys = Object.keys(state.out);
    $('#cfg').textContent = keys.length
      ? 'contracts: {\n' + keys.map((k) => "  " + k + ": '" + state.out[k].address + "',").join('\n') + '\n}'
      : 'Nothing deployed yet.';
  }

  $('#all').onclick = () => run(async () => {
    for (const s of STEPS) {
      if (!shown(s) || state.out[s.key] || (s.optional && !$('#wantVesting').checked)) continue;
      await deploy(s);
    }
    log('All contracts deployed.');
  });
  $('#reset').onclick = () => {
    if (!Object.keys(state.out).length || confirm('Forget the addresses from this run on this page? The contracts stay on-chain.')) {
      localStorage.removeItem(KEY); location.reload();
    }
  };
  $('#wantVesting').onchange = render;
  if (TOKEN) {
    document.title = 'Staking for $COWL';
    $('h1').innerHTML = 'Staking for <b>$COWL</b>';
    $('.lead').innerHTML = 'Deploys cowl staking for the token launched on Pons, <a target="_blank" rel="noopener" href="' + CHAIN.explorer + '/token/' + TOKEN + '">' + TOKEN + '</a>, from your own wallet: one transaction. ' +
      (LOCK ? 'The lock contract already on-chain is reused. ' : '') + 'This page never sees your key.';
    for (const n of [$('#recipient'), document.querySelector('label[for=recipient]'), $('#nftAddr').closest('.card')]) n.style.display = 'none';
    document.querySelector('.card.warn').innerHTML = '<b>Before you start.</b> This sends a real transaction on Robinhood Chain (chain id 4663): one contract, about 1.2 million gas, well under 0.0001 ETH at 0.02 gwei. Keep a little ETH on Robinhood Chain in this wallet.';
    $('#savedTo').textContent = 'deploy/launch-' + TOKEN.toLowerCase() + '.json';
  }
  for (const k of Object.keys(actions)) $('#' + k).onclick = () => run(actions[k]);
  render();
})();
