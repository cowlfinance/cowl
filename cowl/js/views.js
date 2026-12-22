/* cowl — the pages. Each view is { title, html(params), mount(el, params) }. */
(function () {
  const C = window.CONFIG, U = window.Cowl, W = window.Wallet, S = C.stats, T = C.ticker;
  const V = (U.views = {});
  const I = {
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    chev: '<path d="M9 6l6 6-6 6"/>',
    ext: '<path d="M7 17L17 7M9 7h8v8"/>',
    shield: '<path d="M12 3l7.5 3v5.5c0 4.6-3.2 8-7.5 9.5-4.3-1.5-7.5-4.9-7.5-9.5V6z"/><path d="M9 12l2.2 2.2L15.5 10"/>',
    spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M12 8l1.5 2.5L16 12l-2.5 1.5L12 16l-1.5-2.5L8 12l2.5-1.5z"/>',
    star: '<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"/>',
    check: '<path d="M9 11l3 3 8-8"/><path d="M20 12v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9"/>',
    coin: '<circle cx="12" cy="12" r="8.5"/><path d="M9.5 9h4a1.8 1.8 0 0 1 0 3.6h-3.5a1.8 1.8 0 0 0 0 3.6h4.5M12 7v2M12 16.2V18"/>',
    pool: '<circle cx="9" cy="12" r="5.5"/><circle cx="15" cy="12" r="5.5"/>',
    lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    chart: '<path d="M4 19h16"/><path d="M6 15l4-5 4 3 5-7"/>',
  };
  const svg = (d, cls = '') => `<svg viewBox="0 0 24 24" class="${cls}" aria-hidden="true">${d}</svg>`;
  const head = (h1, p, extra = '') => `<div class="pg-h"><h1 tabindex="-1">${h1}</h1>${p ? `<p>${p}</p>` : ''}${extra}</div>`;
  const ext = (h) => (/^https?:/.test(h) ? ' target="_blank" rel="noopener"' : '');
  // before launch: where $COWL launches, and the one address to trust
  const launchCard = (lead = '') => `<div class="narrow"><div class="card" style="margin-top:22px"><div style="display:flex;align-items:center;gap:14px">${U.tk('COWL')}<b style="font:400 40px/1 var(--serif)">Launching soon</b></div>
    <p class="note" style="margin:12px 0 0">${lead ? lead + ' ' : ''}$${T} launches on <a href="${C.launch.url}" target="_blank" rel="noopener">${C.launch.venue} ↗</a>, on ${C.chain.name}. Its address will be posted only here and on <a href="${C.links.x}" target="_blank" rel="noopener">${C.links.xHandle}</a>: trust no other.</p>
    <div class="acts" style="margin-top:14px"><a class="btn sm" href="${C.launch.url}" target="_blank" rel="noopener">${C.launch.venue} ↗</a><a class="btn sm" href="${C.links.x}" target="_blank" rel="noopener">${C.links.xHandle} on X ↗</a></div></div></div>`;
  const segLinks = (items, cur) => `<nav class="seg" aria-label="Views">${items.map(([href, l]) => `<a href="${href}" ${href === cur ? 'aria-current="page"' : ''}>${l}</a>`).join('')}</nav>`;

  /* ─────────────── home ─────────────── */
  V.home = {
    title: `${C.name} defi`,
    html: () => `
    <section class="hero">
      <h1 tabindex="-1">Private <em>DeFi</em> <span class="chs">${U.mk('c-rh')}${U.mk('tk-eth')}</span></h1>
      <p class="lead">One <code>${C.idPrefix}</code> ID for Ethereum and ${C.chain.name}. Shield ETH or $${C.ticker} in a private pool, live today.</p>
      ${U.launched()
        ? `<a class="ann" href="${U.buyUrl()}" target="_blank" rel="noopener">${svg(I.star)}<b>Live</b><span>Buy $${T} on ${C.launch.venue}</span><span aria-hidden="true">↗</span></a>`
        : `<a class="ann" href="${C.launch.url}" target="_blank" rel="noopener">${svg(I.star)}<b>Soon</b><span>$${T} launches on ${C.launch.venue}</span><span aria-hidden="true">↗</span></a>`}
    </section>
    <div id="card-host"></div>
    <div class="earn"><a href="#/cowl/stake"><span>EARN</span>${U.tk('COWL')}<span>${U.live.on('staking') ? `<b data-apr>…</b> · stake ${T}` : `staking opens ${U.launched() ? 'soon' : 'after launch'}`}</span></a></div>
    <section class="count" aria-label="Activity">
      ${U.live.on('staking') ? `<div><span class="big num" data-staked>…</span><i>${T} staked</i></div>`
        : U.launched() ? `<div><span class="big num" data-holders-big>…</span><i>${T} holders</i></div>`
        : `<div><span class="big">Soon</span><i>$${T} on ${C.launch.venue}</i></div>`}
      <div class="chk">${U.launched()
        ? `Only this address: <a class="mono" href="${C.chain.explorer}/token/${C.contracts.COWL}" target="_blank" rel="noopener">${C.contracts.COWL.slice(0, 6)}…${C.contracts.COWL.slice(-4)}</a>`
        : `The only $${T} is the one launched on ${C.launch.venue}`}</div>
      <div class="prices" id="prices"></div>
    </section>
    <div class="tick" aria-label="Recent activity"${U.launched() ? '' : ' hidden'}><b><span class="dot live"></span>ON-CHAIN</b><div class="tick-w"><div class="tick-r" id="tick"></div></div></div>

    <section class="sec">
      <div class="sec-h"><h2>One ID, <em>both chains</em>.</h2><a class="pill" href="#/bridge">Bridge →</a></div>
      <p class="sec-sub">The design: settled on Ethereum, proven across, private on ${C.chain.name}. Sign-in, the ${C.idPrefix} ID and the private pool (Shield) work today; the bridge is not live yet.</p>
      <div class="box">
        <div class="oid-top">
          <div class="side">${U.mk('tk-eth')}Ethereum</div>
          <div class="me">${U.tk('COWL')}<code>${C.idPrefix}…</code><span>from your wallet or a passkey</span></div>
          <div class="side r">${C.chain.short}${U.mk('c-rh')}</div>
        </div>
        ${[
          ['COWL', 'COWL', 'public, sells for ETH', 'COWL', 'private, swaps and farms', 'bridge'],
          ['ETH', 'ETH', 'your ETH, on Ethereum', 'cETH', 'private ETH, one for one', 'bridge'],
          ['USDC', 'USDC', 'dollars you deposit', 'cUSD', 'private dollars, backed by USDG', 'mints', true],
          ['USDT', 'USDT', 'your dollars, on Ethereum', 'cUSD', 'private dollars, one for one', 'bridge'],
        ].map(([l, ls, lt, r, rt, how, one]) => `<div class="oid-row">
          <div class="a">${U.tk(l)}<div><b>${ls}</b><small>${lt}</small></div></div>
          <div class="lane${one ? ' one' : ''}">${one ? '' : '<span class="ar l"></span>'}<span class="ar r"></span><span class="p"></span><span class="p b"></span><i>${how}</i></div>
          <div class="a r"><div><b>${r}</b><small>${rt}</small></div>${U.tk(r)}</div></div>`).join('')}
        <div class="kept">
          <div class="kept-h"><h3>${C.chain.name}, settled on Ethereum</h3><a class="pill" href="#/stats">All stats →</a></div>
          <div class="kept-m"><span>Live &nbsp;<b>Last 24 h</b></span><span id="blk-t">reading…</span></div>
          ${lens()}
          <div class="kept-s"><span>${C.chain.short} block <b class="num" id="blk">…</b></span><span>settles on Ethereum</span>${U.launched() ? `<span>${T} holders <b class="num" data-holders>…</b></span>` : ''}</div>
        </div>
      </div>
    </section>

    <section class="sec">
      <div class="sec-h"><h2>Assets</h2><a class="pill" href="#/assets">All assets →</a></div>
      <div class="box" id="assets-box"></div>
    </section>

    <section class="sec">
      <div class="sec-h"><h2>Built on</h2><a class="pill" href="#/build">Build →</a></div>
      <div class="g3">
        ${[[C.chain.name, `where cowl's contracts live, read live by this site`, U.mk('c-rh'), 'var(--field)', '#/build'],
           ['Blockscout', `holders and transfers on this site come from its API`, '<img src="img/brands/blockscout.png" alt="Blockscout logo" width="52" height="52" loading="lazy">', '#fff', C.chain.explorer],
           [C.launch.venue, `where $${T} ${U.launched() ? 'launched' : 'launches'}`, `<b style="font:400 30px/1 var(--serif);color:#131417">${C.launch.venue[0]}</b>`, 'var(--lime)', U.launched() ? U.buyUrl() : C.launch.url]].map(([n, d, logo, bg, h]) =>
          `<a class="ig" href="${h}"${ext(h)}><span class="lg" style="background:${bg}">${logo}</span><span><b>${n}</b><span>${d}</span></span>${/^https?:/.test(h) ? svg(I.ext, 'ext') : ''}</a>`).join('')}
      </div>
      <p class="press">We forked <a href="https://github.com/src-company/tacit" target="_blank" rel="noopener">tacit ↗</a> (MIT) to keep developing it in the Robinhood ecosystem. Thanks to <a href="https://x.com/SB_Rozz" target="_blank" rel="noopener">Rozz Wei ↗</a>.</p>
    </section>

    <section class="sec">
      <div class="sec-h"><h2>Community</h2><a class="pill" href="#/crowd">Crowd →</a></div>
      <div class="g4">${community()}</div>
    </section>`,
    mount(el) {
      U.moveCard(el.querySelector('#card-host'), { tabs: U.launched() ? [['swap', 'Swap'], ['send', 'Send'], ['stake', 'Stake'], ['lock', 'Lock'], ['more', 'More']] : [['shield', 'Shield'], ['swap', 'Swap'], ['send', 'Send'], ['earn', 'Earn'], ['more', 'More']], start: 'swap' });
      el.querySelector('#prices').innerHTML = ['ETH', 'COWL'].map((s) => `<span>${U.tk(s)}${s} <b${U.price(s) ? ` data-px="${s}"` : ''}>${U.pxText(s)}</b></span>`).join('');
      assets(el.querySelector('#assets-box'));
      liveBlock(el);
      homeFigures(el);
      communityFigures(el);
    },
  };

  function lens() {
    return `<svg class="lens" viewBox="0 0 1000 110" preserveAspectRatio="none" aria-hidden="true">
      <path id="lz-a" d="M90 55 Q500 -5 910 55" fill="none" stroke="var(--hair-2)"/>
      <path id="lz-b" d="M90 55 Q500 115 910 55" fill="none" stroke="var(--hair-2)"/>
      <line x1="500" x2="500" y1="20" y2="92" stroke="var(--hair-2)"/>
      <text x="500" y="14" text-anchor="middle">proof</text>
      <circle cx="80" cy="50" r="8" fill="var(--lime)"/><text x="80" y="78" text-anchor="middle">${C.chain.short}</text>
      <circle cx="920" cy="50" r="8" fill="var(--blue)"/><text x="920" y="78" text-anchor="middle">Ethereum</text>
      <text x="920" y="26" text-anchor="middle">private</text><text x="920" y="102" text-anchor="middle">public</text>
      ${[0, 1, 2, 3, 4, 5].map((i) => `<circle r="2.6" fill="${i % 2 ? 'var(--blue)' : 'var(--lime)'}"><animateMotion dur="${5 + i}s" begin="-${i * 1.3}s" repeatCount="indefinite"><mpath href="#lz-${i % 2 ? 'a' : 'b'}"/></animateMotion></circle>`).join('')}
    </svg>`;
  }
  function countUp(el) {
    if (!el) return; const to = +el.dataset.count, t0 = performance.now();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = U.int(to); return; }
    const f = (t) => { const k = Math.min(1, (t - t0) / 1400), e = 1 - (1 - k) ** 3; el.textContent = U.int(to * e); if (k < 1 && el.isConnected) requestAnimationFrame(f); };
    requestAnimationFrame(f);
  }
  // the front page's live figures: staking, holders, and COWL's latest transfers as the ticker
  async function homeFigures(el) {
    if (!U.launched()) return;
    const set = (s, v) => { const n = el.querySelector(s); if (n) n.innerHTML = v; };
    U.live.counters().then((c) => {
      set('[data-holders]', U.int(c.holders));
      const hb = el.querySelector('[data-holders-big]'); if (hb) { hb.dataset.count = c.holders; countUp(hb); }
    }).catch(() => { set('[data-holders]', '—'); set('[data-holders-big]', '—'); });
    if (U.live.on('staking')) U.live.stakeInfo(null).then((s) => {
      set('[data-apr]', U.live.aprText(s));
      const st = el.querySelector('[data-staked]'); if (st) { st.dataset.count = Number(s.total / 10n ** 18n); countUp(st); }
    }).catch(() => { set('[data-apr]', 'stake'); set('[data-staked]', '—'); });
    const box = el.querySelector('.tick'), r = el.querySelector('#tick');
    try {
      const a = await U.live.activity();
      if (!a.length) throw new Error('no transfers yet');
      const row = a.map((x) => `<a href="${C.chain.explorer}/tx/${x.tx}" target="_blank" rel="noopener">${U.tk('COWL')}<b>${U.live.fmt(x.v, 0)} ${T}</b> ${x.what} · ${U.ago(Math.round((Date.now() - x.ts) / 60000))}</a>`).join('');
      if (r) r.innerHTML = row + row;
    } catch (e) { if (box) box.hidden = true; }
  }
  // the community tiles, the same on the front page and Crowd
  function community() {
    const t = U.launched()
      ? [['x', C.links.xHandle, 'news, on X', C.links.x], ['holders', '<span data-c-holders>…</span>', `${T} holders`, `${C.chain.explorer}/token/${C.contracts.COWL}?tab=holders`],
         ['buy', C.launch.venue, `where $${T} trades`, U.buyUrl()], ['chain', C.chain.id, C.chain.name, C.chain.explorer]]
      : [['x', C.links.xHandle, 'news and the launch, on X', C.links.x], ['launch', 'Soon', `$${T} launches on ${C.launch.venue}`, C.launch.url],
         C.links.source ? ['source', 'GitHub', 'all of our code, open source', C.links.source] : ['source', 'MIT', 'open source, forked from tacit', 'https://github.com/src-company/tacit'], ['chain', C.chain.id, C.chain.name, C.chain.explorer]];
    return t.map(([k, n, l, h]) =>
      `<a class="cm" href="${h}"${ext(h)}><div class="avs">${[0, 1, 2].map((i) => `<img class="av" alt="" src="${U.pixel(k + i, 68)}">`).join('')}</div><b class="num">${n}</b><span>${l}</span></a>`).join('');
  }
  function communityFigures(el) {
    if (!U.launched()) return;
    U.live.counters().then((c) => el.querySelectorAll('[data-c-holders]').forEach((n) => (n.textContent = U.int(c.holders)))).catch(() => el.querySelectorAll('[data-c-holders]').forEach((n) => (n.textContent = '—')));
  }
  let blkTimer = 0;
  function liveBlock(el) {
    clearInterval(blkTimer);
    const read = async () => {
      const b = el.querySelector('#blk'), t = el.querySelector('#blk-t');
      if (!b?.isConnected) return clearInterval(blkTimer);
      try { const n = parseInt(await W.rpc('eth_blockNumber'), 16); b.textContent = U.int(n); t.textContent = new Date().toISOString().slice(11, 16) + ' UTC · live'; }
      catch { b.textContent = '—'; t.textContent = 'chain not reachable from here'; }
    };
    read(); blkTimer = setInterval(read, 12000);
  }

  const ASSETS = [
    U.launched()
      ? { sym: 'COWL', h: `$${T}, <em>live on ${C.chain.short}</em>.`, sub: `Launched on ${C.launch.venue}. Staking ${C.contracts.staking ? 'is live' : 'opens soon'}; Shield keeps it private.`,
        stats: [['<span data-a-holders>…</span>', 'holders'], ['<span data-a-supply>…</span>', 'supply'], [C.launch.venue, 'where it trades']],
        go: [`Buy $${T} ↗`, U.buyUrl()], more: [['Token page →', '#/cowl'], ['Follow on X →', C.links.x]], about: `Holders and transfers on <a href="${C.chain.explorer}/token/${C.contracts.COWL}" target="_blank" rel="noopener">Blockscout</a>` }
      : { sym: 'COWL', h: `$${T}, <em>launching on ${C.launch.venue}</em>.`, sub: `${T} launches on ${C.launch.venue}, on ${C.chain.name}. Its address will be posted only here and on ${C.links.xHandle}: trust no other.`,
        stats: [['Soon', 'launch on ' + C.launch.venue], [C.chain.short, 'where it lives'], ['MIT', 'open source']],
        go: [`${C.launch.venue} ↗`, C.launch.url], more: [['Follow on X →', C.links.x], ['Whitepaper →', '#/whitepaper']], about: 'Staking opens after launch; Shield keeps it private' },
    { sym: 'cETH', h: 'cETH is ETH that <em>earns privately, on either chain</em>.', sub: 'Shield ETH and it becomes cETH: same value, nobody sees what you do with it.',
      stats: [['1 : 1', 'with ETH, in and out'], ['2', 'chains it earns on'], ['Not yet', 'not built']], go: ['See how it works', '#/defi'], more: [['Whitepaper →', '#/whitepaper']], about: 'Not live yet: cETH is not built' },
    { sym: 'cUSD', h: 'cUSD is a dollar, <em>private on Robinhood</em>.', sub: 'Backed one for one by USDG, or borrowed against what you hold. Nobody can tie the loan to you.',
      stats: [['1 : 1', 'with USDG'], ['Nobody', 'can tie the loan to you'], ['Any time', 'to repay and take it back']], go: ['Borrow cUSD', '#/borrow'], more: [['Borrow page →', '#/borrow']], about: 'Not live yet: cUSD is not built. USDG is the dollar stablecoin on ' + C.chain.name },
    { sym: 'TSLA', label: 'Stocks', h: 'Stock tokens, <em>held privately</em>.', sub: `Buy TSLA, NVDA, SPY and more on ${C.chain.name}, and keep the position to yourself.`,
      stats: [['1 : 1', 'with the stock token'], ['Nobody', 'sees your position'], ['24 / 7', 'to trade and move']], go: ['Buy privately', '#/defi'], more: [['Borrow against them →', '#/borrow']], about: 'Stock tokens are issued on ' + C.chain.name + '; holding them privately is not built yet' },
  ];
  function assets(box, cur = 0) {
    const a = ASSETS[cur];
    box.innerHTML = `<div class="atabs" role="tablist">${ASSETS.map((x, i) => `<button type="button" role="tab" data-i="${i}" aria-selected="${i === cur}">${U.tk(x.sym)}${x.label || x.sym}</button>`).join('')}</div>
      <div class="apanel"><div class="art">${U.tk(a.sym)}</div><div>
        <h2>${a.h}</h2><p class="sub">${a.sub}</p>
        <div class="stats3">${a.stats.map(([b, s]) => `<div class="stat"><b class="num">${b}</b><span>${s}</span></div>`).join('')}</div>
        <div class="acts"><a class="go" href="${a.go[1]}"${ext(a.go[1])} style="display:inline-grid;place-items:center;text-decoration:none">${a.go[0]}</a>${a.more.map(([l, h]) => `<a class="pill" href="${h}"${ext(h)}>${l}</a>`).join('')}</div>
        <div class="about"><span>About ${a.label || a.sym}</span><span>${a.about}</span></div></div></div>`;
    box.querySelector('.atabs').onclick = (e) => { const b = e.target.closest('[data-i]'); if (b) assets(box, +b.dataset.i); };
    if (a.sym === 'COWL' && U.launched()) {
      const put = (s, v) => { const n = box.querySelector(s); if (n) n.textContent = v; };
      U.live.counters().then((c) => put('[data-a-holders]', U.int(c.holders))).catch(() => put('[data-a-holders]', '—'));
      U.live.supply().then((v) => put('[data-a-supply]', U.live.short(v))).catch(() => put('[data-a-supply]', '—'));
    }
  }

  /* ─────────────── portfolio ─────────────── */
  V.portfolio = {
    title: 'Portfolio',
    html: () => `<div class="pg-h" style="text-align:left;display:flex;justify-content:space-between;align-items:flex-end;gap:16px;flex-wrap:wrap">
      <div><h1 tabindex="-1">Portfolio</h1><p>Everything you hold, by asset. Where it sits is the small print.</p></div><a href="#" data-refresh class="mute" style="font-size:13px">Refresh</a></div>
      <div class="cols wide" id="pf"></div>`,
    mount(el) {
      const draw = () => {
        const s = W.state, b = W.balances, on = !!s.kind;
        const rows = on && s.kind === 'wallet' ? [
          ['ETH', b.ETH, C.chain.short + ', public'], ['WETH', b.WETH, C.chain.short + ', public', 'ETH'], ['USDG', b.USDG, C.chain.short + ', public'],
          ['cETH', 0, C.chain.short + ', private'], ['cUSD', 0, C.chain.short + ', private'], ['COWL', C.contracts.COWL ? b.COWL : 0, C.contracts.COWL ? C.chain.short + ', public' : 'both chains'],
        ] : on ? [['cETH', 0, C.chain.short + ', private'], ['cUSD', 0, C.chain.short + ', private'], ['COWL', 0, 'both chains']] : [];
        // a live COWL balance has no market price until its pool exists: show no dollar value for it
        const priced = (sym) => !(sym === 'COWL' && C.contracts.COWL);
        const total = rows.reduce((t, [sym, v, , p]) => t + (priced(sym) ? (v || 0) * U.price(p || sym) : 0), 0);
        el.querySelector('#pf').innerHTML = `<div class="stack">
          <div class="card"><span class="k">Total</span><span class="big-n num">${on ? U.usd(total, 2) : '—'}</span><p class="note" style="margin:10px 0 0">${on ? (s.kind === 'wallet' ? `${W.short(s.address)} on ${W.onRobinhood() ? C.chain.name : '<a href="#" data-switch>another chain: switch to ' + C.chain.short + '</a>'}` : 'Passkey on this device · private balances only') : 'Open a wallet to see what it is worth.'}</p></div>
          <div class="card"><span class="k">Assets</span>${on ? `<table class="tbl" style="margin-top:8px"><thead><tr><th>Asset</th><th>Where</th><th class="r">Amount</th><th class="r">Value</th></tr></thead><tbody>
            ${rows.map(([sym, v, w, p]) => `<tr><td><span style="display:inline-flex;gap:10px;align-items:center">${U.tk(p ? 'ETH' : sym, 'sm')}${sym}</span></td><td class="mute">${w}</td><td class="r">${v == null ? '<span class="skel">0.0000</span>' : U.amt(v)}</td><td class="r">${v == null ? '' : priced(sym) ? U.usd((v || 0) * U.price(p || sym), 2) : '<span class="mute">no market yet</span>'}</td></tr>`).join('')}</tbody></table>`
            : `<p class="note" style="margin:10px 0 0">Open your ${C.name} wallet to see what you hold privately. <a href="#" data-signin>Open it</a></p>`}</div></div>
          <div class="stack"><div class="card"><h3>Needs you</h3><p class="note">Nothing is waiting on you.</p></div>
          <div class="card"><h3>Positions</h3><p class="note">No liquidity, farm or loan yet. <a href="#/defi/farm">Farm</a> · <a href="#/borrow">Borrow against ETH or ${T}</a></p></div></div>`;
      };
      draw();
      const off = W.on(() => (el.isConnected ? draw() : off()));
      el.addEventListener('click', (e) => {
        if (e.target.closest('[data-refresh]')) { e.preventDefault(); W.refresh(); U.toast('Reading balances from ' + C.chain.name + '…'); }
        if (e.target.closest('[data-signin]')) { e.preventDefault(); U.signIn(); }
        if (e.target.closest('[data-switch]')) { e.preventDefault(); W.switchChain().catch((x) => U.toast(U.esc(x.message))); }
      });
      if (!W.state.kind) setTimeout(() => el.isConnected && !W.state.kind && U.signIn(), 250);
    },
  };

  /* ─────────────── $COWL ─────────────── */
  // once $COWL is live, the tabs are what works today; the private ones (shield, bridge, orders, vote) come back with the pool
  const TOKEN_TABS_LIVE = [['price', 'Price'], ['swap', 'Swap'], ['shield', 'Shield'], ['stake', 'Stake'], ['lock', 'Lock'], ['send', 'Send'], ['manage', 'Manage']];
  const TOKEN_TABS_SOON = [['price', 'Price'], ['orders', 'Orders'], ['shield', 'Shield'], ['stake', 'Stake'], ['bridge', 'Bridge'], ['fast', 'Fast bridge'], ['manage', 'Manage'], ['vote', 'Vote']];
  V.cowl = {
    title: `$${T} · ${C.name}`,
    html: (p) => {
      const tab = p[0] || 'price';
      return `<div class="pg-h"><h1 tabindex="-1" style="font-size:44px">$${T}</h1>${segLinks((U.launched() ? TOKEN_TABS_LIVE : TOKEN_TABS_SOON).map(([k, l]) => ['#/cowl' + (k === 'price' ? '' : '/' + k), l]), '#/cowl' + (tab === 'price' ? '' : '/' + tab))}</div><div id="tp"></div>`;
    },
    mount(el, p) {
      const tab = p[0] || 'price', host = el.querySelector('#tp');
      if (tab === 'price' || tab === 'orders') { tokenPage(host, tab); if (U.live.on('COWL')) U.live.onchainCard(host.appendChild(document.createElement('div'))); return; }
      if (tab === 'shield' && U.priv && U.priv.on()) return U.priv.panel(host);
      if (tab === 'shield') { host.innerHTML = '<div id="mc"></div>'; const m = U.moveCard(host.querySelector('#mc'), { start: 'shield' }); m.state.from.sym = 'COWL'; m.state.to.sym = 'COWL'; m.state.to.priv = true; m.render(); return; }
      if (tab === 'stake') return stakeCard(host);
      if (tab === 'swap' || tab === 'lock' || tab === 'send') {
        if (!U.trade.on()) { host.innerHTML = launchCard(); return; }
        host.innerHTML = '<div class="swc"><div data-pub></div></div>';
        // a swap link can carry an amount and a side: #/cowl/swap/0.01 or #/cowl/swap/1000000/sell
        return U.trade[tab](host.querySelector('[data-pub]'), tab === 'swap' ? { amount: (p[1] || '').replace(/[^0-9.]/g, ''), side: p[2] } : {});
      }
      if (tab === 'bridge' || tab === 'fast') { host.innerHTML = `<div id="mc"></div><p class="pg-note">${tab === 'fast' ? 'Fast: a provider fronts the exit, in minutes, for a fee.' : 'Standard: the canonical bridge.'} <a href="#/bridge">All routes →</a></p>`; const m = U.moveCard(host.querySelector('#mc'), { start: 'bridge' }); m.state.from.sym = 'COWL'; m.state.to.sym = 'COWL'; m.render(); return; }
      if (tab === 'manage' && U.live.on('COWL')) return U.live.manageCard(host);
      if (tab === 'manage') { host.innerHTML = launchCard(); return; }
      if (tab === 'vote') return V.govern.mount(host.appendChild(Object.assign(document.createElement('div'), { innerHTML: V.govern.html().replace(/<div class="pg-h">[\s\S]*?<\/div>/, '') })));
    },
  };
  // $COWL: before launch, where it launches; after, the way to buy it and its market where one is indexed
  const mktRows = () => {
    const m = C.market;
    return m ? `<dt>Liquidity</dt><dd>${U.compact(m.liq)}</dd><dt>24 h volume</dt><dd>${U.compact(m.vol)}</dd><dt>Market cap</dt><dd>${U.compact(m.mcap)}</dd><dt>Chart</dt><dd><a href="${m.url}" target="_blank" rel="noopener">DEX Screener ↗</a></dd>`
      : `<dt>Price</dt><dd>on ${C.launch.venue}: <a href="${U.buyUrl()}" target="_blank" rel="noopener">see it there ↗</a></dd>`;
  };
  function tokenPage(host) {
    if (!U.launched()) { host.innerHTML = launchCard(); return; }
    host.innerHTML = `<div class="narrow"><div class="card" style="margin-top:22px">
      <div style="display:flex;align-items:center;gap:14px">${U.tk('COWL')}<b class="num" style="font:400 40px/1 var(--serif)" data-px="COWL">${U.pxText('COWL')}</b></div>
      <dl class="kv" data-mkt style="margin-top:10px">${mktRows()}</dl>
      <div class="acts" style="margin-top:14px"><a class="go" href="${U.buyUrl()}" target="_blank" rel="noopener" style="display:inline-grid;place-items:center;text-decoration:none;width:auto;padding:0 26px;margin:0">Buy $${T} ↗</a><a class="btn sm" href="#/cowl/swap">Swap here</a><a class="btn sm" href="#/cowl/stake">Stake</a><a class="btn sm" href="#/cowl/lock">Lock</a><a class="btn sm" href="${C.chain.explorer}/token/${C.contracts.COWL}" target="_blank" rel="noopener">Blockscout ↗</a></div></div></div>`;
    U.live.market().then(() => { const d = host.querySelector('[data-mkt]'); if (d) d.innerHTML = mktRows(); }).catch(() => {});
  }
  function stakeCard(host) {
    if (U.live.on('staking') && U.live.on('COWL')) return U.live.stakeCard(host);
    host.innerHTML = U.launched()
      ? `<div class="narrow"><div class="card" style="margin-top:22px"><h3>Staking opens soon</h3><p class="note">Staking for $${T} is deployed after launch and opens here as soon as it is live. <a href="${C.links.x}" target="_blank" rel="noopener">${C.links.xHandle}</a> posts the moment it does.</p><div class="acts" style="margin-top:12px"><a class="btn sm" href="${U.buyUrl()}" target="_blank" rel="noopener">Buy $${T} ↗</a></div></div></div>`
      : launchCard('Staking opens after launch.');
  }

  /* ─────────────── DeFi ─────────────── */
  V.defi = {
    title: `${C.name} defi`,
    html: (p) => { const t = p[0] || 'swap'; return head('DeFi', U.launched() ? `Swap and stake $${T} today, in public, and shield it in the private pool. Private swaps and farms are not built yet.` : 'Swap, farm and stake. Staking comes first; private swaps and farms are not built yet.', `<div>${segLinks(U.launched() ? [['#/defi', 'Swap'], ['#/defi/stake', 'Stake']] : [['#/defi', 'Swap'], ['#/defi/farm', 'Farm'], ['#/defi/stake', 'Stake']], t === 'swap' ? '#/defi' : '#/defi/' + t)}</div>`) + '<div id="dh"></div>'; },
    mount(el, p) {
      const t = p[0] || 'swap', h = el.querySelector('#dh');
      if (t === 'swap') U.moveCard(h, { start: 'swap' });
      else if (t === 'stake') stakeCard(h);
      else h.innerHTML = `<div class="narrow">${farmList()}</div>`;
    },
  };
  function farmList() {
    return `${U.poolLive() ? '' : U.soon('Farming')}<p class="lbl"><span>Farms</span><span>paid in ${T}</span></p><div class="lst">
      ${[['COWL', 'ETH', 'Public · not live yet', '—'], ['cETH', 'cUSD', 'Private · not live yet', '—'], ['TSLA', 'USDG', 'Private · not live yet', '—']].map(([a, b, s, apr]) =>
        `<a class="li" href="#/cowl" data-farm="${a}/${b}"><span class="pair">${U.tk(a, 'sm')}${U.tk(b, 'sm')}</span><span><b>${a} / ${b}</b><small>${s}</small></span><span class="n">${apr}<small>APR now</small></span><span class="btn sm">Farm</span></a>`).join('')}
      <a class="li" href="#/portfolio"><span class="ic">${svg(I.shield)}</span><span><b>Your private positions</b><small>Harvest and unbond</small></span><span></span>${svg(I.chev, 'chev')}</a></div>`;
  }

  /* ─────────────── Pay ─────────────── */
  V.pay = {
    title: `${C.name} payments`,
    html: (p) => { const t = p[0] || 'send'; return head('Pay', `Send to anyone, ask to be paid, or leave ${T} for someone with no wallet yet.`, `<div>${segLinks([['#/pay', 'Send'], ['#/pay/request', 'Request'], ['#/pay/links', 'Claim links']], t === 'send' ? '#/pay' : '#/pay/' + t)}</div>`) + '<div id="ph"></div>'; },
    mount(el, p) {
      const t = p[0] || 'send', h = el.querySelector('#ph');
      if (t === 'send') return U.moveCard(h, { start: 'send' });
      const req = t === 'request';
      h.innerHTML = `<div class="swc">${U.poolLive() ? '' : U.soon(req ? 'Paying a request' : 'A claim link')}<p class="hint">${req ? 'Ask for an amount. Whoever opens the link pays you privately, from either chain.' : `Put ${T} or cETH behind a link. Whoever opens it first claims it, wallet or not.`}</p>
        <div class="f${req ? '' : ' priv dash'}"><div class="f-h"><span>${req ? 'You ask for' : 'You leave'}</span><span class="where">${U.mk('c-rh', 'xs')} ${C.chain.short}, private</span></div><div class="f-b"><input class="amt" placeholder="0" inputmode="decimal" data-v><span class="coin">${U.tk(req ? 'cETH' : 'COWL')}${req ? 'cETH' : T}</span></div></div>
        <div class="f" style="margin-top:8px;min-height:0"><div class="f-h"><span>Note</span><span>only the payer sees it</span></div><input class="amt txt" data-n placeholder="${req ? 'dinner, invoice #12…' : 'happy birthday'}"></div>
        <div class="tiles"><div class="tile full">${req ? 'Link' : 'Claim link'}<b class="mono" data-l style="font-size:12.5px;word-break:break-all">—</b></div></div>
        <button class="go" data-go>${req ? 'Make the link' : 'Make a claim link'}</button></div>`;
      h.querySelector('[data-go]').onclick = async () => {
        const v = parseFloat(h.querySelector('[data-v]').value) || 0; if (!v) return h.querySelector('[data-v]').focus();
        if (!req) return U.act('Make a claim link', [['You leave', `${U.amt(v)} ${T}`], ['Claimable by', 'whoever opens the link first']]);
        if (!U.signedIn()) return U.signIn();
        const link = `${location.origin}${location.pathname}#/pay/to/${W.state.id}/${v}`;
        h.querySelector('[data-l]').textContent = link; U.copy(link, 'Link copied');
      };
    },
  };

  /* ─────────────── Bridge ─────────────── */
  V.bridge = {
    title: `${C.name} bridge`,
    html: (p) => { const t = p[0] || 'overview'; return head('Bridge', `Move money between Ethereum and ${C.chain.name}.`, `<div>${segLinks([['#/bridge', 'Overview'], ['#/bridge/move', 'Ethereum ⇄ ' + C.chain.short], ['#/bridge/swap', 'ETH ⇄ ETH swap'], ['#/bridge/notes', 'Notes'], ['#/bridge/providers', 'Providers']], t === 'overview' ? '#/bridge' : '#/bridge/' + t)}</div>`) + '<div id="bh"></div>'; },
    mount(el, p) {
      const t = p[0] || 'overview', h = el.querySelector('#bh');
      if (t === 'move') return U.moveCard(h, { start: 'bridge' });
      if (t === 'swap') return U.moveCard(h, { start: 'swap' });
      if (t === 'notes') { h.innerHTML = `<div class="narrow">${U.soon('Notes')}<div class="card" style="margin-top:14px"><h3>Your notes</h3><p class="note">${U.signedIn() ? 'No notes yet. Private value you bridge or shield shows here, to merge, split or follow while it moves.' : 'Sign in to see your notes.'}</p>${U.signedIn() ? '' : '<button class="go" data-si>Sign in</button>'}</div></div>`; h.querySelector('[data-si]')?.addEventListener('click', () => U.signIn()); return; }
      if (t === 'providers') { h.innerHTML = `<div class="narrow"><div class="card" style="margin-top:22px"><h3>Providers</h3><p class="note">Providers front fast moves and swaps, and are paid a fee. Anyone can be one. None run yet: they are not built.</p><a class="btn" href="#/build" style="margin-top:14px">How to run one →</a></div></div>`; return; }
      const way = (b, s, href = '#/bridge/move') => `<a class="way" href="${href}"><b>${b} →</b><span>${s}</span></a>`;
      h.innerHTML = `<div class="narrow" style="margin-top:18px">${U.poolLive() ? '' : U.soon("cowl's bridge")}</div><p class="pg-note">Pick what you have and where it should go. Each route shows its time and fee.</p>
      <div class="bro wrap">
        <div class="card"><h3><span class="pairx">${U.mk('tk-eth')}→${U.mk('c-rh')}</span>Ethereum to ${C.chain.short}</h3><p class="sub">Arrives private on ${C.chain.name}.</p>
          <div class="brr"><div class="who">${U.tk('ETH')}<span><b>ETH</b><small>for private ETH</small></span></div><div>${way('Swap', "about 2–5 min · a provider's rate", '#/bridge/swap')}${way('Standard', 'about 15 min · gas about $0.40')}</div></div>
          <div class="brr"><div class="who">${U.tk('COWL')}<span><b>${T}</b><small>as private ${T}</small></span></div><div>${way('Standard', 'about 15 min · gas about $0.40')}${way('Fast', 'minutes · a provider fronts it, for a fee')}</div></div>
          <div class="brr"><div class="who"><span><b>Other tokens</b><small>USDC, USDT</small></span></div><div><div class="toks">${['USDC', 'USDT'].map((s) => `<span>${U.tk(s)}${s}</span>`).join('')}</div><p class="note mono" style="font-size:12.5px;margin:8px 0 0">about 15 min · arrives as cUSD</p></div></div>
        </div>
        <div class="card"><h3><span class="pairx">${U.mk('c-rh')}→${U.mk('tk-eth')}</span>${C.chain.short} to Ethereum</h3><p class="sub">Arrives at your Ethereum address.</p>
          <div class="brr"><div class="who">${U.tk('ETH')}<span><b>ETH</b><small>for ETH</small></span></div><div>${way('Swap', "about 2–5 min · a provider's rate", '#/bridge/swap')}</div></div>
          <div class="brr"><div class="who">${U.tk('COWL')}<span><b>${T}</b><small>from private ${T}</small></span></div><div>${way('Standard', "the rollup's exit, about 7 days · gas about $1")}${way('Fast', 'minutes · from 0.3% fee · a provider fronts the exit')}</div></div>
          <div class="brr"><div class="who"><span><b>Other tokens</b><small>held privately</small></span></div><div><div class="toks">${['cETH', 'cUSD', 'USDG'].map((s) => `<span>${U.tk(s)}${s}</span>`).join('')}</div><p class="note mono" style="font-size:12.5px;margin:8px 0 0">about 7 days, or minutes with a provider</p></div></div>
        </div>
      </div>
      <p class="wrap note" style="display:flex;justify-content:space-between;gap:12px;margin-top:16px;flex-wrap:wrap"><span>${T} already private, in notes? See them, merge or split them, or follow ones still moving.</span><a href="#/bridge/notes" style="color:var(--ink);font-weight:500">Notes →</a></p>`;
    },
  };

  /* ─────────────── Borrow ─────────────── */
  V.borrow = {
    title: `${C.name} borrow`,
    html: (p) => { const t = p[0] || 'eth', names = { eth: 'ETH', cowl: T, stocks: 'stock tokens' };
      return head('Borrow', `Borrow without selling your ETH, ${T} or stocks.`, `<div>${segLinks([['#/borrow', 'Against ETH'], ['#/borrow/cowl', 'Against ' + T], ['#/borrow/stocks', 'Against stocks']], t === 'eth' ? '#/borrow' : '#/borrow/' + t)}</div>
      <p class="pg-note">Keep your ${names[t] || 'ETH'}, borrow cUSD or cETH. No interest; one fee when you borrow.</p><p class="pg-note"><a href="#how" data-how>How borrowing works ↓</a></p>`) + '<div id="vh"></div>'; },
    mount(el, p) {
      const t = p[0] || 'eth', col = { eth: 'cETH', cowl: 'COWL', stocks: 'TSLA' }[t] || 'cETH', h = el.querySelector('#vh');
      const st = { vault: 'cUSD', act: 'Borrow', amt: '' };
      h.innerHTML = `<div class="cols wide"><div class="stack">
        <div class="card vstat"><div style="display:flex;justify-content:space-between"><span class="k">Vault status</span><span class="note" style="font-size:12px" data-read>read just now · <a href="#" data-r>Refresh</a></span></div>
          <h3 data-h><span class="dot"></span>Checking borrowing capacity…</h3><div class="chk" data-c>Checking the prices…</div>
          <table class="tbl" style="margin-top:14px"><thead><tr><th></th><th class="r">${U.tk('cUSD', 'xs')} cowl Dollar <span class="mute">cUSD</span></th><th class="r">${U.tk('cETH', 'xs')} cowl Ether <span class="mute">cETH</span></th></tr></thead><tbody>
          <tr><td class="mute">Borrowing</td><td class="r" data-b1><span class="dot"></span> Checking</td><td class="r" data-b2><span class="dot"></span> Checking</td></tr>
          <tr><td class="mute">Room to borrow</td><td class="r" data-room1>—</td><td class="r" data-room2>—</td></tr>
          <tr><td class="mute">Against</td><td class="r">${U.tk(col, 'xs')} ${col}</td><td class="r">${U.tk(col, 'xs')} ${col}</td></tr>
          <tr><td class="mute">Smallest debt</td><td class="r">10 cUSD</td><td class="r">0.004 cETH</td></tr>
          <tr><td class="mute">Fee</td><td class="r">1%</td><td class="r">1%</td></tr>
          <tr><td class="mute">Most you can borrow</td><td class="r">${t === 'stocks' ? '50%' : t === 'cowl' ? '40%' : '75%'} of value</td><td class="r">${t === 'stocks' ? '45%' : t === 'cowl' ? '35%' : '—'}</td></tr>
          <tr><td class="mute">Trades at</td><td class="r">—</td><td class="r">—</td></tr>
          <tr><td class="mute">Borrowed so far</td><td class="r">—</td><td class="r">—</td></tr></tbody></table>
          <details style="margin-top:12px"><summary class="mute" style="cursor:pointer;font-size:13px">More figures ↓</summary><dl class="kv"><dt>Liquidation at</dt><dd>${t === 'stocks' ? '60%' : '85%'} of value</dd><dt>Price source</dt><dd>the pool's own TWAP + a guard</dd><dt>Oracle</dt><dd>none</dd></dl></details></div>
        <div class="card"><div style="display:flex;justify-content:space-between"><span class="k">Where cUSD sells</span><span class="note" style="font-size:12px">Peg · 0.05% fee</span></div>
          <div class="seg" style="display:flex;margin-top:12px"><button aria-selected="true" style="flex:1;text-align:left"><span class="pair">${U.tk('cUSD', 'xs')}${U.tk('USDG', 'xs')}</span> cUSD / USDG <small class="mute">Peg · 0.05%</small></button><button style="flex:1;text-align:left"><span class="pair">${U.tk('cUSD', 'xs')}${U.tk('USDG', 'xs')}</span> cUSD / USDG <small class="mute">Backstop · 0.3%</small></button></div>
          <dl class="kv"><dt>Price</dt><dd>—</dd><dt>In the pool</dt><dd>— (not live yet)</dd><dt>Range</dt><dd>0.98 – 1.02 USDG</dd></dl>
          <a href="#/defi/farm" style="display:inline-block;margin-top:12px;font-weight:500">Add liquidity ↓</a></div>
      </div>
      <div class="stack"><div><p class="note" style="margin:0 0 6px">Choose a vault</p><div class="seg" style="display:flex" data-vault><button style="flex:1" aria-selected="true" data-v="cUSD">${U.tk('cUSD', 'xs')} cowl Dollar</button><button style="flex:1" data-v="cETH">${U.tk('cETH', 'xs')} cowl Ether</button></div></div>
        <div class="card sidecard" id="vcard"></div>
        <div class="card sidecard"><span class="k">Your vault</span><p class="note" data-yv>${U.signedIn() ? 'No vault yet. Deposit to open one.' : '<a href="#" data-si>Connect a wallet</a> to see your vault.'}</p></div>
        <a href="#/borrow/${t === 'stocks' ? 'eth' : 'stocks'}" style="font-weight:500">Or borrow cUSD against ${t === 'stocks' ? 'ETH' : 'stock tokens'} →</a></div></div>
      <div class="doc" id="how"><h2>How borrowing works</h2><p>Put ${col} in a vault and borrow up to the vault's limit in cUSD or cETH. There is no interest: you pay 1% once, when you borrow, and repay whenever you like.</p><p>The vault is private: the chain sees that a vault exists, not whose it is or how much is in it. If its value falls to the liquidation line, anyone can repay the debt and take the collateral at a discount, which keeps every cUSD backed.</p><p>cUSD trades against USDG in a pool held near the peg; that pool, not an oracle, is where the vault reads its price.</p></div>`;
      const vc = h.querySelector('#vcard');
      const draw = () => {
        const a = parseFloat(st.amt) || 0;
        vc.innerHTML = `<div style="display:flex;justify-content:space-between"><span class="k">cowl ${st.vault === 'cUSD' ? 'Dollar' : 'Ether'} vault</span><span class="note" style="font-size:12px" data-vs><span class="dot"></span> Not live yet</span></div>
          <div class="seg" style="display:flex;margin-top:12px" data-act>${['Deposit', 'Borrow', 'Repay', 'Withdraw'].map((x) => `<button style="flex:1" aria-selected="${st.act === x}">${x}</button>`).join('')}</div>
          <p class="note" style="margin:14px 0 6px">${st.act === 'Deposit' || st.act === 'Withdraw' ? col : st.vault} to ${st.act.toLowerCase()}</p>
          <div class="inp"><input inputmode="decimal" placeholder="0.00" style="font:400 24px var(--mono)" value="${st.amt}" data-a>${U.tk(st.act === 'Deposit' || st.act === 'Withdraw' ? col : st.vault)}<span class="mute">${st.act === 'Deposit' || st.act === 'Withdraw' ? col : st.vault}</span></div>
          <div class="pct">${['25%', '50%', '75%', 'Max'].map((x) => `<button data-p>${x}</button>`).join('')}</div>
          <button class="go" data-go>${U.signedIn() ? (a ? st.act : 'Enter an amount') : 'Connect wallet'}</button>`;
      };
      draw();
      vc.addEventListener('input', (e) => { if (e.target.matches('[data-a]')) { st.amt = e.target.value.replace(/[^0-9.]/g, ''); vc.querySelector('[data-go]').textContent = U.signedIn() ? (parseFloat(st.amt) ? st.act : 'Enter an amount') : 'Connect wallet'; } });
      vc.addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.closest('[data-act]')) { st.act = b.textContent; st.amt = ''; draw(); }
        else if (b.hasAttribute('data-p')) U.toast(U.signedIn() ? 'Nothing in this vault yet' : 'Connect a wallet first');
        else if (b.hasAttribute('data-go')) U.act(`${st.act} · ${st.vault} vault`, [[st.act, `${U.amt(parseFloat(st.amt) || 0)} ${st.act === 'Deposit' || st.act === 'Withdraw' ? col : st.vault}`], ['Collateral', col], ['Fee', st.act === 'Borrow' ? '1%, once' : 'none']]);
      });
      h.querySelector('[data-vault]').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; st.vault = b.dataset.v; b.parentElement.querySelectorAll('button').forEach((x) => x.setAttribute('aria-selected', x === b)); draw(); });
      const check = () => {
        const set = (s, v) => { const n = h.querySelector(s); if (n) n.innerHTML = v; };
        set('[data-h]', '<span class="dot"></span>Checking borrowing capacity…'); set('[data-c]', 'Checking the prices…');
        setTimeout(() => {
          if (!h.isConnected) return;
          set('[data-h]', '<span class="dot"></span>Borrowing is not live yet'); set('[data-c]', 'Vaults are not built yet. Nothing can be deposited or borrowed.');
          set('[data-b1]', '<span class="dot"></span> Not live'); set('[data-b2]', '<span class="dot"></span> Not live');
          set('[data-room1]', '—'); set('[data-room2]', '—');
        }, 900);
      };
      check();
      h.addEventListener('click', (e) => {
        if (e.target.closest('[data-r]')) { e.preventDefault(); check(); }
        if (e.target.closest('[data-si]')) { e.preventDefault(); U.signIn(); }
      });
      el.querySelector('[data-how]')?.addEventListener('click', (e) => { e.preventDefault(); h.querySelector('#how').scrollIntoView({ behavior: 'smooth' }); });
    },
  };

  /* ─────────────── Rewards ─────────────── */
  V.rewards = {
    title: `${C.name} rewards`,
    html: () => head('Rewards', U.live.on('staking') ? `${T} staking rewards, read live from ${C.chain.name}. Points and farms are not built yet.` : `Staking rewards start when staking for $${T} opens${U.launched() ? '' : ', after launch'}. Points and farms are not built yet.`) + `<div class="narrow">
      ${U.launched() ? `<form class="inp" style="margin-top:24px;height:56px" data-f><input placeholder="0x address on ${C.chain.short}" aria-label="Address to check" data-q spellcheck="false"><button class="btn sm" type="submit" aria-label="Check">→</button></form>
      <div class="center" style="margin-top:12px"><button class="btn" data-cw>${U.signedIn() ? 'Check my wallet' : 'Connect wallet'}</button></div>
      <div data-res></div>` : launchCard()}
      <p class="lbl"><span>${U.live.on('staking') ? 'Live' : 'Next'}</span><span>paid in ${T}</span></p>
      <div class="lst"><a class="li" href="#/cowl/stake"><span class="ic">${svg(I.coin)}</span><span><b>Stake ${T}</b><small>${U.live.on('staking') ? '<span class="dot on"></span> Rewards stream every second from the staking contract' : `Opens ${U.launched() ? 'soon' : 'after launch'}`}</small></span><span class="n" data-rapr>${U.live.on('staking') ? '…' : '—'}<small>now</small></span><span class="btn sm">Stake</span></a></div>
      <p class="lbl"><span>Later</span><span>not live yet</span></p>
      <div class="lst">
        ${[['#/defi/farm', I.pool, 'Farms', `${T}/ETH and private pools, paid in ${T}`], ['#/quiver', I.star, 'Quiver points', 'Points for private deposits'], ['#/tasks', I.check, 'Tasks', `Small jobs paid in ${T}`], ['#/prove', I.spark, 'Prove', 'Lend a device to the prover swarm']].map(([h, ic, b, s]) =>
          `<a class="li" href="${h}"><span class="ic">${svg(ic)}</span><span><b>${b}</b><small>${s}</small></span><span class="n mute" style="font-size:12px">not live yet</span>${svg(I.chev, 'chev')}</a>`).join('')}
      </div>
      <nav class="links"><a href="#/cowl">$${T}</a><a href="#/cowl/stake">Stake</a><a href="#/stats">Stats</a><a href="${C.links.x}" target="_blank" rel="noopener">X ↗</a></nav>
      <p class="addr">${U.tk('COWL', 'xs')} $${T} <b>${C.contracts.COWL || 'launches on ' + C.launch.venue}</b>${C.contracts.COWL ? `<a href="#" data-copy>Copy</a><a href="${C.chain.explorer}/token/${C.contracts.COWL}" target="_blank" rel="noopener">Blockscout ↗</a>` : `<a href="${C.launch.url}" target="_blank" rel="noopener">${C.launch.venue} ↗</a>`}</p></div>`,
    mount(el) {
      el.querySelector('[data-copy]')?.addEventListener('click', (e) => { e.preventDefault(); U.copy(C.contracts.COWL, 'Address copied'); });
      if (!U.launched()) return;
      const res = el.querySelector('[data-res]'), F = U.live.fmt;
      const box = (inner) => `<div class="card" style="margin-top:18px">${inner}</div>`;
      const show = async (q) => {
        if (!/^0x[0-9a-fA-F]{40}$/.test(q)) { res.innerHTML = box(`<p class="note" style="margin:0">Enter an 0x address on ${C.chain.name}. Private balances are not shown here: only their owner can open them, on Shield.</p>`); return; }
        res.innerHTML = box('<p class="note" style="margin:0">Reading it from the chain…</p>');
        try {
          const r = await U.live.rewardsOf(q);
          res.innerHTML = box(`<span class="k">${U.esc(q.slice(0, 8) + '…' + q.slice(-6))}</span><dl class="kv"><dt>Holds</dt><dd>${F(r.bal)} ${T}</dd>${r.staked != null ? `<dt>Staked</dt><dd>${F(r.staked)} ${T}</dd><dt>Rewards waiting</dt><dd>${F(r.earned, 4)} ${T}</dd>` : '<dt>Staked</dt><dd class="mute">staking opens soon</dd>'}${r.votes != null ? `<dt>Votes</dt><dd>${F(r.votes, 0)} ${T}</dd>` : ''}</dl>`);
        } catch (e) { res.innerHTML = box('<p class="note" style="margin:0">Could not read it from the chain. Try again in a moment.</p>'); }
      };
      el.querySelector('[data-f]').addEventListener('submit', (e) => { e.preventDefault(); const q = el.querySelector('[data-q]').value.trim(); if (q) show(q); });
      el.querySelector('[data-cw]').addEventListener('click', () => (U.signedIn() ? show(W.state.address || W.state.id) : U.signIn(() => show(W.state.address || W.state.id))));
      if (U.live.on('staking')) U.live.stakeInfo(null).then((s) => { const n = el.querySelector('[data-rapr]'); if (n) n.innerHTML = `${U.live.aprText(s)}<small>now</small>`; }).catch(() => {});
    },
  };

  /* ─────────────── the pages in the menu ─────────────── */
  const tiles = (arr) => `<div class="tg wrap">${arr.map(([k, h, p, btn, href, n]) => `<div class="card">${k ? `<span class="k">${k}</span>` : ''}${n != null ? `<span class="big-n num">${n}</span>` : ''}<h3 style="margin-top:${n != null ? 6 : k ? 8 : 0}px">${h}</h3><p>${p}</p>${btn ? `<a class="btn" href="${href || '#'}" ${href ? '' : 'data-act="' + U.esc(btn) + '"'}>${btn}</a>` : ''}</div>`).join('')}</div>`;
  const actOn = (el) => el.addEventListener('click', (e) => { const a = e.target.closest('[data-act]'); if (a) { e.preventDefault(); U.act(a.dataset.act, [['Action', a.dataset.act]]); } });

  V.assets = {
    title: 'Assets',
    html: () => head('Assets', 'Every asset cowl knows, where it lives and whether it is private.') + `<div class="wrap"><div class="card" style="margin-top:26px;padding:8px 10px"><table class="tbl"><thead><tr><th>Asset</th><th>What it is</th><th>Lives on</th><th>Kind</th><th class="r">Price</th></tr></thead><tbody>
      ${Object.entries(C.tokens).map(([s, t]) => `<tr><td><span style="display:inline-flex;gap:10px;align-items:center">${U.tk(s, 'sm')}<b style="font-weight:500">${s}</b></span></td><td class="mute">${t.name}</td><td class="mute">${U.CHAIN_TOKENS.eth.includes(s) && U.CHAIN_TOKENS.rh.includes(s) ? 'both' : U.CHAIN_TOKENS.eth.includes(s) ? 'Ethereum' : C.chain.short}</td><td>${t.priv ? '<span class="acc">private</span> <small class="mute">not live yet</small>' : t.stock ? 'stock token' : 'public'}</td><td class="r"${(U.price(s) && !t.stock) || s === 'COWL' ? ` data-px="${s}"` : ''}>${U.pxText(s)}</td></tr>`).join('')}</tbody></table></div>
      <p class="pg-note">ETH is live from CoinGecko. Stock token prices are a reference from ${C.stockPricesAsOf}. ${U.launched() ? `$${T} is priced from its DEX pair once one is indexed.` : `$${T} launches on ${C.launch.venue}.`}</p>
      <p class="pg-note"><a href="#/portfolio">Your holdings →</a></p></div>`,
  };
  V.chain = {
    title: `Stake ${T}`,
    html: () => head(`Stake <em>${T}</em>`, U.live.on('staking') ? `Stake ${T} on ${C.chain.name} and earn ${T}, every second.` : `Staking opens ${U.launched() ? 'soon' : 'after $' + T + ' launches'}.`) + `<div id="stk"></div>` +
      (U.live.on('staking') ? `<div class="narrow"><div class="card" style="margin-top:22px"><h3>What is public</h3><dl class="kv"><dt>Public</dt><dd style="font-family:var(--sans);max-width:360px">Your stake and your rewards, like any token on ${C.chain.short}.</dd><dt>Private</dt><dd style="font-family:var(--sans);max-width:360px">Private staking is not built yet. To hold $${T} privately, use Shield.</dd><dt>Contract</dt><dd style="font-family:var(--sans);max-width:360px"><a href="${C.chain.explorer}/address/${C.contracts.staking}" target="_blank" rel="noopener">Staking on Blockscout ↗</a></dd></dl></div></div>` : ''),
    mount: (el) => stakeCard(el.querySelector('#stk')),
  };
  V.quiver = {
    title: 'Quiver beta',
    html: () => head('Quiver <em>beta</em>', `Private ETH, USDG and stock tokens on ${C.chain.name}. Deposit, earn points, keep it to yourself.`) + '<div id="qv"></div>' +
      tiles([['Points', 'Points for deposits', 'Deposits will earn points every hour once Quiver opens.', null], ['Assets', 'ETH · USDG · stocks', 'Shield any of them; withdraw any time to any address.', null], ['Status', 'Not live yet', 'Quiver opens with the private pool.', null]]),
    mount: (el) => U.moveCard(el.querySelector('#qv'), { start: 'shield' }),
  };
  V.paypool = {
    title: 'Pay pool',
    html: () => head('Pay pool', 'Put cETH or cUSD in the pay pool once, then pay anyone in it instantly and privately.') + '<div id="pp"></div>' +
      tiles([['How', 'One deposit, many payments', 'Payments inside the pool are instant and cost almost nothing; only deposits and withdrawals touch the chain.', null], ['Who', `Anyone with a ${C.idPrefix} ID`, 'Pay a name, an ID or a link. They can take it out to any address.', 'Send', '#/pay']]),
    mount: (el) => U.moveCard(el.querySelector('#pp'), { start: 'shield' }),
  };
  V.orders = {
    title: `${T} orders`,
    html: () => head(`${T} <em>orders</em>`, `Limit orders for ${T} open with its market.`) + `<div class="narrow"><div class="card" style="margin-top:22px">${U.launched() ? `<h3>Not live yet</h3><p class="note">Limit orders are not built yet. Today $${T} trades on ${C.launch.venue}: <a href="${U.buyUrl()}" target="_blank" rel="noopener">buy it there ↗</a></p>` : `<h3>Not launched yet</h3><p class="note">$${T} launches on <a href="${C.launch.url}" target="_blank" rel="noopener">${C.launch.venue} ↗</a>. Limit orders are not built yet.</p>`}</div></div>`,
  };
  V.etch = {
    title: 'Etch',
    html: () => head('Etch', `Issue a token of your own on ${C.chain.name}, with a hidden or a fair-launch supply.`) + `<div class="narrow">${U.soon('Etching')}</div><div class="cols wrap">
      <form class="card" data-etch><span class="k">Your token</span>
        <p class="note" style="margin:14px 0 6px">Name</p><div class="inp"><input name="n" placeholder="Sherwood Arrows" maxlength="32"></div>
        <p class="note" style="margin:12px 0 6px">Ticker</p><div class="inp"><input name="t" placeholder="ARROW" maxlength="8" style="text-transform:uppercase"></div>
        <p class="note" style="margin:12px 0 6px">Supply</p><div class="inp"><input name="s" placeholder="21000000" inputmode="numeric"></div>
        <div class="seg sm" style="display:flex;margin-top:12px" data-mode><button type="button" style="flex:1" aria-selected="true" data-v="fixed">Fixed, all to you</button><button type="button" style="flex:1" data-v="fair">Fair launch</button><button type="button" style="flex:1" data-v="hidden">Hidden supply</button></div>
        <button class="go" type="submit">Etch it</button></form>
      <div class="card" style="display:grid;place-items:center;text-align:center" data-prev></div></div>`,
    mount(el) {
      const f = el.querySelector('[data-etch]'), pv = el.querySelector('[data-prev]');
      let mode = 'fixed';
      const draw = () => { const n = f.n.value || 'Your token', t = (f.t.value || 'TICKER').toUpperCase(), s = f.s.value;
        pv.innerHTML = `<div><img src="${U.pixel(t, 120)}" alt="" style="width:120px;height:120px;border-radius:50%;box-shadow:0 0 0 5px var(--card),0 0 0 7px var(--hair-2)"><h3 style="margin-top:18px">${U.esc(n)}</h3><p class="mono mute">$${U.esc(t)} · ${mode === 'hidden' ? 'supply hidden' : (s ? U.int(+s) : '—') + ' supply'} · ${mode === 'fair' ? 'fair launch' : mode === 'hidden' ? 'auditable on request' : 'fixed'}</p></div>`; };
      f.addEventListener('input', draw);
      f.querySelector('[data-mode]').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; mode = b.dataset.v; b.parentElement.querySelectorAll('button').forEach((x) => x.setAttribute('aria-selected', x === b)); draw(); });
      f.addEventListener('submit', (e) => { e.preventDefault(); U.act('Etch a token', [['Name', U.esc(f.n.value || '—')], ['Ticker', U.esc((f.t.value || '—').toUpperCase())], ['Supply', mode === 'hidden' ? 'hidden' : U.int(+f.s.value || 0)], ['Launch', mode]]); });
      draw();
    },
  };
  V.shop = {
    title: 'Shop',
    html: () => head('Shop', `Spend ${T} on things made by the crowd.`) + `<div class="narrow">${U.soon('The shop')}</div><div class="tg wrap" style="grid-template-columns:repeat(auto-fill,minmax(200px,1fr))">${Array.from({ length: 8 }, (_, i) => { const p = [120, 80, 250, 60, 400, 95, 180, 75][i]; return `<div class="card" style="padding:14px"><img src="${U.pixel('shop' + i, 200)}" alt="" style="width:100%;aspect-ratio:1;border-radius:10px;image-rendering:pixelated"><h3 style="font-size:20px;margin-top:10px">Hood #${100 + i * 37}</h3><p class="mono" style="font-size:13px">${p} ${T}</p><button class="btn sm" data-act="Buy Hood #${100 + i * 37} for ${p} ${T}">Buy</button></div>`; }).join('')}</div>`,
    mount: actOn,
  };
  V.face = {
    title: 'FACE',
    html: () => head('FACE', `A face for your ${C.idPrefix} ID, drawn from it, worn everywhere you sign in.`) + `<div class="narrow center"><div class="card" style="margin-top:26px"><img data-face alt="" style="width:220px;height:220px;border-radius:24px;image-rendering:pixelated"><p class="mono mute" data-seed style="font-size:12.5px"></p><div class="acts" style="justify-content:center"><button class="btn" data-roll>Another</button><button class="go" style="width:auto;padding:0 24px;margin:0" data-mint>Wear it</button></div></div></div>`,
    mount(el) {
      let seed = W.state.id || 'guest';
      const draw = () => { el.querySelector('[data-face]').src = U.pixel(seed, 220); el.querySelector('[data-seed]').textContent = seed.slice(0, 24); };
      el.querySelector('[data-roll]').onclick = () => { seed = Math.random().toString(36).slice(2); draw(); };
      el.querySelector('[data-mint]').onclick = () => U.act('Wear this FACE', [['Seed', seed.slice(0, 16)], ['Cost', `10 ${T}`]]);
      draw();
    },
  };
  V.prove = {
    title: 'Prove',
    html: () => head('Prove', 'Lend this computer to the prover swarm and earn for every proof it helps make.') + `<div class="narrow">${U.soon('Proving')}<div class="card"><span class="k">This device</span><h3 style="margin-top:8px">Idle</h3><dl class="kv"><dt>Pays</dt><dd>${T} per proof part</dd><dt>Uses</dt><dd>one CPU core, only while this tab is open</dd></dl><button class="go" data-go>Start proving</button></div></div>`,
    mount(el) { el.querySelector('[data-go]').onclick = () => U.act('Start proving', [['Device', 'this one, one CPU core'], ['Pays', `${T} per proof part`]]); },
  };
  V.tasks = {
    title: 'Tasks',
    html: () => head('Tasks', `Small jobs, paid in ${T}, once tasks open.`) + `<div class="narrow"><p class="soon"><span class="dot"></span>No task is open yet, and nothing here pays yet. Open tasks, with what each pays, will be posted on <a href="${C.links.x}" target="_blank" rel="noopener">${C.links.xHandle}</a>.</p><div class="lst" style="margin-top:14px">${[['Translate the Pay page', 'any language you know well', 40], ['Find a bug', 'anything on this site that does not work as it says', 100], ['Write a guide', `how you use ${C.name} on ${C.chain.short}`, 60], ['Run a node for a week', 'and keep it up', 50]].map(([b, s, n]) => `<a class="li" href="#" data-act="Claim task: ${U.esc(b)}"><span class="ic">${svg(I.check)}</span><span><b>${b}</b><small>${s}</small></span><span class="n mute" style="font-size:12px">not open</span></a>`).join('')}</div></div>`,
    mount: actOn,
  };
  V.praxis = {
    title: 'Praxis',
    html: () => head('Praxis', `The setup ceremony for the private pool's proofs: one honest contribution is enough to keep everyone safe.`) + `<div class="narrow"><p class="soon"><span class="dot"></span>cowl runs no ceremony of its own: the live private pool uses tacit's circuit and its 176-contribution setup. Trying it here sends nothing.</p><div class="card" style="margin-top:14px"><span class="k">Ceremony</span><h3 style="margin-top:8px">Move your pointer in the box</h3><div data-pad style="height:160px;border-radius:12px;border:1px dashed var(--hair-2);margin-top:12px;display:grid;place-items:center;font:12px var(--mono);color:var(--mute);cursor:crosshair">0 / 256 bits</div><dl class="kv"><dt>Yours</dt><dd data-y>—</dd></dl><button class="go" data-go disabled>Contribute</button></div></div>`,
    mount(el) {
      let bits = 0, h = 0; const pad = el.querySelector('[data-pad]'), go = el.querySelector('[data-go]');
      pad.addEventListener('pointermove', (e) => { if (bits >= 256) return; h = (h * 31 + e.clientX * 7 + e.clientY + performance.now()) >>> 0; bits += 2; pad.textContent = `${Math.min(bits, 256)} / 256 bits`; if (bits >= 256) { go.disabled = false; pad.textContent = 'enough · ' + h.toString(16); } });
      go.onclick = () => { el.querySelector('[data-y]').textContent = '#' + h.toString(16).slice(0, 8); U.act('Contribute to the ceremony', [['Entropy', h.toString(16)]]); };
    },
  };
  V.govern = {
    title: 'Govern',
    html: () => U.live.on('governor') ? head('Govern', `${T} holders decide fees, farms and what comes next, on-chain.`) + '<div class="narrow" data-gvlive></div>' : head('Govern', `${T} holders decide fees, farms and what comes next.`) + `<div class="narrow"><div class="card" style="margin-top:22px"><p class="note" style="margin:0">${U.launched() ? `Voting opens here once a governor is set for $${T}.` : `Voting opens here after $${T} launches.`}</p></div></div>`,
    mount: (el) => (U.live.on('governor') ? U.live.govCard(el.querySelector('[data-gvlive]')) : actOn(el)),
  };
  V.crowd = {
    title: 'Crowd',
    html: () => head('Crowd', `Where to find ${C.name}, and how to help.`) + `<div class="g4 wrap" style="margin-top:26px">${community()}</div>
      <div class="wrap"><div class="card" style="margin-top:14px"><h3>Join</h3><p class="note">Follow ${C.links.xHandle} for news. Tasks and the prover swarm open with the private pool.</p><div class="acts"><a class="btn" href="${C.links.x}" target="_blank" rel="noopener">${C.links.xHandle} on X ↗</a>${C.links.github ? `<a class="btn" href="${C.links.github}" target="_blank" rel="noopener">GitHub ↗</a>` : ''}${C.links.discord ? `<a class="btn" href="${C.links.discord}" target="_blank" rel="noopener">Discord ↗</a>` : ''}<a class="btn" href="#/tasks">Tasks</a><a class="btn" href="#/prove">Prove</a></div></div></div>`,
    mount: (el) => communityFigures(el),
  };
  V.qday = {
    title: 'Q-Day',
    html: () => head('Q-Day', 'The day a quantum computer can forge a signature, and how the private pool is designed for it.') + `<div class="doc"><h2>Status</h2><p>The private pool live on cowl.pw is tacit's EVM pool. Its proofs are Groth16 over BN254, which a large quantum computer could break. The quantum-safe pool on this page is a design, not built.</p><h2>What is at risk</h2><p>Wallet signatures (ECDSA) and zero-knowledge proofs rest on problems a large quantum computer could solve. Value whose public key has been seen on-chain would be the first at risk.</p><h2>How the pool is designed</h2><ul><li>Notes in the pool would never show a public key: only commitments and proofs.</li><li>The pool would be able to move to a hash-based proof system without anyone moving their funds.</li><li>A post-quantum exit would let every note leave to a new key in one step, if Q-Day comes early.</li></ul><h2>What you can do today</h2><p>Avoid reusing an address that has already signed, and keep your passkey or wallet backup safe.</p></div>`,
  };

  /* ─────────────── docs ─────────────── */
  V.whitepaper = {
    title: 'Whitepaper',
    html: () => head(`${C.name} <em>design</em>`, `How private DeFi on ${C.chain.name} is meant to work: one note, two homes. Shield is live today; the rest is a design.`) + `<div class="doc"><h2>Status</h2><p>$${T} ${U.launched() ? 'launched' : 'launches'} on ${C.launch.venue}, on ${C.chain.name}; staking for it ${C.contracts.staking ? 'is live' : U.launched() ? 'opens soon' : 'opens after launch'}. Shield, private send and unshield are live on tacit's EVM pool; the rest of what this paper describes (the bridge, private swaps, notes across two chains) is not built yet.</p><h2>Abstract</h2><p>${C.name} is designed as a confidential pool on ${C.chain.name}, an Ethereum rollup. Assets enter the pool as notes whose amounts and owners are hidden by commitments; every move inside it is proven by a zero-knowledge proof made on the user's own device. The same note can be swapped, lent against, farmed, staked or paid without leaving the pool, and can be withdrawn to any address on ${C.chain.short} or Ethereum.</p><h2>The pool</h2><p>A single immutable contract keeps a Merkle tree of note commitments and a set of spent nullifiers. There is no owner and no upgrade key. A relayer may submit a user's proof and be paid from the note, so a user never needs public gas.</p><h2>Markets</h2><p>Swaps would route through the public pools on ${C.chain.name} (Uniswap v4) with the proof binding the minimum output, so what is traded is public but who traded is not. Stock tokens issued on ${C.chain.name} would be supported like any other token.</p><h2>The token</h2><p>${T} ${U.launched() ? 'launched' : 'launches'} on ${C.launch.venue}; its supply is read from the token itself. Stakers earn a share of every fee the pool takes.</p><h2>Credit</h2><p>${C.name}'s design and interface are forked from <a href="https://github.com/src-company/tacit" target="_blank" rel="noopener">tacit</a> (MIT).</p></div>`,
  };
  V.build = {
    title: 'Build',
    html: () => head('Build', `Everything you need to build on ${C.name}.`) + `<div class="doc"><h2>Network</h2><pre>Chain        ${C.chain.name}
Chain ID     ${C.chain.id} (${C.chain.hex})
RPC          ${C.chain.rpcs[0]}
Explorer     ${C.chain.explorer}
Currency     ETH</pre><h2>Contracts on ${C.chain.short}</h2><pre>${Object.entries(C.contracts).filter(([k]) => k !== 'pool').map(([k, v]) => k.padEnd(16) + (v || '—')).join('\n')}</pre><h2>Private pools (tacit's EVM pool)</h2><pre>${Object.entries(C.privatePools || {}).map(([s, p]) => (s + ' pool').padEnd(16) + p.pool + '\n' + (s + ' router').padEnd(16) + p.router).join('\n')}</pre><h2>Add the network to a wallet</h2><pre>await ethereum.request({
  method: 'wallet_addEthereumChain',
  params: [{ chainId: '${C.chain.hex}', chainName: '${C.chain.name}',
    nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
    rpcUrls: ['${C.chain.rpcs[0]}'], blockExplorerUrls: ['${C.chain.explorer}'] }]
});</pre><h2>Source</h2>${C.links.source ? `<p>All of ${C.name}'s code is public: this site, the contracts with their tests, and the launch script, at <a href="${C.links.source}" target="_blank" rel="noopener">${C.links.source.replace('https://', '')} ↗</a>. The site is a fork of <a href="https://github.com/src-company/tacit" target="_blank" rel="noopener">tacit</a> (MIT).</p><pre>git clone --recurse-submodules ${C.links.source}
cd ${C.links.source.split('/').pop()}/contracts
forge test</pre>` : `<p>The site is a fork of <a href="https://github.com/src-company/tacit" target="_blank" rel="noopener">tacit</a> (MIT).</p>`}<h2>Providers and nodes</h2><p>In the design, providers front fast bridge moves for a fee, and nodes index the pool and serve the inputs to proofs. Neither exists yet. The live private pool is tacit's EVM pool, and ETH spends there can go through tacit's relay.</p></div>`,
  };
  V.security = {
    title: 'Security',
    html: () => head('Security', 'What is trusted, what is not, and how to tell us about a problem.') + `<div class="doc"><h2>Status</h2><p>${U.launched() ? `$${T} is live: <a href="${C.chain.explorer}/token/${C.contracts.COWL}" target="_blank" rel="noopener" class="mono">${C.contracts.COWL}</a>. Any other address is not $${T}.` : `$${T} has not launched yet. It launches on ${C.launch.venue}, and its address will be posted only here and on ${C.links.xHandle}.`} The private pool on cowl.pw is tacit's EVM pool, for ETH and $${T}; its contracts have not been audited by a security firm.</p><h2>Trust</h2><ul><li>Staking (${C.contracts.staking ? 'live' : 'opens after launch'}): its owner can add rewards and return tokens sent by mistake, and can never touch staked ${T}.</li><li>Locks: only a lock's owner can withdraw it, and only after its date.</li><li>The private pool is designed with no custodian, no multisig and no upgrade key, and proofs made on your device.</li><li>This site never asks for a seed phrase or a private key. Anyone who does is not us.</li></ul>${C.testRun ? `<h2>Not $${T}</h2><p>Before launch, a test token also named cowl (COWL) was deployed at <a class="mono" href="${C.chain.explorer}/token/${C.testRun.COWL}" target="_blank" rel="noopener">${C.testRun.COWL}</a>, with a test staking contract and a test governor, from <a class="mono" href="${C.chain.explorer}/address/${C.testRun.deployer}" target="_blank" rel="noopener">${C.testRun.deployer.slice(0, 10)}…</a>. It was only for testing: it is not $${T}, it is not sold, and this site does not use it.</p>` : ''}<h2>Report an issue</h2><p>Message ${C.links.xHandle} on X, and please do not post it in public until it is fixed. There is no bug bounty yet.</p></div>`,
  };
  V.stats = {
    title: 'Stats',
    html: () => head('Stats', `${C.chain.name} and $${T}, read live from the chain and Blockscout.`) + `<div class="tg wrap">
      <div class="card"><span class="k">${C.chain.short} block</span><span class="big-n num" data-b>…</span><p data-bt>reading…</p></div>
      <div class="card"><span class="k">Gas price</span><span class="big-n num" data-g>…</span><p>gwei on ${C.chain.short}</p></div>
      <div class="card"><span class="k">ETH</span><span class="big-n num" data-px="ETH">${U.pxText('ETH')}</span><p>from CoinGecko</p></div>
      <div class="card"><span class="k">$${T} holders</span><span class="big-n num" data-h>${U.launched() ? '…' : '—'}</span><p data-tr>${U.launched() ? 'reading…' : 'after launch on ' + C.launch.venue}</p></div>
      <div class="card"><span class="k">$${T} supply</span><span class="big-n num" data-sup>${U.launched() ? '…' : '—'}</span><p>${U.launched() ? 'total, read from the token' : 'set at launch'}</p></div>
      <div class="card"><span class="k">$${T} staked</span><span class="big-n num" data-st>${U.live.on('staking') ? '…' : '—'}</span><p data-apr>${U.live.on('staking') ? 'reading…' : 'staking opens ' + (U.launched() ? 'soon' : 'after launch')}</p></div></div>
      <p class="pg-note">Private pool figures are not on this page yet.</p>`,
    mount(el) {
      const set = (s, v) => { const n = el.querySelector(s); if (n) n.textContent = v; };
      const read = async () => {
        if (!el.isConnected) return;
        try { const [b, g] = await Promise.all([W.rpc('eth_blockNumber'), W.rpc('eth_gasPrice')]); set('[data-b]', U.int(parseInt(b, 16))); set('[data-g]', (parseInt(g, 16) / 1e9).toFixed(4)); set('[data-bt]', 'live · ' + new Date().toISOString().slice(11, 19) + ' UTC'); }
        catch { set('[data-bt]', 'chain not reachable from here'); }
        setTimeout(read, 10000);
      };
      read();
      if (!U.launched()) return;
      U.live.figures().then((f) => {
        if (f.counters) { set('[data-h]', U.int(f.counters.holders)); set('[data-tr]', `${U.int(f.counters.transfers)} transfers`); } else { set('[data-h]', '—'); set('[data-tr]', 'Blockscout not reachable'); }
        set('[data-sup]', f.supply != null ? U.live.short(f.supply) : '—');
        if (f.stake) { set('[data-st]', U.live.fmt(f.stake.total, 0)); set('[data-apr]', U.live.aprText(f.stake)); }
      }).catch(() => set('[data-tr]', 'could not read'));
    },
  };
  // a payment request link: #/pay/to/<id>/<amount>
  V.payto = {
    title: 'Pay',
    html: (p) => head('Pay', `${U.esc(p[0] || '')} asks for ${U.esc(p[1] || '?')} cETH.`) + '<div id="pt"></div>',
    mount(el, p) { const m = U.moveCard(el.querySelector('#pt'), { start: 'send' }); m.state.toAddr = p[0] || ''; m.state.amount = p[1] || ''; m.render(); },
  };
})();
