/* cowl trade: what works today, without the private pool. All of it is public and on-chain on Robinhood Chain:
   - swap ETH ⇄ COWL in the Uniswap v4 pool where $COWL trades (the pool Pons opened),
   - send ETH or COWL to an 0x address,
   - lock COWL in CowlLock until a date, and take it back after.
   Every transaction is signed in the user's own wallet. Nothing here holds funds or keys. */
(() => {
  const C = window.CONFIG, U = window.Cowl, W = window.Wallet, T = C.ticker, X = C.contracts;
  const P = C.cowlPool; // the ETH/COWL Uniswap v4 pool key
  const RE_ADDR = /^0x[0-9a-fA-F]{40}$/;

  /* ── ABI, by hand: only the shapes used here ── */
  const w = (v) => (typeof v === 'string' && v.startsWith('0x') ? v.slice(2).toLowerCase().padStart(64, '0') : BigInt.asUintN(256, BigInt(v)).toString(16).padStart(64, '0'));
  const pad = (h) => h + '0'.repeat((64 - (h.length % 64)) % 64);
  const bytes = (h) => { h = h.replace(/^0x/, ''); return w(h.length / 2) + pad(h); };
  // a tuple of static words ({s}) and dynamic tails ({d}), as abi.encode lays it out
  const enc = (parts) => { let head = '', tail = ''; const n = parts.length * 32; for (const p of parts) { if (p.d != null) { head += w(n + tail.length / 2); tail += p.d; } else head += p.s; } return head + tail; };
  const arr = (items) => w(items.length) + enc(items.map((d) => ({ d })));
  const words = (hex) => (hex || '').replace(/^0x/, '').match(/.{64}/g) || [];
  const hx = (v) => '0x' + BigInt(v).toString(16);
  const call = async (to, data) => W.rpc('eth_call', [{ to, data }, 'latest']);
  const big = async (to, data) => BigInt(await call(to, data));

  const keyWords = () => [P.c0, P.c1, P.fee, P.tickSpacing, P.hooks].map(w).join('');
  // V4Quoter.quoteExactInputSingle((key, zeroForOne, exactAmount, hookData)) -> amountOut
  async function quote(zeroForOne, amountIn) {
    const data = '0xaa9d21cb' + w(0x20) + keyWords() + w(zeroForOne ? 1 : 0) + w(amountIn) + w(0x100) + w(0);
    return BigInt('0x' + words(await call(X.uniswapV4Quoter, data))[0]);
  }
  // UniversalRouter.execute(V4_SWAP: SWAP_EXACT_IN_SINGLE, SETTLE_ALL, TAKE_ALL). This router carries
  // minHopPriceX36 before hookData in ExactInputSingleParams; 0 leaves the price limit to amountOutMinimum.
  function swapData(zeroForOne, amountIn, minOut, deadline) {
    const single = w(0x20) + keyWords() + w(zeroForOne ? 1 : 0) + w(amountIn) + w(minOut) + w(0) + w(0x140) + w(0);
    const inCur = zeroForOne ? P.c0 : P.c1, outCur = zeroForOne ? P.c1 : P.c0;
    const input = enc([{ d: bytes('060c0f') }, { d: arr([single, w(inCur) + w(amountIn), w(outCur) + w(minOut)].map(bytes)) }]);
    return '0x3593564c' + enc([{ d: bytes('10') }, { d: arr([bytes(input)]) }, { s: w(deadline) }]);
  }

  /* ── amounts ── */
  const parse = (txt) => U.live.parse(txt);
  const show = (v, dp) => { const n = Number(v) / 1e18; return dp != null ? n.toLocaleString('en-US', { maximumFractionDigits: dp }) : U.amt(n); };
  const me = () => (W.state.kind === 'wallet' ? W.state.address : null);
  const chainNow = async () => BigInt((await W.rpc('eth_getBlockByNumber', ['latest', false])).timestamp);
  const balOf = async (sym, who) => (sym === 'ETH' ? BigInt(await W.rpc('eth_getBalance', [who, 'latest'])) : big(X.COWL, '0x70a08231' + w(who)));
  const txLink = (r) => (r && r.transactionHash ? ` <a href="${C.chain.explorer}/tx/${r.transactionHash}" target="_blank" rel="noopener">View ↗</a>` : '');
  const GAS_KEEP = 200000000000000n; // 0.0002 ETH left for gas when "Max" is ETH

  // the wallet gate every action shares: signed in, with a browser wallet (a passkey holds no public tokens)
  function ready(redo) {
    if (!U.signedIn()) { U.signIn(redo); return false; }
    if (W.state.kind !== 'wallet') { U.toast('This needs a browser wallet (MetaMask, Rabby…) on ' + C.chain.name + '. Sign out and sign in with one.', 6000); return false; }
    return true;
  }
  async function steps(label, list) {
    let r = null;
    try {
      for (const [what, tx] of list) {
        U.toast(`${what}: approve it in your wallet`, 8000);
        r = await W.send(tx);
      }
      U.toast(`${label}: done.${txLink(r)}`, 8000);
      W.refresh();
      return r;
    } catch (e) {
      U.toast(U.esc(e && e.code === 4001 ? 'You cancelled it in your wallet.' : (e && (e.shortMessage || e.message)) || String(e)), 7000);
      return null;
    }
  }

  // one input row, styled like the swap card's
  const field = (label, sym, val, bal, opts = {}) => `<div class="f${opts.dash ? ' dash' : ''}" data-side="${opts.out ? 'to' : 'from'}">
      <div class="f-h"><span>${label}</span><span class="where">${opts.where || C.chain.name}</span></div>
      <div class="f-b"><input class="amt" inputmode="decimal" autocomplete="off" placeholder="0" aria-label="${label}" value="${U.esc(val)}" ${opts.out ? 'readonly tabindex="-1"' : 'data-in'}>
      <span class="coin" ${opts.pick ? 'role="button" tabindex="0" data-tsym' : ''}>${U.tk(sym)}<span>${sym}</span>${opts.pick ? '<svg class="car" viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>' : ''}</span></div>
      <div class="f-s"><span class="usdv">${opts.usd || '&nbsp;'}</span><span class="balv">${bal}</span></div>
    </div>`;
  const balText = async (sym) => { const who = me(); if (!who) return ''; try { const b = await balOf(sym, who); return `Balance ${show(b)} · <a href="#" data-max>Max</a>`; } catch { return ''; } };
  const usd = (sym, v) => (v && U.price(sym) ? U.usd((Number(v) / 1e18) * U.price(sym)) : '&nbsp;');

  /* ── swap ── */
  const SWAP_I = '<path d="M7 4v16M7 20l-3-3M7 20l3-3M17 20V4M17 4l-3 3M17 4l3 3"/>';
  function swap(host, init = {}) {
    const st = { buy: init.side !== 'sell', amount: init.amount || '', slip: 3, out: null, spot: null, seq: 0 };
    const from = () => (st.buy ? 'ETH' : T), to = () => (st.buy ? T : 'ETH');
    let timer = 0;

    async function spot() { // COWL per ETH for a tiny buy, for the price line and the price impact
      if (st.spot) return st.spot;
      const inn = 10n ** 13n; st.spot = Number(await quote(true, inn)) / Number(inn); return st.spot;
    }
    function impact(inn, out) {
      if (!st.spot || !inn || !out) return null;
      const rate = st.buy ? Number(out) / Number(inn) : Number(inn) / Number(out); // COWL per ETH either way
      return st.buy ? 1 - rate / st.spot : 1 - st.spot / rate;
    }
    async function requote() {
      const seq = ++st.seq, inn = parse(st.amount);
      if (!inn) { st.out = null; paint(); return; }
      try { await spot(); const out = await quote(st.buy, inn); if (seq === st.seq) { st.out = out; paint(); } }
      catch (e) { if (seq === st.seq) { st.out = 0n; paint('No quote: the pool cannot fill that amount.'); } }
    }
    function paint(err) {
      const inn = parse(st.amount), out = st.out, im = impact(inn, out), min = out ? out * BigInt(10000 - st.slip * 100) / 10000n : null;
      const o = host.querySelector('[data-side="to"] .amt'); if (o) o.value = out ? show(out) : '';
      const ov = host.querySelector('[data-side="to"] .usdv'); if (ov) ov.innerHTML = usd(to(), out);
      const iv = host.querySelector('[data-side="from"] .usdv'); if (iv) iv.innerHTML = usd(from(), inn);
      const t = host.querySelector('[data-tiles]');
      if (t) t.innerHTML = `<div class="tile">Price<b>${st.spot ? `1 ETH = ${Math.round(st.spot).toLocaleString('en-US')} ${T}` : '…'}</b></div>
        <div class="tile">Price impact<b${im != null && im > 0.05 ? ' style="color:var(--bad,#e5484d)"' : ''}>${im == null ? '—' : (Math.max(im, 0) * 100).toFixed(2) + '%'}</b></div>
        <div class="tile">You get at least<b>${min ? show(min) + ' ' + to() : '—'}</b></div>
        <div class="tile">Slippage<b><span class="qk" style="margin:0;display:inline-flex">${[1, 3, 5, 10].map((s) => `<button type="button" data-slip="${s}" style="${s === st.slip ? 'color:var(--ink);border-color:var(--ink)' : ''}">${s}%</button>`).join('')}</span></b></div>
        ${err ? `<div class="tile full">Note<b>${err}</b></div>` : ''}`;
      const g = host.querySelector('[data-tgo]');
      if (g) { g.textContent = !U.signedIn() ? 'Sign in to swap' : !inn ? 'Enter an amount' : st.buy ? `Buy ${T}` : `Sell ${T}`; g.disabled = !!(U.signedIn() && (!inn || !out)); }
    }
    async function render() {
      host.innerHTML = `<p class="hint">Buy or sell ${T} for ETH in the Uniswap v4 pool where it trades. This swap is public: the chain shows it.</p>
        ${field('You pay', from(), st.amount, '')}
        <div class="mid"><button type="button" data-tflip aria-label="Swap sides"><svg viewBox="0 0 24 24">${SWAP_I}</svg></button></div>
        ${field('You get, about', to(), '', '', { out: true })}
        <div class="tiles" data-tiles></div>
        <button class="go" type="button" data-tgo>…</button>
        <p class="foot">Pool ETH/${T} on Uniswap v4 · <a href="${C.market?.url || 'https://dexscreener.com/robinhood/' + P.id}" target="_blank" rel="noopener">chart ↗</a> · or buy on <a href="${U.buyUrl()}" target="_blank" rel="noopener">${C.launch.venue} ↗</a>. Private swaps are not built yet; to hold $${T} privately, use <a href="#/cowl/shield">Shield</a>.</p>`;
      paint();
      const b = await balText(from()); const bv = host.querySelector('[data-side="from"] .balv'); if (bv) bv.innerHTML = b;
      requote();
    }
    host.oninput = (e) => {
      if (!e.target.matches('[data-in]')) return;
      e.target.value = e.target.value.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1');
      st.amount = e.target.value; st.out = null; paint();
      clearTimeout(timer); timer = setTimeout(requote, 350);
    };
    host.onclick = async (e) => {
      const t = e.target.closest('button, a'); if (!t || !host.contains(t)) return;
      if (t.hasAttribute('data-tflip')) { st.buy = !st.buy; st.amount = ''; st.out = null; render(); return; }
      if (t.dataset.slip) { st.slip = +t.dataset.slip; paint(); return; }
      if (t.hasAttribute('data-max')) {
        e.preventDefault(); const who = me(); if (!who) return;
        let b = await balOf(from(), who); if (from() === 'ETH') b = b > GAS_KEEP ? b - GAS_KEEP : 0n;
        st.amount = U.live.fmt(b, 18).replace(/,/g, ''); host.querySelector('[data-in]').value = st.amount; st.out = null; paint(); requote(); return;
      }
      if (!t.hasAttribute('data-tgo')) return;
      if (!ready(() => render())) return;
      const who = me(), inn = parse(st.amount); if (!inn) return;
      t.disabled = true;
      try {
        const have = await balOf(from(), who);
        if (have < inn) { U.toast(`You have ${show(have)} ${from()}: not enough.`, 6000); return; }
        const out = await quote(st.buy, inn), min = out * BigInt(10000 - st.slip * 100) / 10000n;
        if (!out) { U.toast('The pool cannot fill that amount.'); return; }
        const dl = (await chainNow()) + 1200n;
        if (st.buy) {
          await steps(`Bought about ${show(out)} ${T}`, [[`Buy ${T}`, { to: X.uniswapV4Router, data: swapData(true, inn, min, dl), value: hx(inn) }]]);
        } else {
          const list = [];
          // the router takes COWL through Permit2: COWL -> Permit2 once, then Permit2 -> router for this amount, for 30 minutes
          const a1 = await big(X.COWL, '0xdd62ed3e' + w(who) + w(X.permit2));
          if (a1 < inn) list.push([`Let Permit2 move your ${T}`, { to: X.COWL, data: '0x095ea7b3' + w(X.permit2) + w((1n << 256n) - 1n) }]);
          const pw = words(await call(X.permit2, '0x927da105' + w(who) + w(X.COWL) + w(X.uniswapV4Router)));
          const pAmt = BigInt('0x' + (pw[0] || '0')), pExp = BigInt('0x' + (pw[1] || '0'));
          if (pAmt < inn || pExp < dl) list.push([`Let the Uniswap router take this ${T}`, { to: X.permit2, data: '0x87517c45' + w(X.COWL) + w(X.uniswapV4Router) + w(inn) + w(dl + 600n) }]);
          list.push([`Sell ${T}`, { to: X.uniswapV4Router, data: swapData(false, inn, min, dl) }]);
          await steps(`Sold ${show(inn)} ${T}`, list);
        }
        st.amount = ''; st.out = null; render();
      } catch (err) { U.toast(U.esc(err.message || String(err)), 6000); }
      finally { t.disabled = false; }
    };
    render();
    const off = W.on(() => (host.isConnected ? render() : off()));
  }

  /* ── send ── */
  function send(host, init = {}) {
    const st = { sym: init.sym || T, to: init.to || '', amount: init.amount || '' };
    async function render() {
      host.innerHTML = `<p class="hint">Send ETH or ${T} to any 0x address on ${C.chain.name}. This is a public transfer: the chain shows the amount and both addresses.</p>
        ${field('You send', st.sym, st.amount, '', { pick: true })}
        <div class="f" data-side="to" style="min-height:96px;margin-top:6px"><div class="f-h"><span>To</span><span>an 0x address</span></div>
          <input class="amt txt" data-addr placeholder="0x…" value="${U.esc(st.to)}" spellcheck="false" autocomplete="off" aria-label="Recipient"></div>
        <div class="tiles"><div class="tile full">Chain sees<b>the amount, your address and theirs</b></div></div>
        <button class="go" type="button" data-tgo>${!U.signedIn() ? 'Sign in to send' : 'Send ' + st.sym}</button>
        <p class="foot">To send privately, use <a href="#/cowl/shield">Shield</a>. Sending to a <code class="id">${C.idPrefix}</code> ID is not live yet.</p>`;
      const iv = host.querySelector('[data-side="from"] .usdv'); if (iv) iv.innerHTML = usd(st.sym, parse(st.amount));
      const b = await balText(st.sym); const bv = host.querySelector('[data-side="from"] .balv'); if (bv) bv.innerHTML = b;
    }
    host.oninput = (e) => {
      if (e.target.matches('[data-in]')) { e.target.value = e.target.value.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1'); st.amount = e.target.value; const iv = host.querySelector('[data-side="from"] .usdv'); if (iv) iv.innerHTML = usd(st.sym, parse(st.amount)); }
      if (e.target.matches('[data-addr]')) st.to = e.target.value.trim();
    };
    host.onclick = async (e) => {
      const t = e.target.closest('button, a, [data-tsym]'); if (!t || !host.contains(t)) return;
      if (t.hasAttribute('data-tsym')) { st.sym = st.sym === 'ETH' ? T : 'ETH'; st.amount = ''; render(); return; }
      if (t.hasAttribute('data-max')) {
        e.preventDefault(); const who = me(); if (!who) return;
        let b = await balOf(st.sym, who); if (st.sym === 'ETH') b = b > GAS_KEEP ? b - GAS_KEEP : 0n;
        st.amount = U.live.fmt(b, 18).replace(/,/g, ''); render(); return;
      }
      if (!t.hasAttribute('data-tgo')) return;
      if (!ready(() => render())) return;
      const who = me(), amt = parse(st.amount), to = st.to;
      if (to.toLowerCase().startsWith(C.idPrefix)) { U.toast(`Sending to a ${C.idPrefix} ID is not live yet. Use an 0x address, or Shield to send privately.`, 6000); return; }
      if (!RE_ADDR.test(to) || /^0x0{40}$/i.test(to) || to.toLowerCase() === X.COWL.toLowerCase()) { U.toast('Enter the 0x address of a wallet (not the token contract).', 6000); return; }
      if (!amt) { U.toast('Enter an amount.'); return; }
      t.disabled = true;
      try {
        const have = await balOf(st.sym, who);
        if (have < amt) { U.toast(`You have ${show(have)} ${st.sym}: not enough.`, 6000); return; }
        const tx = st.sym === 'ETH' ? { to, value: hx(amt) } : { to: X.COWL, data: '0xa9059cbb' + w(to) + w(amt) };
        const r = await steps(`Sent ${show(amt)} ${st.sym} to ${to.slice(0, 6)}…${to.slice(-4)}`, [[`Send ${st.sym}`, tx]]);
        if (r) { st.amount = ''; render(); }
      } finally { t.disabled = false; }
    };
    render();
    const off = W.on(() => (host.isConnected ? render() : off()));
  }

  /* ── lock ── */
  const DAY = 86400n;
  function lock(host) {
    const st = { amount: '', days: 90 };
    const when = (s) => new Date(Number(s) * 1000).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
    async function mine() {
      const who = me(); if (!who) return '<p class="note">Sign in with a wallet to see your locks.</p>';
      const n = Number(await big(X.lock, '0x9b10b6f5')), from = Math.max(0, n - 300), now = await chainNow();
      const all = await Promise.all([...Array(n - from).keys()].map((i) => call(X.lock, '0xd68f4dd1' + w(from + i)).then((h) => [from + i, words(h)])));
      const rows = all.filter(([, x]) => '0x' + x[0].slice(24) === who.toLowerCase() && '0x' + x[1].slice(24) === X.COWL.toLowerCase() && BigInt('0x' + x[3]) === 0n);
      if (!rows.length) return '<p class="note">You have no COWL locks yet.</p>';
      return `<div class="lst">${rows.reverse().map(([id, x]) => {
        const at = BigInt('0x' + x[2]), done = BigInt('0x' + x[4]) === 1n, amt = BigInt('0x' + x[5]);
        const right = done ? '<span class="mute">withdrawn</span>' : now >= at ? `<button class="btn sm" type="button" data-wd="${id}">Withdraw</button>` : `<span class="mute">until ${when(at)}</span>`;
        return `<div class="li"><span class="ic">${U.tk(T, 'sm')}</span><span><b>${show(amt, 2)} ${T}</b><small>lock #${id} · unlocks ${when(at)}</small></span><span></span>${right}</div>`;
      }).join('')}</div>`;
    }
    async function render() {
      host.innerHTML = `<p class="hint">Lock ${T} until a date in <a href="${C.chain.explorer}/address/${X.lock}" target="_blank" rel="noopener">CowlLock ↗</a>, a public contract: nobody can move it before then, you included. After the date only you can withdraw it.</p>
        ${field('You lock', T, st.amount, '')}
        <div class="tiles"><div class="tile full">Lock for<b><span class="qk" style="margin:0;display:inline-flex">${[30, 90, 180, 365].map((d) => `<button type="button" data-days="${d}" style="${d === st.days ? 'color:var(--ink);border-color:var(--ink)' : ''}">${d === 365 ? '1 year' : d + ' days'}</button>`).join('')}</span></b></div>
        <div class="tile full">Unlocks on<b data-unlock>${when(Date.now() / 1000 + st.days * 86400)}</b></div></div>
        <button class="go" type="button" data-tgo>${!U.signedIn() ? 'Sign in to lock' : 'Lock ' + T}</button>
        <p class="lbl" style="margin-top:18px"><span>Your ${T} locks</span><span></span></p><div data-mine><p class="note">…</p></div>`;
      const b = await balText(T); const bv = host.querySelector('[data-side="from"] .balv'); if (bv) bv.innerHTML = b;
      mine().then((h) => { const m = host.querySelector('[data-mine]'); if (m) m.innerHTML = h; }).catch(() => { const m = host.querySelector('[data-mine]'); if (m) m.innerHTML = '<p class="note">Could not read the locks.</p>'; });
    }
    host.oninput = (e) => {
      if (!e.target.matches('[data-in]')) return;
      e.target.value = e.target.value.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1'); st.amount = e.target.value;
      const iv = host.querySelector('[data-side="from"] .usdv'); if (iv) iv.innerHTML = usd(T, parse(st.amount));
    };
    host.onclick = async (e) => {
      const t = e.target.closest('button, a'); if (!t || !host.contains(t)) return;
      if (t.dataset.days) { st.days = +t.dataset.days; render(); return; }
      if (t.hasAttribute('data-max')) { e.preventDefault(); const who = me(); if (!who) return; st.amount = U.live.fmt(await balOf(T, who), 18).replace(/,/g, ''); render(); return; }
      if (t.dataset.wd) {
        if (!ready(() => render())) return;
        const r = await steps(`Withdrew lock #${t.dataset.wd}`, [['Withdraw', { to: X.lock, data: '0x00f714ce' + w(t.dataset.wd) + w(me()) }]]);
        if (r) render(); return;
      }
      if (!t.hasAttribute('data-tgo')) return;
      if (!ready(() => render())) return;
      const who = me(), amt = parse(st.amount);
      if (!amt) { U.toast('Enter an amount.'); return; }
      t.disabled = true;
      try {
        const have = await balOf(T, who);
        if (have < amt) { U.toast(`You have ${show(have)} ${T}: not enough.`, 6000); return; }
        const unlockAt = (await chainNow()) + BigInt(st.days) * DAY, list = [];
        const a = await big(X.COWL, '0xdd62ed3e' + w(who) + w(X.lock));
        if (a < amt) list.push([`Let CowlLock take this ${T}`, { to: X.COWL, data: '0x095ea7b3' + w(X.lock) + w(amt) }]);
        list.push([`Lock ${T}`, { to: X.lock, data: '0x15d7f88b' + w(X.COWL) + w(amt) + w(unlockAt) + w(who) }]);
        const r = await steps(`Locked ${show(amt, 2)} ${T} until ${when(unlockAt)}`, list);
        if (r) { st.amount = ''; render(); }
      } finally { t.disabled = false; }
    };
    render();
    const off = W.on(() => (host.isConnected ? render() : off()));
  }

  const on = () => U.launched() && !!P && !!X.uniswapV4Router && !!X.uniswapV4Quoter;
  U.trade = { on, swap, send, lock, _test: { swapData, quote, enc, arr, bytes } };
})();
