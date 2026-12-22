/* cowl on-chain: reads and writes cowl's own contracts on Robinhood Chain.
   Each part turns on by itself once its address is set in CONFIG.contracts
   (COWL, staking, lock, governor, vesting). Until then the pages keep their preview. */
(() => {
  const C = window.CONFIG, U = window.Cowl, W = window.Wallet, T = C.ticker, X = C.contracts;

  const SEL = {
    totalSupply: '18160ddd', balanceOf: '70a08231', allowance: 'dd62ed3e', approve: '095ea7b3',
    stake: 'a694fc3a', withdraw: '2e1a7d4d', getReward: '3d18b912', earned: '008cc262', rewardRate: '7b0a47ee', periodFinish: 'ebe2b12b',
    lockCount: '9b10b6f5', getLock: 'd68f4dd1',
    proposalThreshold: 'b58131b0', votingPeriod: '02a251a3', votingDelay: '3932abb1', quorum: 'f8ce560a',
    delegate: '5c19a95c', delegates: '587cde1e', getVotes: '9ab24eb0',
  };
  const ZERO = '0x0000000000000000000000000000000000000000';
  const word = (v) => (typeof v === 'string' && v.startsWith('0x') ? v.slice(2).toLowerCase().padStart(64, '0') : BigInt(v).toString(16).padStart(64, '0'));
  const data = (sel, ...args) => '0x' + sel + args.map(word).join('');
  const call = (to, sel, ...args) => W.rpc('eth_call', [{ to, data: data(sel, ...args) }, 'latest']);
  const num = async (to, sel, ...args) => BigInt(await call(to, sel, ...args));
  const words = (hex) => (hex || '').replace(/^0x/, '').match(/.{64}/g) || [];
  const addr = (w) => '0x' + w.slice(24);

  // 18-decimal BigInt <-> text
  const fmt = (v, dp = 2) => {
    const neg = v < 0n; if (neg) v = -v;
    const s = v.toString().padStart(19, '0'), i = s.slice(0, -18), f = s.slice(-18, -18 + dp);
    return (neg ? '-' : '') + i.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (dp && +f ? '.' + f.replace(/0+$/, '') : '');
  };
  const parse = (txt) => {
    const s = String(txt || '').trim().replace(/[,_\s]/g, '');
    if (!/^\d*(\.\d*)?$/.test(s) || s === '' || s === '.') return null;
    const [i, f = ''] = s.split('.');
    return BigInt(i || '0') * 10n ** 18n + BigInt((f + '0'.repeat(18)).slice(0, 18));
  };
  const date = (ts) => new Date(Number(ts) * 1000).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  const days = (s) => { const d = Number(s) / 86400, h = Number(s) / 3600, n = d >= 1 ? +d.toFixed(1) : +h.toFixed(1); return `${n} ${d >= 1 ? 'day' : 'hour'}${n === 1 ? '' : 's'}`; };
  const link = (a, label) => `<a class="mono" href="${C.chain.explorer}/address/${a}" target="_blank" rel="noopener">${label || a.slice(0, 6) + '…' + a.slice(-4)} ↗</a>`;
  const me = () => (W.state.kind === 'wallet' ? W.state.address : null);

  async function chainNow() {
    const b = await W.rpc('eth_getBlockByNumber', ['latest', false]);
    return BigInt(b.timestamp);
  }

  // one or more wallet transactions, with progress toasts
  async function run(label, steps) {
    if (!U.signedIn()) { U.signIn(); return false; }
    if (W.state.kind !== 'wallet') {
      U.sheet({ title: label, body: `<p style="margin-top:0">This needs a signature from a wallet that holds ${T} on ${C.chain.name}. A passkey wallet keeps private notes only, and those are not live yet.</p><button class="go" data-x type="button">Got it</button>` });
      return false;
    }
    try {
      for (const [what, tx] of steps) {
        U.toast(`${what}: approve it in your wallet`, 6000);
        await W.send(tx);
      }
      U.toast(`${label}: done`);
      W.refresh();
      return true;
    } catch (e) {
      U.toast(U.esc(e && e.code === 4001 ? 'You cancelled it in your wallet.' : (e && e.message) || String(e)), 6000);
      return false;
    }
  }

  const L = (U.live = { on: (k) => !!X[k], fmt, parse });

  /* ── staking ── */
  L.stakeInfo = async (who) => {
    const [total, rate, finish, now] = await Promise.all([
      num(X.staking, SEL.totalSupply), num(X.staking, SEL.rewardRate), num(X.staking, SEL.periodFinish), chainNow(),
    ]);
    const active = finish > now;
    const apr = active && total > 0n ? Number((rate * 31536000n * 10000n) / total) / 100 : null;
    let mine = null;
    if (who) {
      const [bal, staked, earned, allow] = await Promise.all([
        num(X.COWL, SEL.balanceOf, who), num(X.staking, SEL.balanceOf, who), num(X.staking, SEL.earned, who), num(X.COWL, SEL.allowance, who, X.staking),
      ]);
      mine = { bal, staked, earned, allow };
    }
    return { total, rate, finish, active, apr, mine, now };
  };

  L.stakeCard = (host) => {
    let mode = 'stake', info = null;
    host.innerHTML = `<div class="narrow"><div class="swc" style="margin-top:22px">
      <nav class="seg" role="tablist"><button type="button" role="tab" data-m="stake" aria-selected="true">Stake</button><button type="button" role="tab" data-m="unstake" aria-selected="false">Unstake</button></nav>
      <p class="hint">Stake ${T} on ${C.chain.name}. Rewards stream every second from the <a href="${C.chain.explorer}/address/${X.staking}" target="_blank" rel="noopener">staking contract</a>. Unstake any time, with no wait.</p>
      <div class="f"><div class="f-h"><span data-lbl>You stake</span><a href="#" class="where mute" data-max>Max</a></div><div class="f-b"><input class="amt" placeholder="0" inputmode="decimal" data-s aria-label="Amount of ${T}"><span class="coin">${U.tk('COWL')}${T}</span></div></div>
      <div class="tiles"><div class="tile">APR now<b class="ok" data-apr>…</b></div><div class="tile">Total staked<b data-tot>…</b></div><div class="tile">You hold<b data-bal>—</b></div><div class="tile">You stake<b data-mine>—</b></div><div class="tile full">You earned<b data-earned>—</b></div></div>
      <button class="go" data-go type="button">${U.signedIn() ? 'Stake' : 'Sign in to stake'}</button>
      <div class="acts" style="margin-top:12px"><button class="btn sm" data-claim type="button">Claim rewards</button><button class="btn sm" data-exit type="button">Unstake all and claim</button></div>
    </div></div>`;
    const $ = (s) => host.querySelector(s);
    const paint = () => {
      host.querySelectorAll('[data-m]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.m === mode)));
      $('[data-lbl]').textContent = mode === 'stake' ? 'You stake' : 'You unstake';
      $('[data-go]').textContent = !U.signedIn() ? 'Sign in to stake' : mode === 'stake' ? 'Stake' : 'Unstake';
      if (!info) return;
      $('[data-apr]').textContent = info.apr == null ? (info.active ? 'first staker takes it all' : 'no rewards running') : info.apr.toLocaleString(undefined, { maximumFractionDigits: 2 }) + '%';
      $('[data-tot]').textContent = fmt(info.total, 0) + ' ' + T;
      const m = info.mine;
      $('[data-bal]').textContent = m ? fmt(m.bal) + ' ' + T : '—';
      $('[data-mine]').textContent = m ? fmt(m.staked) + ' ' + T : '—';
      $('[data-earned]').textContent = m ? fmt(m.earned, 4) + ' ' + T + (info.active ? '' : ' · rewards ended ' + date(info.finish)) : '—';
    };
    const load = async () => {
      try { info = await L.stakeInfo(me()); paint(); } catch (e) { $('[data-apr]').textContent = 'could not read'; console.warn(e); }
    };
    host.querySelectorAll('[data-m]').forEach((b) => (b.onclick = () => { mode = b.dataset.m; paint(); }));
    $('[data-max]').onclick = (e) => { e.preventDefault(); if (info && info.mine) $('[data-s]').value = fmt(mode === 'stake' ? info.mine.bal : info.mine.staked, 18).replace(/,/g, ''); };
    $('[data-go]').onclick = async () => {
      if (!U.signedIn()) return U.signIn();
      const amt = parse($('[data-s]').value);
      if (!amt) return U.toast('Enter an amount of ' + T);
      await load();
      const m = info && info.mine;
      if (!m) return run('Stake', []);
      if (mode === 'stake') {
        if (amt > m.bal) return U.toast(`You hold ${fmt(m.bal)} ${T}`);
        const steps = [];
        if (m.allow < amt) steps.push([`Allow staking to take ${fmt(amt)} ${T}`, { to: X.COWL, data: data(SEL.approve, X.staking, amt) }]);
        steps.push([`Stake ${fmt(amt)} ${T}`, { to: X.staking, data: data(SEL.stake, amt) }]);
        if (await run('Stake', steps)) $('[data-s]').value = '';
      } else {
        if (amt > m.staked) return U.toast(`You stake ${fmt(m.staked)} ${T}`);
        if (await run('Unstake', [[`Unstake ${fmt(amt)} ${T}`, { to: X.staking, data: data(SEL.withdraw, amt) }]])) $('[data-s]').value = '';
      }
      load();
    };
    $('[data-claim]').onclick = async () => { await run('Claim rewards', [['Claim rewards', { to: X.staking, data: data(SEL.getReward) }]]); load(); };
    $('[data-exit]').onclick = async () => { await run('Unstake all', [['Unstake all and claim', { to: X.staking, data: '0xe9fad8ee' }]]); load(); };
    load();
    const timer = setInterval(() => (host.isConnected ? load() : clearInterval(timer)), 15000);
    const off = W.on(() => (host.isConnected ? (paint(), load()) : off()));
  };

  /* ── what is on-chain: token, contracts, locks ── */
  L.onchainCard = async (host) => {
    const rows = [['Token', X.COWL], ['Staking', X.staking], ['Lock', X.lock], ['Governor', X.governor], ['Team vesting', X.vesting]].filter(([, a]) => a);
    host.innerHTML = `<div class="narrow"><div class="card" style="margin-top:22px"><h3>${T} on-chain</h3>
      <dl class="kv"><dt>Supply</dt><dd data-sup>…</dd><dt>Token owner</dt><dd data-own>…</dd>${X.staking ? `<dt>Staking owner</dt><dd>can add rewards and return stray tokens; can never touch staked ${T}</dd>` : ''}
      ${rows.map(([k, a]) => `<dt>${k}</dt><dd>${link(a)}</dd>`).join('')}</dl>
      <h3 style="margin-top:18px;font-size:19px">Locked</h3><div data-locks class="note">${X.lock ? 'Reading locks…' : 'No lock contract yet.'}</div>
      <div class="acts" style="margin-top:14px"><button class="btn sm" data-watch type="button">Add ${T} to my wallet</button></div></div></div>`;
    host.querySelector('[data-watch]').onclick = () => W.watch(X.COWL, T).then(() => U.toast(`${T} added`)).catch((e) => U.toast(U.esc(e.message || 'Your wallet said no')));
    try { host.querySelector('[data-sup]').textContent = fmt(await num(X.COWL, SEL.totalSupply), 0) + ' ' + T; } catch (e) { /* keep … */ }
    // who owns the token, as the token itself answers owner(); a token without one says nothing
    try {
      const w = words(await call(X.COWL, '8da5cb5b'))[0];
      const o = w ? addr(w) : '';
      host.querySelector('[data-own]').innerHTML = !o ? 'no owner() function' : o === ZERO ? 'renounced (zero address)' : link(o);
    } catch (e) { host.querySelector('[data-own]').textContent = 'no owner() function'; }
    if (!X.lock) return;
    try {
      const n = Number(await num(X.lock, SEL.lockCount));
      if (!n) { host.querySelector('[data-locks]').textContent = 'Nothing locked yet.'; return; }
      const ids = [...Array(Math.min(n, 25)).keys()].map((i) => n - 1 - i);
      const locks = await Promise.all(ids.map(async (id) => {
        const w = words(await call(X.lock, SEL.getLock, id));
        return { id, owner: addr(w[0]), token: addr(w[1]), unlockAt: BigInt('0x' + w[2]), isNft: BigInt('0x' + w[3]) === 1n, withdrawn: BigInt('0x' + w[4]) === 1n, v: BigInt('0x' + w[5]) };
      }));
      const what = (l) => (l.isNft ? `Liquidity position #${l.v}` : l.token.toLowerCase() === X.COWL.toLowerCase() ? `${fmt(l.v, 0)} ${T}` : `${fmt(l.v)} of ${l.token.slice(0, 8)}…`);
      host.querySelector('[data-locks]').innerHTML = `<table class="tbl" style="margin-top:6px"><tbody>${locks.map((l) => `<tr><td>${what(l)}</td><td class="mute">${l.withdrawn ? 'withdrawn' : 'until ' + date(l.unlockAt)}</td><td class="r">${link(l.isNft ? l.token : X.lock, 'lock #' + l.id)}</td></tr>`).join('')}</tbody></table>`;
    } catch (e) { host.querySelector('[data-locks]').textContent = 'Could not read the locks.'; console.warn(e); }
  };

  /* ── voting power and governor settings ── */
  L.govCard = async (host) => {
    host.innerHTML = `<div class="card" style="margin-top:14px"><h3>Vote with ${T}</h3>
      <p class="note">Proposals are made and voted on-chain at the ${link(X.governor, 'cowl governor')}. To vote, your ${T} must be delegated: to yourself, or to someone you trust. Delegating moves no tokens.</p>
      <dl class="kv" data-kv><dt>Your votes</dt><dd>…</dd></dl>
      <div class="acts" style="margin-top:12px"><button class="btn sm" data-self type="button">Delegate my votes to me</button><a class="btn sm" href="${C.chain.explorer}/address/${X.governor}?tab=write_contract" target="_blank" rel="noopener">Propose or vote on Blockscout ↗</a></div></div>`;
    const kv = host.querySelector('[data-kv]');
    const load = async () => {
      try {
        const now = await chainNow();
        const [thr, period, delay, q] = await Promise.all([num(X.governor, SEL.proposalThreshold), num(X.governor, SEL.votingPeriod), num(X.governor, SEL.votingDelay), num(X.governor, SEL.quorum, now - 1n)]);
        let mine = '<dt>Your votes</dt><dd>sign in with a wallet to see them</dd>';
        const who = me();
        if (who) {
          const [votes, del] = await Promise.all([num(X.COWL, SEL.getVotes, who), call(X.COWL, SEL.delegates, who).then((h) => addr(words(h)[0]))]);
          mine = `<dt>Your votes</dt><dd>${fmt(votes, 0)} ${T}</dd><dt>Delegated to</dt><dd>${del === ZERO ? 'nobody yet' : del.toLowerCase() === who.toLowerCase() ? 'yourself' : link(del)}</dd>`;
        }
        kv.innerHTML = `${mine}<dt>To propose</dt><dd>${fmt(thr, 0)} ${T} of votes</dd><dt>Quorum</dt><dd>${fmt(q, 0)} ${T}</dd><dt>Voting</dt><dd>opens ${days(delay)} after a proposal, lasts ${days(period)}</dd>`;
      } catch (e) { kv.innerHTML = '<dt>Governor</dt><dd>could not read it</dd>'; console.warn(e); }
    };
    host.querySelector('[data-self]').onclick = async () => {
      const who = me();
      if (!who) return run('Delegate', []);
      await run('Delegate', [['Delegate your votes to yourself', { to: X.COWL, data: data(SEL.delegate, who) }]]);
      load();
    };
    load();
    const off = W.on(() => (host.isConnected ? load() : off()));
  };

  /* ── the Manage tab ── */
  L.manageCard = async (host) => {
    host.innerHTML = `<div class="narrow"><div class="card" style="margin-top:22px"><h3>Your ${T}</h3><dl class="kv" data-kv><dt>Public</dt><dd>…</dd></dl><div class="acts"><a class="btn" href="#/cowl/stake">Stake</a><a class="btn" href="#/cowl/vote">Vote</a><button class="btn" data-watch type="button">Add to wallet</button></div></div></div>`;
    host.querySelector('[data-watch]').onclick = () => W.watch(X.COWL, T).then(() => U.toast(`${T} added`)).catch((e) => U.toast(U.esc(e.message || 'Your wallet said no')));
    const kv = host.querySelector('[data-kv]');
    const load = async () => {
      const who = me();
      if (!who) { kv.innerHTML = '<dt>Public</dt><dd><a href="#" data-in>Sign in with a wallet</a> to see it</dd>'; const a = kv.querySelector('[data-in]'); if (a) a.onclick = (e) => { e.preventDefault(); U.signIn(); }; return; }
      try {
        const [bal, staked, earned] = await Promise.all([num(X.COWL, SEL.balanceOf, who), X.staking ? num(X.staking, SEL.balanceOf, who) : 0n, X.staking ? num(X.staking, SEL.earned, who) : 0n]);
        kv.innerHTML = `<dt>Public</dt><dd>${fmt(bal)} ${T}</dd>${X.staking ? `<dt>Staked</dt><dd>${fmt(staked)} ${T}</dd><dt>Rewards waiting</dt><dd>${fmt(earned, 4)} ${T}</dd>` : ''}<dt>Private, in notes</dt><dd class="mute">not live yet</dd>`;
      } catch (e) { kv.innerHTML = '<dt>Public</dt><dd>could not read it</dd>'; }
    };
    load();
    const off = W.on(() => (host.isConnected ? load() : off()));
  };

  /* ── public figures, read live: the contracts above, Blockscout and the ETH price ── */
  const BS = C.chain.explorer + '/api/v2';
  const getJSON = (u) => fetch(u, { headers: { accept: 'application/json' } }).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
  const once = (f) => { let p = null, t = 0; return () => (p && Date.now() - t < 20000 ? p : ((t = Date.now()), (p = f().catch((e) => { p = null; throw e; })))); };

  // holders and transfers of COWL, as Blockscout counts them
  L.counters = once(() => getJSON(`${BS}/tokens/${X.COWL}/counters`).then((j) => ({ holders: +j.token_holders_count || 0, transfers: +j.transfers_count || 0 })));

  // COWL still locked in the lock contract, and how many locks there are
  L.locked = once(async () => {
    const n = Number(await num(X.lock, SEL.lockCount));
    let cowl = 0n, open = 0;
    const ids = [...Array(Math.min(n, 50)).keys()];
    const all = await Promise.all(ids.map((id) => call(X.lock, SEL.getLock, id).then(words)));
    for (const w of all) {
      const withdrawn = BigInt('0x' + w[4]) === 1n, isNft = BigInt('0x' + w[3]) === 1n;
      if (withdrawn) continue;
      open++;
      if (!isNft && addr(w[1]).toLowerCase() === X.COWL.toLowerCase()) cowl += BigInt('0x' + w[5]);
    }
    return { count: n, open, cowl };
  });

  // what has happened to COWL lately: its transfers, named by what they were
  L.activity = once(async () => {
    const j = await getJSON(`${BS}/tokens/${X.COWL}/transfers`);
    const lc = (a) => String(a || '').toLowerCase(), S = lc(X.staking), K = lc(X.lock);
    return (j.items || []).slice(0, 12).map((it) => {
      const from = lc(it.from && it.from.hash), to = lc(it.to && it.to.hash), m = lc(it.method);
      const what = from === ZERO ? 'created'
        : m === 'notifyrewardamount' ? 'added to staking rewards'
        : to === S ? 'staked' : from === S ? (m === 'getreward' ? 'claimed as rewards' : 'unstaked')
        : to === K ? 'locked' : from === K ? 'unlocked'
        : /buy/.test(m) ? 'bought' : /sell/.test(m) ? 'sold' : /swap/.test(m) ? 'swapped' : 'moved';
      return { what, v: BigInt((it.total && it.total.value) || '0'), ts: Date.parse(it.timestamp), tx: it.transaction_hash };
    });
  });

  // staking, locks and holders together, for the front page and Stats
  L.figures = async () => {
    const [stake, locked, counters, supply] = await Promise.all([
      X.staking ? L.stakeInfo(null).catch(() => null) : null, L.locked().catch(() => null), L.counters().catch(() => null), L.supply().catch(() => null),
    ]);
    return { stake, locked, counters, supply };
  };
  // one address's public COWL: held, staked, waiting rewards, votes
  L.rewardsOf = async (who) => {
    // staking only once it exists; votes only if the token has them (a launchpad token usually does not)
    const [bal, staked, earned, votes] = await Promise.all([
      num(X.COWL, SEL.balanceOf, who),
      X.staking ? num(X.staking, SEL.balanceOf, who) : null,
      X.staking ? num(X.staking, SEL.earned, who) : null,
      num(X.COWL, SEL.getVotes, who).catch(() => null),
    ]);
    return { bal, staked, earned, votes };
  };
  L.aprText = (s) => (s.apr != null ? s.apr.toLocaleString(undefined, { maximumFractionDigits: 1 }) + '% APR' : s.active ? 'rewards streaming' : 'no rewards running');

  // the total supply, and a short way to write it (1.5B, 100M)
  L.supply = once(() => num(X.COWL, SEL.totalSupply));
  L.short = (v) => { const n = Number(v / 10n ** 18n); return n >= 1e9 ? +(n / 1e9).toFixed(2) + 'B' : n >= 1e6 ? +(n / 1e6).toFixed(2) + 'M' : U.int(n); };

  // every price on the page is drawn from C.prices: paint them again when one changes
  const paint = () => document.querySelectorAll('[data-px]').forEach((n) => { n.textContent = U.pxText(n.dataset.px); });

  // $COWL's market, once a DEX pair for it is indexed (DEX Screener): price, liquidity, volume, market cap
  L.market = once(async () => {
    if (!X.COWL) return null;
    const j = await getJSON(`https://api.dexscreener.com/latest/dex/tokens/${X.COWL}`);
    const mine = (j.pairs || []).filter((p) => p.baseToken && p.baseToken.address.toLowerCase() === X.COWL.toLowerCase() && +p.priceUsd > 0);
    if (!mine.length) return null;
    const p = mine.sort((a, b) => ((b.liquidity && b.liquidity.usd) || 0) - ((a.liquidity && a.liquidity.usd) || 0))[0];
    C.prices.COWL = +p.priceUsd;
    C.market = { liq: (p.liquidity && p.liquidity.usd) || 0, vol: (p.volume && p.volume.h24) || 0, mcap: p.marketCap || p.fdv || 0, url: p.url, dex: p.dexId };
    paint();
    return C.market;
  });
  if (X.COWL) L.market().catch(() => { /* no pair indexed yet */ });

  // the ETH price, live from CoinGecko; the last one read is kept for the next visit
  const PK = 'cowl.eth.usd';
  const setEth = (v) => { C.prices.ETH = v; C.ethLive = true; paint(); };
  try { const c = JSON.parse(localStorage.getItem(PK) || 'null'); if (c && c.v > 0 && Date.now() - c.t < 6 * 3600e3) setEth(c.v); } catch (e) { /* no storage */ }
  L.ethPrice = fetch('https://api.coingecko.com/api/v3/simple/price?ids=ethereum&vs_currencies=usd')
    .then((r) => r.json())
    .then((j) => { const v = j && j.ethereum && j.ethereum.usd; if (v > 0) { setEth(v); try { localStorage.setItem(PK, JSON.stringify({ v, t: Date.now() })); } catch (e) { /* no storage */ } } })
    .catch(() => { /* keep the fallback price */ });
})();
