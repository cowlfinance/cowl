/* cowl — the shell: routing, the header's wallet chip and menus, the way in, and the glyph layer. */
(function () {
  const C = window.CONFIG, U = window.Cowl, W = window.Wallet;
  const main = document.getElementById('main');
  U.addMarks();

  /* ── routing: #/defi/farm → view "defi", params ["farm"] ── */
  const ALIAS = { '': 'home', payments: 'pay', chains: 'bridge', vault: 'borrow', tac: 'chain', starfish: 'quiver', pq: 'qday' };
  let glyphStop = null, lastView = '';
  function parse() {
    const h = location.hash.replace(/^#\/?/, '');
    if (h === 'portfolio') return { name: 'portfolio', params: [] };
    const [first = '', ...rest] = h.split('/').filter(Boolean);
    let name = ALIAS[first] ?? first;
    if (name === 'pay' && rest[0] === 'to') return { name: 'payto', params: rest.slice(1) };
    if (!U.views[name]) name = 'home';
    return { name, params: rest };
  }
  function render() {
    const { name, params } = parse(), v = U.views[name];
    const t = typeof v.title === 'function' ? v.title(params) : v.title;
    document.title = t || C.name;
    main.innerHTML = v.html(params);
    v.mount?.(main, params);
    // the header says where you are
    const base = '#/' + (name === 'home' ? '' : name);
    document.querySelectorAll('.sn > a, .bn a, .sm-p a').forEach((a) => {
      const href = a.getAttribute('href');
      a.toggleAttribute('aria-current', false);
      if (href === base || (name !== 'home' && href === '#/' + name)) a.setAttribute('aria-current', 'page');
    });
    document.querySelector('.brand i').textContent = { borrow: 'borrow', rewards: 'rewards', cowl: 'assets', assets: 'assets' }[name] || C.version;
    document.querySelector('.sm')?.removeAttribute('open');
    if (name !== lastView) { scrollTo(0, 0); main.focus({ preventScroll: true }); }
    lastView = name;
    glyphs();
  }
  window.addEventListener('hashchange', () => { U.closeSheet(); render(); });

  /* the glyph layer is drawn once the page is idle, and drawn again for each page (it reads where the page has things) */
  function glyphs() {
    try { glyphStop?.(); } catch {}
    glyphStop = null;
    const go = () => { try { glyphStop = window.CowlGlyphs?.start(); } catch (e) { console.warn('glyphs', e); } };
    (window.requestIdleCallback || setTimeout)(go, { timeout: 600 });
  }
  U.on('sheet', () => glyphs());

  /* ── the way in ── */
  const WALLET_I = '<path d="M3 7h15a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h11"/><path d="M16 14h.01"/>';
  U.signIn = (then) => {
    U.sheet({ title: 'Sign in', id: 'sheet-wallet', help: `Your ${C.idPrefix} ID comes from your wallet or a passkey. ${C.name} never sees a key and never asks for a seed phrase.`,
      body: `<div id="ws-in">
        <button class="opt pri" type="button" data-w>${U.icon(WALLET_I)}Connect a wallet<span class="end">›</span></button>
        <button class="opt" type="button" data-pk>${U.mk('i-key')}Create with a passkey</button>
        <button class="opt" type="button" data-chain>${U.mk('c-rh')}Add ${C.chain.name} to my wallet</button>
      </div>
      <p class="fine">Already have a passkey? <button type="button" data-pk-in>Sign in</button></p>`,
      onMount: (s) => s.addEventListener('click', async (e) => {
        if (e.target.closest('[data-w]')) return chooseWallet(then);
        if (e.target.closest('[data-chain]')) return addChain();
        const pk = e.target.closest('[data-pk], [data-pk-in]');
        if (pk) {
          try { await W.passkey(pk.hasAttribute('data-pk')); U.closeSheet(); U.toast(`Signed in · ${W.state.id.slice(0, 14)}…`); then?.(); }
          catch (x) { U.toast(U.esc(x.message || 'Passkey cancelled')); }
        }
      }) });
  };
  function chooseWallet(then) {
    const list = W.wallets();
    U.sheet({ title: 'Choose a wallet', body: list.length
      ? `<div id="ws-in">${list.map((w) => `<button class="opt" type="button" data-id="${U.esc(w.id)}">${w.icon ? `<img src="${U.esc(w.icon)}" alt="">` : U.icon(WALLET_I)}${U.esc(w.name)}<span class="end">›</span></button>`).join('')}</div>
         <p class="fine">It will ask to switch to ${C.chain.name} (chain ${C.chain.id}).</p>`
      : `<p>No browser wallet was found. Install one, then reload this page:</p>
         <div id="ws-in"><a class="opt" href="https://metamask.io/download/" target="_blank" rel="noopener"><img src="img/brands/metamask.png" alt="">MetaMask<span class="end">↗</span></a><a class="opt" href="https://rabby.io/" target="_blank" rel="noopener"><img src="img/brands/rabby.png" alt="">Rabby<span class="end">↗</span></a></div>
         <p class="fine">Or <button type="button" data-back>use a passkey</button></p>`,
      onMount: (s) => s.addEventListener('click', async (e) => {
        if (e.target.closest('[data-back]')) return U.signIn(then);
        const b = e.target.closest('[data-id]'); if (!b) return;
        b.disabled = true; b.querySelector('.end').textContent = '…';
        try { await W.connect(b.dataset.id); U.closeSheet(); U.toast(W.onRobinhood() ? `Connected on ${C.chain.name}` : `Connected. Your wallet is on another chain; switch to ${C.chain.short} from the menu.`); then?.(); }
        catch (x) { b.disabled = false; b.querySelector('.end').textContent = '›'; U.toast(U.esc(x?.message || 'The wallet said no')); }
      }) });
  }
  async function addChain() {
    const w = W.wallets()[0];
    if (!w) return U.toast('No browser wallet found');
    try { await w.provider.request({ method: 'wallet_addEthereumChain', params: [{ chainId: C.chain.hex, chainName: C.chain.name, nativeCurrency: C.chain.currency, rpcUrls: C.chain.rpcs, blockExplorerUrls: [C.chain.explorer] }] }); U.toast(`${C.chain.name} added`); }
    catch (x) { U.toast(U.esc(x?.message || 'Not added')); }
  }

  /* ── the header's chip and account menu ── */
  const chip = document.getElementById('wallet'), pop = document.getElementById('acct-pop');
  function drawChip() {
    const s = W.state;
    if (!s.kind) { chip.innerHTML = '<span class="dot"></span><span>Sign in</span>'; pop.hidden = true; return; }
    const label = s.kind === 'wallet' ? W.short(s.address) : s.id.slice(0, 9) + '…';
    chip.innerHTML = `<img class="av" alt="" src="${U.pixel(s.id, 44)}"><span class="dot ${s.kind === 'passkey' || W.onRobinhood() ? 'on' : ''}"></span><span>${label}</span>`;
    document.getElementById('acct-id').textContent = s.id;
  }
  W.on(drawChip); drawChip();
  chip.addEventListener('click', (e) => { e.stopPropagation(); if (!W.state.kind) return U.signIn(); pop.hidden = !pop.hidden; });
  document.addEventListener('click', (e) => {
    if (!pop.hidden && !e.target.closest('#acct')) pop.hidden = true;
    const d = document.querySelector('.sm[open]'); if (d && !e.target.closest('.sm')) d.removeAttribute('open');
  });
  pop.addEventListener('click', (e) => {
    const b = e.target.closest('[data-acct]'); if (!b) return;
    pop.hidden = true;
    const s = W.state, bal = W.balances, k = b.dataset.acct;
    if (k === 'out') { W.signOut(); U.toast('Signed out'); return; }
    if (k === 'wallet') U.sheet({ title: 'Wallet and key', body: `<dl class="kv"><dt>Signed in with</dt><dd>${s.kind === 'wallet' ? 'a browser wallet' : 'a passkey on this device'}</dd>${s.kind === 'wallet' ? `<dt>Network</dt><dd>${W.onRobinhood() ? C.chain.name : 'chain ' + s.chainId}</dd><dt>ETH</dt><dd>${bal.ETH == null ? '…' : U.amt(bal.ETH)}</dd><dt>WETH</dt><dd>${bal.WETH == null ? '…' : U.amt(bal.WETH)}</dd><dt>USDG</dt><dd>${bal.USDG == null ? '…' : U.amt(bal.USDG)}</dd>` : ''}</dl>
      ${s.kind === 'wallet' && !W.onRobinhood() ? `<button class="go" data-sw>Switch to ${C.chain.name}</button>` : ''}<p>The key stays in your ${s.kind === 'wallet' ? 'wallet' : "device's passkey store"}. Back it up there; ${C.name} cannot recover it.</p>`,
      onMount: (sh) => sh.querySelector('[data-sw]')?.addEventListener('click', () => W.switchChain().then(() => U.closeSheet(), (x) => U.toast(U.esc(x.message)))) });
    if (k === 'addresses') U.sheet({ title: 'Addresses', body: `<dl class="kv"><dt>${C.name} ID</dt><dd style="font-size:11.5px;word-break:break-all;max-width:240px">${s.id}</dd>${s.address ? `<dt>${C.chain.short}</dt><dd>${W.short(s.address)}</dd><dt>Ethereum</dt><dd>${W.short(s.address)}</dd>` : ''}</dl><button class="go" data-cp>Copy my ${C.idPrefix} ID</button>`,
      onMount: (sh) => sh.querySelector('[data-cp]').addEventListener('click', () => U.copy(s.id, 'ID copied')) });
    if (k === 'receive') U.sheet({ title: 'Private receive', body: `<p>Give someone a one-time address and what they send lands privately in your pool balance. Each address is used once.</p><div class="tile"><b class="mono" style="font-size:12px;word-break:break-all">st:rh:${s.id.slice(5, 29)}</b></div><p>Nothing received yet.</p>` });
    if (k === 'proofs') U.sheet({ title: 'Proofs', body: `<p>Proofs are made on this device. A relay can make them faster, and never sees your key.</p><dl class="kv"><dt>Prove with</dt><dd>this device</dd><dt>Last proof</dt><dd>—</dd></dl><a class="go" href="#/prove" style="display:grid;place-items:center;text-decoration:none">Help the swarm →</a>` });
  });

  /* help bubble */
  document.getElementById('help').addEventListener('click', () => U.sheet({ title: 'Help', body: `<p>${C.name} is building private DeFi on ${C.chain.name}. Sign in with a wallet or a passkey to get your ${C.idPrefix} ID. Swap, pay, bridge, borrow and earn come with the private pool, which is not live yet.</p>
    <dl class="kv"><dt>Network</dt><dd>${C.chain.name} · ${C.chain.id}</dd><dt>$${C.ticker}</dt><dd>${C.contracts.COWL ? `<a href="${C.chain.explorer}/token/${C.contracts.COWL}" target="_blank" rel="noopener" class="mono">${C.contracts.COWL.slice(0, 8)}…${C.contracts.COWL.slice(-6)}</a>` : `launches on ${C.launch.venue}`}</dd><dt>Staking</dt><dd>${C.contracts.staking ? 'live' : 'opens after launch'}</dd><dt>Not live yet</dt><dd>the private pool</dd></dl>
    <p>We never ask for a seed phrase or a private key.</p><a class="go" href="${C.links.discord || C.links.x}" target="_blank" rel="noopener" style="display:grid;place-items:center;text-decoration:none">${C.links.discord ? 'Ask on Discord ↗' : `Ask ${C.links.xHandle} on X ↗`}</a>` }));

  /* the footer's status */
  document.getElementById('net').textContent = `${C.domain} · ${C.chain.short}`;
  // the footer's source link: cowl's own repo once it has one; until then, the project it forks
  const fs = document.getElementById('ft-src');
  if (fs && C.links.source) { fs.href = C.links.source; fs.textContent = 'Source'; fs.title = 'Forked from tacit (MIT)'; }
  else if (fs) { fs.href = 'https://github.com/src-company/tacit'; fs.textContent = 'Fork of tacit'; }
  // the footer's GitHub icon
  const fg = document.getElementById('ft-gh');
  for (const g of [fg, document.getElementById('hd-gh')]) { if (g && C.links.github) g.href = C.links.github; else if (g) g.remove(); }
  // the footer's token link: the contract once launched, the launchpad before
  const ft = document.getElementById('ft-token');
  if (ft && C.contracts.COWL) { ft.href = `${C.chain.explorer}/token/${C.contracts.COWL}`; ft.textContent = 'Contract'; }
  else if (ft) { ft.href = C.launch.url; ft.textContent = `$${C.ticker} on ${C.launch.venue}`; }

  render();
})();
