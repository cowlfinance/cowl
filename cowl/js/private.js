/* cowl private: shield, send privately and unshield ETH or $COWL on Robinhood Chain, in tacit's open-source EVM
   pool (github.com/src-company/tacit, MIT). The pool contracts are tacit's, deployed by tacit; cowl runs none of them
   and holds nothing. Proofs are made in this browser (snarkjs, Groth16, tacit's 176-contribution ceremony files,
   checked against their SHA-256 pins before use). The private key that opens a balance is derived from one message
   the user's own wallet signs, and stays in this page's memory: it is never stored, sent, or shown to cowl.
   Inside the pool the chain sees that notes moved, not who paid whom or how much. */
(() => {
  const C = window.CONFIG, U = window.Cowl, W = window.Wallet, T = C.ticker;
  const PP = C.privatePools || {};           // { ETH: { pool, router, asset, deployBlock, relay }, COWL: { … } }
  const BUNDLE = C.privateBundle || '/js/vendor/cowl-pool-wallet.js';
  const ART = C.privateArtifacts || '/pool/';
  const SCOUT = C.chain.explorer + '/api';
  const RE_ADDR = /^0x[0-9a-fA-F]{40}$/;
  const MSG = 'cowl private balance\n\nSign this to open your private balance on Robinhood Chain at cowl.pw.\n\nIt sends nothing and costs nothing. The same wallet always opens the same balance. Sign it only on cowl.pw.';

  const hexOf = (b) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('');
  const bytesOf = (h) => Uint8Array.from(String(h).replace(/^0x/, '').match(/../g) || [], (x) => parseInt(x, 16));
  const sha = async (b) => new Uint8Array(await crypto.subtle.digest('SHA-256', b));
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const show = (wei) => U.amt(Number(wei) / 1e18);
  const parse = (txt) => U.live.parse(txt);

  /* ── chain reads: logs from Blockscout (any range, 1,000 a page), the rest from the public RPCs ── */
  /* Logs come from Blockscout, which serves any block range. Its v1 API (eth_getLogs-style, 1,000 a page) is tried first; when it
     rate-limits ("Too many requests") past a few retries, the same logs are read from its v2 API (50 a page, newest first),
     which has its own limits. Either way the wallet gets normal RPC log objects, complete for the range asked. */
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const hex = (n) => '0x' + BigInt(n).toString(16);
  const BUSY = 'The explorer is busy. Try again in a minute.';
  async function scout(q) {
    for (let i = 0; ; i++) {
      let j = null;
      try { const r = await fetch(q); j = r.status === 429 ? null : await r.json(); } catch (e) { if (i >= 3) throw e; }
      if (j && !/too many requests/i.test(j.message || '')) return j;
      if (i >= 3) throw new Error(BUSY);
      await sleep(1200 * (i + 1));
    }
  }
  async function v1Logs(a, from, to, topic0) {
    const out = [];
    let lo = from;
    for (;;) {
      let q = `${SCOUT}?module=logs&action=getLogs&address=${a}&fromBlock=${lo}&toBlock=${to}`;
      if (topic0) q += `&topic0=${topic0}`;
      const j = await scout(q);
      const r = Array.isArray(j.result) ? j.result : [];
      if (j.status !== '1' && r.length === 0 && !/no (records|logs)/i.test(j.message || '')) throw new Error('Blockscout: ' + (j.message || 'no answer'));
      for (const l of r) out.push({ address: l.address, topics: (l.topics || []).filter(Boolean), data: l.data, blockNumber: l.blockNumber, blockHash: l.blockHash,
        transactionHash: l.transactionHash, transactionIndex: l.transactionIndex, logIndex: l.logIndex, removed: false });
      if (r.length < 1000) return out;
      const last = BigInt(r[r.length - 1].blockNumber);
      if (last === lo) throw new Error('Blockscout: over 1,000 logs in one block');
      lo = last; // the page ended inside this block: read it again; duplicates are dropped below
    }
  }
  async function v2Logs(a, from, to) {
    const out = [];
    let params = '', busy = 0;
    for (let page = 0; page < 2000; page++) {
      const r = await fetch(`${C.chain.explorer}/api/v2/addresses/${a}/logs${params}`);
      if (r.status === 429) { if (++busy > 6) throw new Error(BUSY); await sleep(1500 * busy); page--; continue; }
      if (!r.ok) throw new Error('Blockscout: HTTP ' + r.status);
      busy = 0;
      const j = await r.json();
      let older = false;
      for (const it of j.items || []) {
        const b = BigInt(it.block_number);
        if (b > to) continue;
        if (b < from) { older = true; break; }
        out.push({ address: (it.address && it.address.hash) || a, topics: (it.topics || []).filter(Boolean), data: it.data || '0x', blockNumber: hex(b), blockHash: it.block_hash,
          transactionHash: it.transaction_hash, transactionIndex: '0x0', logIndex: hex(it.index), removed: false });
      }
      if (older || !j.next_page_params) return out;
      params = '?' + new URLSearchParams(j.next_page_params).toString();
    }
    throw new Error('Blockscout: too many log pages');
  }
  async function scoutLogs(f) {
    const to = !f.toBlock || f.toBlock === 'latest' ? BigInt(await W.rpc('eth_blockNumber')) : BigInt(f.toBlock);
    const from = BigInt(f.fromBlock && f.fromBlock !== 'earliest' ? f.fromBlock : 0);
    const want = (f.topics || []).map((t) => (t == null ? null : (Array.isArray(t) ? t : [t]).map((x) => String(x).toLowerCase())));
    const match = (l) => want.every((alts, i) => !alts || alts.includes(String(l.topics[i] || '').toLowerCase()));
    const topic0 = want[0] && want[0].length === 1 ? want[0][0] : null;
    const out = [], seen = new Set();
    for (const a of Array.isArray(f.address) ? f.address : [f.address]) {
      let logs;
      try { logs = await v1Logs(a, from, to, topic0); } catch (e) { if (e.message !== BUSY) throw e; logs = await v2Logs(a, from, to); }
      for (const l of logs) {
        const k = l.transactionHash + ':' + BigInt(l.logIndex);
        if (seen.has(k) || !match(l)) continue;
        seen.add(k);
        out.push(l);
      }
    }
    const key = (l) => [BigInt(l.blockNumber), BigInt(l.logIndex)];
    return out.sort((x, y) => { const [bx, ix] = key(x), [by, iy] = key(y); return bx === by ? (ix < iy ? -1 : ix > iy ? 1 : 0) : (bx < by ? -1 : 1); });
  }
  // everything else through tacit's jsonRpc: a failed eth_call keeps the node's revert data, so a raced spend is proved again
  let rpcFn = null;
  const read = async (method, params = []) => {
    if (method === 'eth_getLogs') return scoutLogs(params[0] || {});
    if (!rpcFn) rpcFn = (await loadLib()).jsonRpc(C.chain.rpcs);
    return rpcFn(method, params);
  };
  // the block a pool was opened in (a token pool's history starts there), from the explorer once it is open
  async function deployBlockOf(P) {
    if (P.deployBlock != null) return P.deployBlock;
    const v2 = await fetch(`${C.chain.explorer}/api/v2/addresses/${P.pool}`).then((r) => r.json()).catch(() => ({}));
    const tx = v2.creation_transaction_hash || v2.creation_tx_hash;
    if (!tx) throw new Error('The explorer has not indexed the pool yet. Try again in a minute.');
    const r = await read('eth_getTransactionReceipt', [tx]);
    return (P.deployBlock = Number(BigInt(r.blockNumber)));
  }
  const store = {
    get: (k) => { try { return localStorage.getItem('cowl-pp:' + k); } catch (e) { return null; } },
    set: (k, v) => { try { localStorage.setItem('cowl-pp:' + k, v); } catch (e) { /* full: the wallet reads the chain again next time */ } },
  };

  /* ── the private key: one signature from the user's wallet, hashed; kept in memory only ── */
  let key = null, keyFor = null;
  async function identity() {
    const a = W.state.address.toLowerCase();
    if (key && keyFor === a) return key;
    const p = W.provider();
    if (!p) throw new Error('Your wallet is not available in this browser');
    const m = '0x' + hexOf(new TextEncoder().encode(MSG));
    const s1 = await p.request({ method: 'personal_sign', params: [m, W.state.address] });
    const k = await sha(bytesOf(s1));
    const mark = 'cowl-private-' + a, fp = hexOf(await sha(k)).slice(0, 16), had = localStorage.getItem(mark);
    if (!had) {
      // a wallet that signs the same message differently each time could never open the balance again: check once
      U.toast('Sign the same message once more, to check this wallet signs it the same way every time', 8000);
      const s2 = await p.request({ method: 'personal_sign', params: [m, W.state.address] });
      if (s2.toLowerCase() !== s1.toLowerCase()) throw new Error('This wallet signs the same message differently each time, so it cannot hold a private balance safely. Use another wallet.');
      localStorage.setItem(mark, fp);
    } else if (had !== fp) throw new Error('This wallet signed differently from before. Your private balance opens only with the signature it gave the first time.');
    key = k; keyFor = a;
    return k;
  }

  /* ── the wallets, one per pool, made the first time they are used ── */
  let lib = null;
  const loadLib = async () => lib || (lib = await import(BUNDLE));
  const artifacts = async () => {
    const [wasm, zkey, vk] = await Promise.all(['transact.wasm', 'transact_final.zkey', 'transact_vk.json'].map((f) => fetch(ART + f).then((r) => { if (!r.ok) throw new Error('Could not load ' + f); return r.arrayBuffer(); })));
    return { wasm: new Uint8Array(wasm), zkey: new Uint8Array(zkey), vk: new Uint8Array(vk) };
  };
  const wallets = {};
  async function walletFor(sym) {
    const a = W.state.address.toLowerCase();
    if (wallets[sym] && wallets[sym].who === a) return wallets[sym].w;
    const P = PP[sym], L = await loadLib(), identityKey = await identity(), deployBlock = await deployBlockOf(P);
    const w = await L.makeEvmPoolWallet({
      provider: W.provider(), chainId: C.chain.id, identityKey, artifacts, read, store,
      pool: P.pool, router: P.router, asset: P.asset, deployBlock, relay: P.relay || null,
      logChunk: 1_000_000_000,   // the explorer pages any range itself
      confirmations: 600,         // ~60 s at 0.1 s blocks: never keep a range the explorer may not have indexed yet
    });
    wallets[sym] = { w, who: a };
    return w;
  }
  const isOpen = async (sym) => { const P = PP[sym]; return !!P && (await W.rpc('eth_getCode', [P.pool, 'latest'])).length > 2; };

  /* ── the panel ── */
  function panel(host) {
    const st = { sym: 'ETH', act: 'shield', busy: false, bal: null, addr: null, open: null, msg: '' };
    host.innerHTML = `<div class="narrow"><div class="swc" style="margin-top:22px">
      <nav class="seg" role="tablist" data-sym>${['ETH', 'COWL'].map((s) => `<button type="button" role="tab" data-s="${s}" aria-selected="${s === st.sym}">${s === 'COWL' ? '$' + T : s}</button>`).join('')}</nav>
      <p class="hint">Make ETH or ${T} private on ${C.chain.name}. Inside the pool the chain sees that a note moved, not who paid whom or how much. It runs on tacit's open-source pool (<a href="https://github.com/src-company/tacit" target="_blank" rel="noopener">MIT</a>); proofs are made in this browser.</p>
      <div class="note" style="border:1px dashed var(--line,#444);border-radius:12px;padding:10px 12px;font-size:13px;line-height:1.5;margin:10px 0">
        <b>Read first.</b> The pool contracts are tacit's and have not been audited by a security firm. A pool with few users hides less. Your private balance opens with one signature from <i>this</i> wallet: keep the wallet, and only sign on cowl.pw.
      </div>
      <div data-body></div>
    </div></div>`;
    const body = host.querySelector('[data-body]');
    host.querySelector('[data-sym]').addEventListener('click', (e) => { const b = e.target.closest('[data-s]'); if (!b || st.busy) return; st.sym = b.dataset.s; st.bal = st.addr = st.open = null; st.msg = ''; host.querySelectorAll('[data-s]').forEach((x) => x.setAttribute('aria-selected', String(x.dataset.s === st.sym))); draw(); check(); });

    const say = (m) => { st.msg = m; const s = body.querySelector('[data-msg]'); if (s) s.innerHTML = m; };
    async function check() {
      try { st.open = await isOpen(st.sym); } catch { st.open = null; }
      draw();
    }
    async function unlock() {
      if (!U.signedIn()) return U.signIn(() => panel(host));
      if (W.state.kind !== 'wallet') return U.toast('A private balance needs a browser wallet (MetaMask, Rabby…). Sign in with one.', 6000);
      st.busy = true; draw();
      try {
        say('Sign the message in your wallet…');
        const w = await walletFor(st.sym);
        say('Reading the pool…');
        const r = await w.sync();
        st.bal = r.balance; st.addr = w.address; say('');
      } catch (e) { say(esc(e.message || e)); }
      st.busy = false; draw();
    }
    async function openPool() {
      if (!U.signedIn()) return U.signIn(() => panel(host));
      const p = W.provider();
      if (!p) return U.toast('Opening the pool needs a browser wallet (MetaMask, Rabby…).', 6000);
      st.busy = true; draw();
      try {
        const tx = await (await fetch(ART + 'cowl-open-tx.json')).json();
        if (tx.pool.toLowerCase() !== PP[st.sym].pool.toLowerCase()) throw new Error('The open transaction is for another pool');
        if ((await W.rpc('eth_getCode', [tx.pool, 'latest'])).length > 2) { st.open = true; st.busy = false; return draw(); }
        say('Confirm in your wallet…');
        const hash = await p.request({ method: 'eth_sendTransaction', params: [{ from: W.state.address, to: tx.to, data: tx.data, value: '0x0', gas: '0x' + BigInt(tx.gas).toString(16) }] });
        say('Opening… <a href="' + C.chain.explorer + '/tx/' + hash + '" target="_blank" rel="noopener">View ↗</a>');
        for (let i = 0; i < 120 && (await W.rpc('eth_getCode', [tx.pool, 'latest'])).length <= 2; i++) await new Promise((r) => setTimeout(r, 1000));
        st.open = (await W.rpc('eth_getCode', [tx.pool, 'latest'])).length > 2;
        say(st.open ? 'Open. It can take a minute before the explorer has it.' : 'Not open yet. Check the transaction.');
      } catch (e) { say(esc(e.message || e)); }
      st.busy = false; draw();
    }
    async function go() {
      const amt = parse(body.querySelector('[data-amt]')?.value || '');
      const to = (body.querySelector('[data-to]')?.value || '').trim();
      if (!amt) return say('Enter an amount.');
      if (st.act === 'unshield' && !RE_ADDR.test(to)) return say('Enter the 0x address to receive it.');
      if (st.act === 'send' && !to) return say('Enter the private address (it starts with the letters the receiver sees under "Your private address").');
      st.busy = true; draw();
      const onStep = (m) => say(esc(m));
      try {
        const w = await walletFor(st.sym), P = PP[st.sym];
        let o = { onStep };
        if (st.act !== 'shield' && P.relay) {
          const q = await w.spendQuote();
          say(`Relayer fee ${show(q.fee)} ETH, taken from the private balance, so your 0x wallet does not appear.`);
          o = { ...o, via: 'relay', maxFee: BigInt(q.fee) };
        } else if (st.act !== 'shield') o = { ...o, via: 'self' };
        const hash = st.act === 'shield' ? await w.deposit(amt, o) : st.act === 'send' ? await w.send(to, amt, o) : await w.withdraw(to, amt, o);
        const r = await w.sync(); st.bal = r.balance;
        say(`Done. <a href="${C.chain.explorer}/tx/${hash}" target="_blank" rel="noopener">View ↗</a>`);
      } catch (e) { say(esc(e.message || e)); }
      st.busy = false; draw();
    }

    function draw() {
      const sym = st.sym === 'COWL' ? T : 'ETH';
      if (!PP[st.sym]) { body.innerHTML = `<p class="hint">Not available.</p>`; return; }
      if (st.open === false) {
        body.innerHTML = `<p class="hint">The ${sym} private pool is not open yet. It opens with one transaction from any wallet (tacit's open-pool call; about 4.4M gas, paid by the sender). Nobody owns the pool afterwards.</p>
          <button class="go" type="button" data-open ${st.busy ? 'disabled' : ''}>${st.busy ? 'Opening…' : 'Open the ' + sym + ' private pool'}</button><p class="hint" data-msg style="margin-top:10px">${st.msg}</p>`;
        body.querySelector('[data-open]').onclick = openPool;
        return;
      }
      if (st.bal == null) {
        body.innerHTML = `<button class="go" type="button" data-unlock ${st.busy ? 'disabled' : ''}>${!U.signedIn() ? 'Sign in to open your private balance' : st.busy ? 'Opening…' : 'Open my private ' + sym + ' balance'}</button><p class="hint" data-msg style="margin-top:10px">${st.msg}</p>`;
        body.querySelector('[data-unlock]').onclick = unlock;
        return;
      }
      const acts = [['shield', 'Shield'], ['send', 'Send privately'], ['unshield', 'Unshield']];
      body.innerHTML = `
        <div class="tiles"><div class="tile">Private balance<b>${show(st.bal)} ${sym}</b></div>
          <div class="tile">Your private address<b style="font:500 12px/1.4 var(--mono,monospace);word-break:break-all">${esc(st.addr || '')}</b></div></div>
        <nav class="seg" role="tablist" data-act style="margin-top:12px">${acts.map(([k, l]) => `<button type="button" role="tab" data-a="${k}" aria-selected="${k === st.act}">${l}</button>`).join('')}</nav>
        <div class="f" style="margin-top:12px"><div class="f-h"><span>${st.act === 'shield' ? 'From your wallet' : 'From your private balance'}</span></div>
          <div class="f-b"><input class="amt" placeholder="0" inputmode="decimal" data-amt aria-label="Amount of ${sym}"><span class="coin">${sym}</span></div></div>
        ${st.act === 'shield' ? '' : `<div class="f"><div class="f-h"><span>${st.act === 'send' ? 'To a private address' : 'To an 0x address'}</span></div>
          <div class="f-b"><input class="amt" style="font-size:15px" placeholder="${st.act === 'send' ? 'their private address' : '0x…'}" data-to aria-label="Receiver"></div></div>`}
        <button class="go" type="button" data-go ${st.busy ? 'disabled' : ''}>${st.busy ? 'Working… keep this tab open' : acts.find((x) => x[0] === st.act)[1] + ' ' + sym}</button>
        <p class="hint" data-msg style="margin-top:10px">${st.msg}</p>`;
      body.querySelector('[data-act]').addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (!b || st.busy) return; st.act = b.dataset.a; st.msg = ''; draw(); });
      body.querySelector('[data-go]').onclick = go;
    }
    draw(); check();
  }

  U.priv = { on: () => !!(PP.ETH || PP.COWL), panel, _read: read, _lib: loadLib, _deployBlockOf: deployBlockOf };
})();
