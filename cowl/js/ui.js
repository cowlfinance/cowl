/* cowl — the parts every page is made of: formatting, marks, sheets, the toast, the move card, charts and pictures. */
(function () {
  const C = window.CONFIG;
  const U = (window.Cowl = window.Cowl || {});

  /* ── small helpers ── */
  U.$ = (s, el = document) => el.querySelector(s);
  U.$$ = (s, el = document) => [...el.querySelectorAll(s)];
  U.esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  U.fmt = (n, d = 2) => (n == null || isNaN(n) ? '—' : Number(n).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }));
  U.int = (n) => (n == null || isNaN(n) ? '—' : Math.round(n).toLocaleString('en-US'));
  U.usd = (n, d) => {
    if (n == null || isNaN(n)) return '—';
    // a tiny price, like a new token's, keeps three significant digits instead of showing $0.0000
    if (d == null && n > 0 && n < 0.01) return '$' + Number(n).toLocaleString('en-US', { maximumSignificantDigits: 3 });
    if (d == null) d = n >= 1000 ? 0 : n >= 1 ? 2 : 4;
    return '$' + Number(n).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  };
  U.compact = (n) => (n >= 1e9 ? '$' + (n / 1e9).toFixed(1) + 'B' : n >= 1e6 ? '$' + (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + 'M' : n >= 1e3 ? '$' + Math.round(n / 1e3) + 'k' : '$' + Math.round(n));
  U.amt = (n) => (n == null || isNaN(n) || n === 0 ? '0' : n >= 1000 ? U.fmt(n, 2) : n >= 1 ? U.fmt(n, 4).replace(/\.?0+$/, '') : Number(n.toPrecision(4)).toString());
  // a private token (cETH) and wrapped ether (WETH) are priced as what they are one for one with
  U.price = (sym) => C.prices[sym] ?? C.prices[sym === 'WETH' ? 'ETH' : sym?.replace(/^c/, '')] ?? 0;
  // $COWL: launched once its CA is set; bought where launch.buy points
  U.launched = () => !!C.contracts.COWL;
  U.buyUrl = () => C.launch.buy || C.launch.url;
  // a price as text: COWL says where it is before a market reports a price, never $0
  U.pxText = (sym) => (U.price(sym) ? U.usd(U.price(sym)) : sym === 'COWL' ? (U.launched() ? 'on ' + C.launch.venue : 'launches soon') : 'no market yet');
  U.liveToday = () => (C.contracts.staking
    ? `Live today: <a href="#/cowl/stake">stake ${C.ticker}</a> and <a href="#/cowl">its contracts</a>.`
    : U.launched()
      ? `Live today: <a href="${U.buyUrl()}" target="_blank" rel="noopener">$${C.ticker} on ${C.launch.venue} ↗</a>.`
      : `$${C.ticker} itself launches soon on <a href="${C.launch.url}" target="_blank" rel="noopener">${C.launch.venue} ↗</a>.`);
  U.poolLive = () => !!C.contracts.pool;
  // the line every part of the private pool carries until the pool is live
  U.soon = (what = 'This part') => `<p class="soon"><span class="dot"></span>${what} runs on the private pool, which is not live yet. ${U.liveToday()}</p>`;
  U.tok = (sym) => C.tokens[sym] || { name: sym, mark: 'st-' + sym };
  U.tk = (sym, cls = '') => `<svg class="tk ${cls}" aria-hidden="true"><use href="#${U.tok(sym).mark}"/></svg>`;
  U.mk = (id, cls = '') => `<svg class="tk ${cls}" aria-hidden="true"><use href="#${id}"/></svg>`;
  U.icon = (d, cls = '') => `<svg viewBox="0 0 24 24" class="${cls}" aria-hidden="true">${d}</svg>`;
  U.ago = (min) => (min < 1 ? 'just now' : min < 60 ? `${min} min ago` : min < 2880 ? `${Math.round(min / 60)} h ago` : `${Math.round(min / 1440)} days ago`);
  U.chainName = (c) => (c === 'eth' ? 'Ethereum' : C.chain.short);
  U.chainMark = (c) => (c === 'eth' ? 'c-eth' : 'c-rh');

  // a deterministic random stream, so sample charts and pictures are the same on every visit
  U.rng = (seed) => {
    let h = 1779033703 ^ String(seed).length;
    for (const ch of String(seed)) { h = Math.imul(h ^ ch.charCodeAt(0), 3432918353); h = (h << 13) | (h >>> 19); }
    let a = (Math.imul(h ^ (h >>> 16), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0;
    return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  };

  /* ── the toast ── */
  let toastT = 0;
  U.toast = (msg, ms = 3200) => {
    const t = document.getElementById('toast');
    t.innerHTML = msg; t.classList.add('on');
    clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), ms);
  };
  U.copy = async (text, what = 'Copied') => { try { await navigator.clipboard.writeText(text); U.toast(what); } catch { U.toast('Copy failed: ' + U.esc(text)); } };

  /* ── sheets ── */
  const X = '<path d="M6 6l12 12M18 6L6 18"/>';
  U.sheet = ({ title, body, wide = false, id = '', help = '', onMount } = {}) => {
    U.closeSheet();
    const s = document.createElement('div');
    s.className = 'scrim'; s.id = 'scrim';
    s.innerHTML = `<div class="sheet${wide ? ' wide' : ''}" role="dialog" aria-modal="true" aria-label="${U.esc(title)}" ${id ? `id="${id}"` : ''}>
      <div class="sheet-in">
      <div class="sheet-h">${help ? `<button type="button" data-help aria-label="What is this?"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.4 2.3c-.6.3-.9.8-.9 1.4v.6M12 17h.01"/></svg></button>` : '<span></span>'}
      <h2>${title}</h2><button type="button" data-x aria-label="Close"><svg viewBox="0 0 24 24">${X}</svg></button></div>
      <div class="sheet-b">${body}</div></div></div>`;
    document.body.append(s);
    document.body.style.overflow = 'hidden';
    s.addEventListener('click', (e) => { if (e.target === s || e.target.closest('[data-x]')) U.closeSheet(); if (e.target.closest('[data-help]')) U.toast(help, 6000); });
    const onKey = (e) => { if (e.key === 'Escape') U.closeSheet(); };
    document.addEventListener('keydown', onKey);
    s._off = () => document.removeEventListener('keydown', onKey);
    const first = s.querySelector('.sheet-b button, .sheet-b input, .sheet-b a');
    setTimeout(() => first?.focus(), 30);
    onMount?.(s.querySelector('.sheet'));
    U.emit('sheet');
    return s;
  };
  U.closeSheet = () => { const s = document.getElementById('scrim'); if (s) { s._off?.(); s.remove(); document.body.style.overflow = ''; } };

  /* tiny event bus */
  const bus = {};
  U.on = (n, f) => ((bus[n] = bus[n] || new Set()).add(f), () => bus[n].delete(f));
  U.emit = (n, d) => bus[n]?.forEach((f) => f(d));

  /* ── an action of the private pool: it runs once the pool is live; until then it says so ── */
  U.signedIn = () => !!window.Wallet.state.kind;
  U.act = (what, rows = [], after) => {
    if (U.poolLive()) { if (!U.signedIn()) return U.signIn(() => U.act(what, rows, after)); after?.(); return; }
    U.sheet({ title: what, body: `
      <p style="margin-top:0">This part of <b>${C.name}</b> runs on the private pool, which is not live yet, so nothing is signed or sent. ${U.liveToday()} When the pool is live, this is what goes to your wallet:</p>
      <dl class="kv">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}<dt>Network</dt><dd>${C.chain.name} · ${C.chain.id}</dd></dl>
      <button class="go" data-x type="button">Got it</button>` });
  };

  /* ── a stock token with no real mark in the sprite (index.html) gets a lettered disc ── */
  const STOCK = { TSLA: '#cc2b2b', NVDA: '#5f9e16', SPY: '#3355aa', AAPL: '#6b6b70' };
  U.addMarks = () => {
    const sp = document.getElementById('sprite');
    for (const [sym, col] of Object.entries(STOCK)) {
      if (document.getElementById('st-' + sym)) continue;
      const s = document.createElementNS('http://www.w3.org/2000/svg', 'symbol');
      s.id = 'st-' + sym; s.setAttribute('viewBox', '0 0 32 32');
      s.innerHTML = `<circle cx="16" cy="16" r="16" fill="${col}"/><text x="16" y="16.5" text-anchor="middle" dominant-baseline="central" font-family="Helvetica, Arial, sans-serif" font-weight="700" font-size="${sym.length > 3 ? 9.5 : 11}" fill="#fff">${sym}</text>`;
      sp.append(s);
    }
  };

  /* ── pixel pictures (avatars, FACE, the shop): an 8×8 face mirrored down the middle ── */
  U.pixel = (seed, size = 64, opts = {}) => {
    const r = U.rng(seed), c = document.createElement('canvas'); c.width = c.height = 8;
    const x = c.getContext('2d');
    const hue = Math.floor(r() * 360), pal = opts.palette || [`hsl(${hue} 70% 55%)`, `hsl(${(hue + 40) % 360} 60% 35%)`, '#f2f0e6', '#111'];
    x.fillStyle = opts.bg || `hsl(${(hue + 180) % 360} 25% ${r() > .5 ? 14 : 22}%)`; x.fillRect(0, 0, 8, 8);
    for (let yy = 0; yy < 8; yy++) for (let xx = 0; xx < 4; xx++) {
      const v = r(); if (v < 0.42) continue;
      x.fillStyle = pal[v < 0.7 ? 0 : v < 0.86 ? 1 : v < 0.95 ? 2 : 3];
      x.fillRect(xx, yy, 1, 1); x.fillRect(7 - xx, yy, 1, 1);
    }
    x.fillStyle = '#111'; x.fillRect(2, 3, 1, 1); x.fillRect(5, 3, 1, 1);    // eyes
    const out = document.createElement('canvas'); out.width = out.height = size;
    const o = out.getContext('2d'); o.imageSmoothingEnabled = false; o.drawImage(c, 0, 0, size, size);
    return out.toDataURL();
  };

  /* ── the move card ──
     One card for every move between two sides: swap, shield, send, bridge, earn. The glyph layer looks
     for #hx .swc, its sides (.f), the arrow between them (.mid) and the coin on the "To" side (.coin). */
  const SWAP_I = '<path d="M7 4v16M7 20l-3-3M7 20l3-3M17 20V4M17 4l-3 3M17 4l3 3"/>';
  const DOWN_I = '<path d="M12 5v14M6 13l6 6 6-6"/>';
  const CHAIN_TOKENS = { eth: ['ETH', 'USDC', 'USDT', 'COWL'], rh: ['ETH', 'cETH', 'USDG', 'cUSD', 'COWL', 'TSLA', 'NVDA', 'SPY', 'AAPL'] };
  U.CHAIN_TOKENS = CHAIN_TOKENS;

  function side(label, s, opts) {
    const t = U.tok(s.sym), priv = s.priv ?? t.priv;
    const where = `${U.mk(U.chainMark(s.chain), 'xs')} ${U.chainName(s.chain)}${priv ? ', private' : ''}`;
    const val = opts.out ? (opts.amount ? U.amt(opts.amount) : '') : (opts.amount || '');
    return `<div class="f${priv ? ' priv' : ''}${opts.dash ? ' dash' : ''}" data-side="${opts.out ? 'to' : 'from'}">
      <div class="f-h"><span>${label}</span><span class="where">${where}</span></div>
      <div class="f-b"><input class="amt" inputmode="decimal" autocomplete="off" placeholder="0" aria-label="${label} amount" value="${val}" ${opts.out ? 'readonly tabindex="-1"' : ''}>
      <button class="coin" type="button" data-pick="${opts.out ? 'to' : 'from'}">${U.tk(s.sym)}<span>${U.esc(s.label || (s.sym))}</span>${opts.lock ? '' : '<svg class="car" viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>'}</button></div>
      <div class="f-s"><span class="usdv">${opts.amount ? U.usd((opts.out ? opts.amount : parseFloat(opts.amount) || 0) * U.price(s.sym)) : '&nbsp;'}</span><span class="balv">${opts.bal ?? ''}</span></div>
      ${opts.quick ? `<div class="qk">${opts.quick.map((q) => `<button type="button" data-q="${q}">${q}</button>`).join('')}</div>` : ''}
    </div>`;
  }

  /* moves: each says its two sides, the words around them and what its button does */
  const MOVES = {
    swap: { from: { sym: 'ETH', chain: 'eth' }, to: { sym: 'cETH', chain: 'rh' }, fee: 0.0015, route: 'x',
      hint: () => `Ethereum and ${C.chain.short} Chain, swapped directly, either way. <a href="#" data-route="rh">Already on ${C.chain.short}? Swap there</a>`,
      routes: true, go: 'swap', foot: 'Sign in · pick an amount · done in about 2–5 min. If anything stops, your funds come back.' },
    swaprh: { from: { sym: 'USDG', chain: 'rh' }, to: { sym: 'TSLA', chain: 'rh', priv: true }, fee: 0.003, route: 'rh',
      hint: () => `Swap anything on ${C.chain.name}, stock tokens too, and keep what you get private. <a href="#" data-route="x">Moving between chains?</a>`,
      routes: true, go: 'swap', foot: 'Routed through the deepest pools on ' + C.chain.name + '. Only you can see the result.' },
    shield: { from: { sym: 'ETH', chain: 'rh' }, to: { sym: 'cETH', chain: 'rh' }, fee: 0.001,
      hint: () => 'Make what you hold private, one for one. After this the chain sees nothing you do with it.', go: 'shield', foot: 'Shielding shows that you did it and how much; nothing after that.' },
    send: { from: { sym: 'cETH', chain: 'rh' }, to: null, fee: 0, go: 'send',
      hint: () => `<code class="id">${C.idPrefix}</code> stays private. An 0x address leaves the pool.` },
    earn: { from: { sym: 'cETH', chain: 'rh' }, to: { sym: 'COWL', chain: 'rh', label: 'COWL a day' }, fee: 0, go: 'earn', earn: true,
      hint: () => `Lend private ETH to the pool and earn ${C.ticker} every second. Withdraw any time.`, foot: `Paid in ${C.ticker}. The rate is set when the pool opens.` },
    bridge: { from: { sym: 'ETH', chain: 'eth' }, to: { sym: 'ETH', chain: 'rh' }, fee: 0, go: 'bridge',
      hint: () => `The canonical bridge to ${C.chain.name}. About 15 minutes in; out takes the rollup's exit window.`, foot: 'Arrives at the same address on the other chain.' },
  };
  U.MOVES = MOVES;

  // render a move card into `host`; tabs: which moves the card can switch between
  U.moveCard = (host, { tabs = null, start = 'swap', id = 'hx' } = {}) => {
    const st = { move: start, from: null, to: null, amount: '', toAddr: '', priv: true };
    // the card's own box stays put while what is in it is redrawn, so the glyph layer keeps watching the same element
    host.innerHTML = `<div id="${id}"></div>`;
    const box = host.firstElementChild;
    const load = (m) => { const M = MOVES[m]; st.move = m; st.from = { ...M.from }; st.to = M.to ? { ...M.to } : null; };
    load(start);

    const out = () => {
      const M = MOVES[st.move], a = parseFloat(st.amount) || 0;
      if (!st.to || !a) return 0;
      if (M.earn) return 0; // the lending rate is set when the pool opens
      return (a * U.price(st.from.sym) / (U.price(st.to.sym) || 1)) * (1 - M.fee);
    };
    const bal = (s) => { const b = window.Wallet.balances; if (s.chain !== 'rh' || !U.signedIn()) return ''; const v = s.sym === 'ETH' ? b.ETH : s.sym === 'USDG' ? b.USDG : null; return v == null ? '' : 'Balance ' + U.amt(v); };

    function tiles() {
      const M = MOVES[st.move], f = st.from, t = st.to;
      if (st.move === 'send') {
        const zero = /^0x/i.test(st.toAddr.trim());
        return `<div class="tiles"><div class="tile full">Chain sees<b>${zero ? 'the amount and the address: it leaves the pool' : 'nothing: not how much, not to whom'}</b></div></div>`;
      }
      if (st.move === 'earn') return `<div class="tiles"><div class="tile">APY<b>set when the pool opens</b></div><div class="tile">Paid in<b>${C.ticker}, every second</b></div></div>`;
      if (st.move === 'bridge') return `<div class="tiles"><div class="tile">Arrives<b>${f.chain === 'eth' ? 'about 15 min' : 'about 7 days'}</b></div><div class="tile">Gas<b>about $0.40</b></div></div>`;
      const rate = U.price(f.sym) / (U.price(t.sym) || 1) * (1 - M.fee);
      return `<div class="tiles"><div class="tile">Market<b>1 ${f.sym} = ${U.amt(rate)} ${t.sym}</b></div>
        <div class="tile">${st.move === 'shield' ? 'Fee' : 'Limits'}<b>${st.move === 'shield' ? (M.fee * 100).toFixed(1) + '%' : `<span class="u">${U.amt(10 / U.price(f.sym))}</span>–<span class="u">${U.amt(25000 / U.price(f.sym))}</span> ${f.sym}`}</b></div>
${st.move === 'swaprh' ? `<div class="tile full">Route<b>Uniswap v4 · ${f.sym}/${t.sym === 'ETH' ? 'USDG' : t.sym} · then shielded</b></div>` : ''}</div>`;
    }

    function goLabel() {
      const M = MOVES[st.move];
      if (!U.signedIn()) return `Sign in to ${M.go}`;
      if (!parseFloat(st.amount)) return 'Enter an amount';
      return { swap: 'Swap', shield: 'Shield', send: 'Send privately', earn: 'Start earning', bridge: 'Bridge' }[M.go];
    }

    function render() {
      const M = MOVES[st.move];
      const tabBar = tabs ? `<div class="seg" role="tablist">${tabs.map(([k, l]) => `<button type="button" role="tab" data-tab="${k}" aria-selected="${(st.move === k || (k === 'swap' && st.move === 'swaprh'))}">${l}</button>`).join('')}</div>` : '';
      if (st.move === 'more') {
        box.innerHTML = `<div class="swc">${tabBar}<div class="pick">${[
          ['#/borrow', 'Borrow', 'cUSD against ETH, COWL or stock tokens'], ['#/bridge', 'Bridge', 'Ethereum ⇄ ' + C.chain.name], ['#/pay', 'Pay', 'send, request, claim links'],
          ['#/etch', 'Etch', 'issue a token of your own'], ['#/rewards', 'Rewards', 'airdrop, points, farms'], ['#/' + 'cowl', '$' + C.ticker, 'price, orders, stake']].map(([h, b, s]) =>
          `<a class="opt" href="${h}" style="height:auto;padding:10px 14px;text-decoration:none"><span><b style="font-weight:500">${b}</b><br><small class="mute">${s}</small></span><span class="end">→</span></a>`).join('')}</div></div>`;
        wire(); return;
      }
      // swap and send work today in public, on Robinhood Chain: the real cards take over these two tabs
      if (U.trade && U.trade.on() && (st.move === 'swap' || st.move === 'swaprh' || st.move === 'send')) {
        box.innerHTML = `<div class="swc">${tabBar}<div data-pub></div></div>`;
        box.querySelector('.swc').addEventListener('click', (e) => { const t = e.target.closest('[data-tab]'); if (!t) return; if (t.dataset.tab === 'stake' || t.dataset.tab === 'lock') { location.hash = '#/cowl/' + t.dataset.tab; return; } load(t.dataset.tab); if (t.dataset.tab === 'more') st.move = 'more'; render(); });
        U.trade[st.move === 'send' ? 'send' : 'swap'](box.querySelector('[data-pub]'), { to: st.toAddr, amount: st.amount });
        return;
      }
      const o = out();
      const toSide = st.move === 'send'
        ? `<div class="f" data-side="to" style="min-height:100px"><div class="f-h"><span>To</span><span>anyone, on either chain</span></div>
            <input class="amt txt" data-addr placeholder="${C.idPrefix}…, name.rh or 0x…" value="${U.esc(st.toAddr)}" spellcheck="false" autocomplete="off" aria-label="Recipient"></div>`
        : side(M.earn ? 'You earn' : 'To', st.to, { out: true, amount: o, lock: st.move === 'shield' || M.earn || st.move === 'bridge' });
      box.innerHTML = `<div class="swc">${tabBar}
        <p class="hint">${M.hint()}</p>
        ${U.poolLive() ? '' : U.soon({ swap: 'Swapping', swaprh: 'Swapping', shield: 'Shielding', send: 'Sending privately', earn: 'Lending', bridge: "cowl's bridge" }[st.move])}
        ${M.routes ? `<div class="routes"><button type="button" data-route="x" aria-pressed="${st.move === 'swap'}">${U.mk('c-eth')} Ethereum ⇄ ${C.chain.short}</button><button type="button" data-route="rh" aria-pressed="${st.move === 'swaprh'}">${U.mk('c-rh')} On ${C.chain.short}</button></div>` : ''}
        ${side(st.move === 'send' ? 'You send' : M.earn ? 'You lend' : 'From', st.from, { amount: st.amount, bal: bal(st.from), dash: st.move === 'send', quick: st.move === 'send' ? ['0.1', '0.5', '1'] : null, lock: st.move === 'shield' && false })}
        <div class="mid"><button type="button" data-flip aria-label="Swap sides"><svg viewBox="0 0 24 24">${st.move === 'send' || M.earn || st.move === 'shield' ? DOWN_I : SWAP_I}</svg></button></div>
        ${toSide}
        ${tiles()}
        <button class="go" type="button" data-go>${goLabel()}</button>
        ${M.foot ? `<p class="foot">${M.foot}</p>` : ''}
      </div>`;
      wire();
    }

    function refreshOut() {
      const o = out(), to = host.querySelector('[data-side="to"] .amt'), from = host.querySelector('[data-side="from"]');
      if (to && !to.dataset.addr) to.value = o ? U.amt(o) : '';
      const tv = host.querySelector('[data-side="to"] .usdv'); if (tv) tv.innerHTML = o ? U.usd(o * U.price(st.to.sym)) : '&nbsp;';
      const fv = from?.querySelector('.usdv'); if (fv) fv.innerHTML = parseFloat(st.amount) ? U.usd(parseFloat(st.amount) * U.price(st.from.sym)) : '&nbsp;';
      const g = host.querySelector('[data-go]'); if (g) g.textContent = goLabel();
      const tl = host.querySelector('.tiles'); if (tl) tl.outerHTML = tiles();
    }

    function wire() {
      const root = host.querySelector('.swc');
      root.addEventListener('click', onClick);
      const a = root.querySelector('[data-side="from"] .amt');
      a?.addEventListener('input', () => { a.value = a.value.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1'); st.amount = a.value; refreshOut(); });
      const ad = root.querySelector('[data-addr]');
      ad?.addEventListener('input', () => { st.toAddr = ad.value; refreshOut(); });
    }

    function onClick(e) {
      const t = e.target.closest('button, a'); if (!t) return;
      if (t.dataset.tab) { load(t.dataset.tab === 'swap' ? 'swap' : t.dataset.tab); if (t.dataset.tab === 'more') st.move = 'more'; render(); return; }
      if (t.dataset.route) { e.preventDefault(); const amt = st.amount; load(t.dataset.route === 'rh' ? 'swaprh' : 'swap'); st.amount = amt; render(); return; }
      if (t.dataset.q) { st.amount = t.dataset.q; render(); return; }
      if (t.hasAttribute('data-flip')) {
        if (st.move !== 'swap' && st.move !== 'swaprh' && st.move !== 'bridge') return;
        const f = st.from, tt = st.to;
        st.from = { sym: tt.sym, chain: tt.chain };
        st.to = { sym: f.sym, chain: f.chain, priv: st.move === 'swaprh' ? true : undefined };
        render(); return;
      }
      if (t.dataset.pick) { pick(t.dataset.pick); return; }
      if (t.hasAttribute('data-go')) { go(); return; }
    }

    function pick(which) {
      const s = which === 'from' ? st.from : st.to;
      if (st.move === 'shield' && which === 'to') return;
      if (MOVES[st.move].earn && which === 'to') return;
      let list = CHAIN_TOKENS[s.chain];
      if (st.move === 'shield') list = ['ETH', 'USDG', 'COWL', 'TSLA', 'NVDA', 'SPY', 'AAPL'];
      if (st.move === 'send' || MOVES[st.move].earn) list = ['cETH', 'cUSD', 'COWL', 'TSLA', 'NVDA'];
      U.sheet({ title: 'Choose a token', body: `<div class="pick">${list.map((sym) => { const tt = U.tok(sym); return `<button type="button" data-sym="${sym}">${U.tk(sym)}<span><b>${sym}</b><small>${tt.name}${tt.priv ? ' · private' : ''}</small></span><span class="r">${U.pxText(sym)}</span></button>`; }).join('')}</div>`,
        onMount: (sh) => sh.addEventListener('click', (e) => {
          const b = e.target.closest('[data-sym]'); if (!b) return;
          s.sym = b.dataset.sym; s.label = undefined;
          if (st.move === 'shield') { st.to.sym = { ETH: 'cETH', USDG: 'cUSD' }[s.sym] || s.sym; st.to.priv = true; }
          U.closeSheet(); render();
        }) });
    }

    function go() {
      if (!U.signedIn()) return U.signIn(() => render());
      const a = parseFloat(st.amount);
      if (!a) { host.querySelector('[data-side="from"] .amt')?.focus(); return; }
      const M = MOVES[st.move], o = out();
      const rows = [['You ' + (st.move === 'send' ? 'send' : 'give'), `${U.amt(a)} ${st.from.sym} · ${U.chainName(st.from.chain)}`]];
      if (st.move === 'send') rows.push(['To', U.esc(st.toAddr || '—')]);
      else rows.push([M.earn ? 'You earn' : 'You get about', `${U.amt(o)} ${st.to.sym}${st.to.priv || U.tok(st.to.sym).priv ? ', private' : ''} · ${U.chainName(st.to.chain)}`]);
      rows.push(['Value', U.usd(a * U.price(st.from.sym))]);
      U.act({ swap: 'Swap', shield: 'Shield', send: 'Send privately', earn: 'Earn', bridge: 'Bridge' }[M.go], rows);
    }

    render();
    const off = window.Wallet.on(() => { if (host.isConnected) refreshOut(); else off(); });
    return { render, state: st };
  };

  /* ── charts ── */
  // a price walk that ends at `last`, n points
  U.series = (seed, n, last, vol = 0.04) => {
    const r = U.rng(seed), pts = [1];
    for (let i = 1; i < n; i++) pts.push(Math.max(0.05, pts[i - 1] * (1 + (r() - 0.47) * vol)));
    const k = last / pts[n - 1];
    return pts.map((p) => p * k);
  };
  U.lineChart = ({ data, w = 720, h = 320, labels = [], color = 'var(--blue)', candles = false, vols = null, log = false, unit = '$' }) => {
    const pad = { l: 14, r: 64, t: 26, b: 28 };
    const T = (v) => (log ? Math.log(v) : v);
    const lo = Math.min(...data), hi = Math.max(...data), L = T(lo) - (T(hi) - T(lo)) * 0.08, H = T(hi) + (T(hi) - T(lo)) * 0.08;
    const X = (i) => pad.l + (i / (data.length - 1)) * (w - pad.l - pad.r), Y = (v) => pad.t + (1 - (T(v) - L) / (H - L)) * (h - pad.t - pad.b);
    const f = (v) => (unit === '$' ? '$' + (v >= 100 ? v.toFixed(0) : v >= 1 ? v.toFixed(2) : v.toFixed(3)) : v.toPrecision(3));
    let body = '';
    const grid = [0.25, 0.5, 0.75].map((q) => { const v = log ? Math.exp(L + (H - L) * q) : L + (H - L) * q; const y = Y(v); return `<line x1="${pad.l}" x2="${w - pad.r}" y1="${y}" y2="${y}" stroke="var(--hair)"/><text x="${w - pad.r + 8}" y="${y + 4}">${f(v)}</text>`; }).join('');
    if (vols) { const vm = Math.max(...vols); body += vols.map((v, i) => `<rect x="${X(i) - 1}" y="${h - pad.b - (v / vm) * 44}" width="2" height="${(v / vm) * 44}" fill="var(--bar)" opacity=".5"/>`).join(''); }
    if (candles) {
      const step = 4, cw = ((w - pad.l - pad.r) / data.length) * step * 0.6;
      for (let i = 0; i + step < data.length; i += step) {
        const seg = data.slice(i, i + step + 1), o = seg[0], c = seg[seg.length - 1], hi2 = Math.max(...seg), lo2 = Math.min(...seg), up = c >= o, x = X(i + step / 2);
        body += `<line x1="${x}" x2="${x}" y1="${Y(hi2)}" y2="${Y(lo2)}" stroke="${up ? 'var(--green)' : 'var(--red)'}"/><rect x="${x - cw / 2}" y="${Y(Math.max(o, c))}" width="${cw}" height="${Math.max(1, Math.abs(Y(o) - Y(c)))}" fill="${up ? 'var(--green)' : 'var(--red)'}"/>`;
      }
    } else {
      const d = data.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join('');
      body += `<path d="${d}L${X(data.length - 1)},${h - pad.b}L${pad.l},${h - pad.b}Z" fill="url(#cg)" opacity=".5"/><path d="${d}" fill="none" stroke="${color}" stroke-width="1.6" stroke-linejoin="round"/>`;
      const hiI = data.indexOf(hi), loI = data.indexOf(lo);
      body += `<text class="lbl-hi" x="${X(hiI)}" y="${Y(hi) - 9}" text-anchor="middle">${f(hi)}</text><text class="lbl-hi" x="${X(loI) + 6}" y="${Y(lo) - 10}">${f(lo)}</text><circle cx="${X(loI)}" cy="${Y(lo)}" r="3" fill="none" stroke="${color}"/>`;
    }
    const last = data[data.length - 1], ly = Y(last);
    body += `<line x1="${pad.l}" x2="${w - pad.r}" y1="${ly}" y2="${ly}" stroke="var(--mute)" stroke-dasharray="2 3" opacity=".6"/><rect x="${w - pad.r + 2}" y="${ly - 9}" width="${pad.r - 4}" height="18" rx="3" fill="${color}"/><text x="${w - pad.r + 8}" y="${ly + 4}" style="fill:#fff">${f(last)}</text>`;
    const lab = labels.map(([i, t]) => `<text x="${X(i)}" y="${h - 8}" text-anchor="middle">${t}</text>`).join('');
    return `<svg class="chart" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" role="img" aria-label="Price chart"><defs><linearGradient id="cg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".45"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs>${grid}${body}${lab}</svg>`;
  };
  U.depthChart = ({ mid, w = 680, h = 200 }) => {
    const r = U.rng('depth'), n = 60, bids = [], asks = [];
    let cb = 0, ca = 0;
    for (let i = 0; i < n; i++) { cb += 120 + r() * 260; ca += 100 + r() * 220; bids.push([mid * (1 - 0.006 * (i + 3) / 2.4), cb]); asks.push([mid * (1 + 0.006 * (i + 3) / 2.2), ca]); }
    const lo = bids[n - 1][0], hi = asks[n - 1][0], mx = Math.max(cb, ca);
    const X = (p) => 6 + ((p - lo) / (hi - lo)) * (w - 12), Y = (v) => h - 26 - (v / mx) * (h - 40);
    const step = (arr) => arr.map(([p, v], i) => `${i ? 'L' : 'M'}${X(p).toFixed(1)},${Y(i ? arr[i - 1][1] : 0).toFixed(1)}L${X(p).toFixed(1)},${Y(v).toFixed(1)}`).join('');
    const b = step(bids), a = step(asks);
    const ticks = [0.2, 0.4, 0.6, 0.8].map((q) => { const p = lo + (hi - lo) * q; return `<text x="${X(p)}" y="${h - 6}" text-anchor="middle">$${p.toFixed(3)}</text><line x1="${X(p)}" x2="${X(p)}" y1="10" y2="${h - 26}" stroke="var(--hair)" stroke-dasharray="2 3"/>`; }).join('');
    return `<svg class="depth" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">${ticks}<path d="${b}L${X(bids[n - 1][0])},${h - 26}L${X(bids[0][0])},${h - 26}Z" fill="color-mix(in srgb, var(--green) 20%, transparent)" stroke="var(--green)"/><path d="${a}L${X(asks[n - 1][0])},${h - 26}L${X(asks[0][0])},${h - 26}Z" fill="color-mix(in srgb, var(--red) 20%, transparent)" stroke="var(--red)"/><line x1="${X(mid)}" x2="${X(mid)}" y1="6" y2="${h - 26}" stroke="var(--mute)" stroke-dasharray="3 3"/></svg>`;
  };
})();
