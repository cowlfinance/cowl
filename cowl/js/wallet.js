/* cowl — the way in. A browser wallet (found by EIP-6963, or the one window.ethereum offers) put on
   Robinhood Chain, or a passkey kept on this device. No key and no seed phrase is ever typed into
   this page: a wallet signs in its own window, a passkey in the system's. */
(function () {
  const C = window.CONFIG, CH = C.chain;
  const KEY = 'cowl.session';
  const listeners = new Set();
  const found = new Map();           // rdns → { info, provider }
  let state = load() || { kind: null };

  function load() { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {} }
  function emit() { listeners.forEach((f) => { try { f(state); } catch (e) { console.error(e); } }); }

  // EIP-6963: every wallet in the browser announces itself
  window.addEventListener('eip6963:announceProvider', (e) => {
    const d = e.detail; if (!d?.info?.rdns) return;
    found.set(d.info.rdns, d);
    emit();
  });
  window.dispatchEvent(new Event('eip6963:requestProvider'));

  function wallets() {
    const list = [...found.values()].map((d) => ({ id: d.info.rdns, name: d.info.name, icon: d.info.icon, provider: d.provider }));
    if (!list.length && window.ethereum) list.push({ id: 'injected', name: window.ethereum.isMetaMask ? 'MetaMask' : 'Browser wallet', icon: '', provider: window.ethereum });
    return list;
  }
  function providerOf(id) { return wallets().find((w) => w.id === id)?.provider || null; }

  // a short, stable ID for an address or a passkey: cowl1 + 38 characters of its hash in bech32's alphabet
  const ALPHA = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';
  async function idOf(seed) {
    let bytes;
    try { bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('cowl:' + seed))); }
    catch { bytes = new Uint8Array(32); for (let i = 0; i < seed.length; i++) bytes[i % 32] = (bytes[i % 32] * 31 + seed.charCodeAt(i)) & 255; }
    let bits = 0, val = 0, out = '';
    for (const b of bytes) { val = (val << 8) | b; bits += 8; while (bits >= 5) { out += ALPHA[(val >> (bits - 5)) & 31]; bits -= 5; } }
    return C.idPrefix + out.slice(0, 38);
  }

  async function toRobinhood(p) {
    try { await p.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: CH.hex }] }); }
    catch (e) {
      if (e && (e.code === 4902 || /unrecognized|not added|unknown chain/i.test(e.message || ''))) {
        await p.request({ method: 'wallet_addEthereumChain', params: [{ chainId: CH.hex, chainName: CH.name, nativeCurrency: CH.currency, rpcUrls: CH.rpcs, blockExplorerUrls: [CH.explorer] }] });
      } else throw e;
    }
  }

  let bound = null;
  function bind(p) {
    if (bound === p || !p?.on) return;
    bound = p;
    p.on('accountsChanged', (a) => { if (state.kind !== 'wallet') return; if (!a?.length) return signOut(); state.address = a[0]; idOf(a[0].toLowerCase()).then((id) => { state.id = id; save(); emit(); refresh(); }); });
    p.on('chainChanged', (c) => { if (state.kind !== 'wallet') return; state.chainId = parseInt(c, 16); save(); emit(); refresh(); });
  }

  async function connect(walletId) {
    const p = providerOf(walletId);
    if (!p) throw new Error('No browser wallet found. Install one (MetaMask, Rabby, Coinbase Wallet…) and reload.');
    const accts = await p.request({ method: 'eth_requestAccounts' });
    if (!accts?.length) throw new Error('The wallet gave no account.');
    try { await toRobinhood(p); } catch (e) { /* the wallet declined to switch: stay signed in, show the chain it is on */ }
    const chainId = parseInt(await p.request({ method: 'eth_chainId' }), 16);
    state = { kind: 'wallet', wallet: walletId, address: accts[0], chainId, id: await idOf(accts[0].toLowerCase()), since: Date.now() };
    bind(p); save(); emit(); refresh();
    return state;
  }

  async function passkey(create) {
    if (!window.PublicKeyCredential || !navigator.credentials) throw new Error('This browser has no passkeys. Use a wallet instead.');
    if (!window.isSecureContext) throw new Error('Passkeys need https (or localhost). Open the site from its address, not a file.');
    const challenge = crypto.getRandomValues(new Uint8Array(32));
    let cred;
    if (create) {
      cred = await navigator.credentials.create({ publicKey: {
        challenge, rp: { name: C.name }, user: { id: crypto.getRandomValues(new Uint8Array(16)), name: C.name + ' ' + new Date().toISOString().slice(0, 10), displayName: C.name },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
        authenticatorSelection: { residentKey: 'required', userVerification: 'preferred' }, timeout: 60000 } });
    } else {
      cred = await navigator.credentials.get({ publicKey: { challenge, userVerification: 'preferred', timeout: 60000 } });
    }
    if (!cred) throw new Error('No passkey was chosen.');
    const raw = btoa(String.fromCharCode(...new Uint8Array(cred.rawId)));
    state = { kind: 'passkey', cred: raw, id: await idOf(raw), since: Date.now() };
    save(); emit();
    return state;
  }

  function signOut() { state = { kind: null }; save(); emit(); }

  // a JSON-RPC call to Robinhood Chain, trying each public endpoint in turn
  async function rpc(method, params = []) {
    let last;
    for (const url of CH.rpcs) {
      try {
        const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 6000);
        const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), signal: ctl.signal });
        clearTimeout(t);
        const j = await r.json();
        if (j.error) throw new Error(j.error.message);
        return j.result;
      } catch (e) { last = e; }
    }
    throw last || new Error('Robinhood Chain did not answer');
  }

  // the signed-in wallet's ETH and WETH/USDG on Robinhood Chain
  const bal = { ETH: null, WETH: null, USDG: null, COWL: null, at: 0 };
  async function erc20(token, owner) {
    const data = '0x70a08231' + owner.toLowerCase().replace(/^0x/, '').padStart(64, '0');
    return BigInt(await rpc('eth_call', [{ to: token, data }, 'latest']));
  }
  async function refresh() {
    if (state.kind !== 'wallet' || !state.address) { bal.ETH = bal.WETH = bal.USDG = bal.COWL = null; emit(); return; }
    try {
      const [eth, weth, usdg, cowl] = await Promise.all([
        rpc('eth_getBalance', [state.address, 'latest']).then((h) => BigInt(h)),
        erc20(C.contracts.WETH, state.address).catch(() => 0n),
        erc20(C.contracts.USDG, state.address).catch(() => 0n),
        C.contracts.COWL ? erc20(C.contracts.COWL, state.address).catch(() => 0n) : Promise.resolve(null),
      ]);
      bal.ETH = Number(eth) / 1e18; bal.WETH = Number(weth) / 1e18; bal.USDG = Number(usdg) / 1e6;
      bal.COWL = cowl == null ? null : Number(cowl) / 1e18; bal.at = Date.now();
    } catch (e) { console.warn('balance', e); }
    emit();
  }

  // send one transaction from the signed-in wallet on Robinhood Chain and wait for it
  async function send(tx) {
    if (state.kind !== 'wallet' || !state.address) throw new Error('Sign in with a wallet to send transactions');
    const p = providerOf(state.wallet);
    if (!p) throw new Error('Your wallet is not available in this browser');
    await toRobinhood(p);
    const hash = await p.request({ method: 'eth_sendTransaction', params: [{ from: state.address, ...tx }] });
    for (let i = 0; i < 160; i++) {
      const r = await rpc('eth_getTransactionReceipt', [hash]).catch(() => null);
      if (r) {
        if (r.status !== '0x1') throw new Error('The transaction failed on-chain');
        return r;
      }
      await new Promise((res) => setTimeout(res, 1500));
    }
    throw new Error('Still waiting for ' + hash.slice(0, 10) + '…, check Blockscout');
  }

  // ask the wallet to show a token
  async function watch(address, symbol, decimals = 18) {
    const p = providerOf(state.wallet) || window.ethereum;
    if (!p) throw new Error('No wallet in this browser');
    return p.request({ method: 'wallet_watchAsset', params: { type: 'ERC20', options: { address, symbol, decimals, image: location.origin + '/img/cowl.png' } } });
  }

  window.Wallet = {
    get state() { return state; },
    get balances() { return bal; },
    wallets, connect, passkey, signOut, rpc, refresh, send, watch,
    provider() { return state.kind === 'wallet' ? providerOf(state.wallet) : null; },
    on(f) { listeners.add(f); return () => listeners.delete(f); },
    short(a) { return a ? a.slice(0, 6) + '…' + a.slice(-4) : ''; },
    onRobinhood() { return state.kind === 'wallet' && state.chainId === CH.id; },
    async switchChain() { const p = providerOf(state.wallet); if (p) { await toRobinhood(p); } },
  };
  if (state.kind === 'wallet') { const p = providerOf(state.wallet); if (p) bind(p); setTimeout(refresh, 400); }
})();
