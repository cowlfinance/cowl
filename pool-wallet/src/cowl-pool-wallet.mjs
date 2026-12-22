// Private wallet for a Tacit EVM pool on Robinhood Chain (4663): native ETH or one ERC-20 (e.g. $COWL), shield / private
// send / unshield, proved on this device. Adapted from tacit's build/entry-evm-pool-wallet.mjs (MIT, github.com/src-company/tacit
// @ f8af997): the pool, router, asset and read path are configuration instead of the hard-coded ETH pool, a token deposit
// approves the pool's router and pays through router.depositWithPermit (tacit's routerDeposit, kind 'allowance'), and an
// injected `prove` may stand in for the worker (tests, Node). One ES module with no imports; the prove worker (snarkjs 0.7.6,
// GPL-3.0) is inlined as a string and started from a Blob.
//
//   const w = await makeEvmPoolWallet({ provider, identityKey, ...POOLS.eth, read, relay, artifacts });
//   await w.sync()               → { balance, notes, leaves, block, behind, stored }
//   w.balance()                  → base units (wei / COWL wei) from the last sync
//   w.address                    → the Secret Sats address (bp1…) others pay privately (same in every pool for one key)
//   await w.deposit(amount, o?)  → shield from the connected wallet; a token pool first sends approve(router, amount)
//                                  when the allowance is short                                  → tx hash
//   await w.send(bp1, amount, o?)    → private transfer inside the pool                          → tx hash
//   await w.withdraw(0x…, amount, o?) → unshield to any address ('max' allowed)                  → tx hash
//   o = { via: 'self' | 'relay', maxFee, onStep(msg) }   (via defaults to the relay when one is given, else self)
//
// Options: provider (EIP-1193, signs), identityKey (32 bytes / 0x hex: keep it secret, back it up: it is the only key to
// the notes), pool, router, asset (0x0 = ETH), deployBlock (first block to read; required for a token pool), logChunk (block
// span of one eth_getLogs; tacit's default 5000), read(method, params) → result (every chain read goes through it when
// given: eth_getLogs, eth_call, eth_blockNumber, eth_getBalance, eth_getTransactionReceipt, eth_getTransactionByHash,
// eth_getBlockByNumber; a failed eth_call must throw an error carrying the node's `{ rpc: { data } }` revert data, as
// jsonRpc does, so a raced spend is proved again instead of failing), rpc (URL(s) for tacit's jsonRpc, when no read),
// artifacts ({ wasm, zkey, vk } bytes or an async loader such as () => loadArtifacts(base); checked against PIN), relay
// (keeper base …/evm-pool/keeper or null), relayer / maxRelayFee (pin the relay's fee address and cap), store ({ get, set }),
// confirmations (blocks a read must be behind the head before it is kept; raise it to cover an indexer's lag), partial
// (ETH pool only: start at tacit's on-chain catch-up point), prove (input → { proof, publicSignals }, replaces the worker).

import { poseidon2 } from 'poseidon-lite/poseidon2';
import { poseidon3 } from 'poseidon-lite/poseidon3';
import { poseidon4 } from 'poseidon-lite/poseidon4';
import { poseidon5 } from 'poseidon-lite/poseidon5';
import { poseidon7 } from 'poseidon-lite/poseidon7';
import { makeEvmPoolZk } from 'tacit-dapp/evm-pool-zk.js';
import { evmPoolKeys, makeEvmPoolWallet as makeCore, jsonRpc, routerDeposit, approveCall } from 'tacit-dapp/evm-pool-wallet.js';
import { vkHash } from 'tacit-dapp/evm-pool-zk-prover.js';
import WORKER_SRC from 'evm-pool-worker-source';

export { jsonRpc };
export const CHAIN_ID = 4663;
export const ZERO = '0x0000000000000000000000000000000000000000';
export const COWL = '0x0d46f8c041090ed2ce378dca3b97cb2f96a11980';
// The ETH pool is tacit's live deployment (contracts/deployments/evm-pool.json, chain 4663). The COWL pool and router are the
// CreateX addresses tacit's evm-pool-tokens.js openTx deploys for COWL on 4663: they exist only once someone opens them, and
// deployBlock is that opening block.
export const POOLS = Object.freeze({
  eth: Object.freeze({ pool: '0x000000c2A20657CE25f2Ba99737933D031AFBEE9', router: '0x0000006C96Afa6f1cD4DF8FE19bc0d8B6A6Cd7B5', asset: ZERO, deployBlock: 73991661, symbol: 'ETH', decimals: 18 }),
  cowl: Object.freeze({ pool: '0xfB85a94f11f2220c70d680230437168589eeDDC4', router: '0x966590BD7A023456F557E27fc42c7EdeC9595abD', asset: COWL, deployBlock: null, symbol: 'COWL', decimals: 18 }),
});
export const PIN = Object.freeze({
  wasm_sha256: '02dd5e84970e5bc629a7a3cd4d7eae5fc9ca05579fa22c9b39b5ea70c8d8a6c1',
  zkey_sha256: '40758061a0786fb0bdc5e5dec4c354bbf85fc106f7412716e25e781af4e79c4b',
  vk_hash: '43d11e6e1607e1ea7f3980c9bca91beed95e2e80d173d0873189e99d402e5757',
});
export const ARTIFACTS = Object.freeze({ wasm: 'transact.wasm', zkey: 'transact_final.zkey', vk: 'transact_vk.json' });

const P = { 2: poseidon2, 3: poseidon3, 4: poseidon4, 5: poseidon5, 7: poseidon7 };
const zk = makeEvmPoolZk({ poseidon: (xs) => P[xs.length](xs) });

const hexOf = (b) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('');
const bytesOf = (x) => (x instanceof Uint8Array ? x : x instanceof ArrayBuffer ? new Uint8Array(x) : null);
const sha256 = async (b) => hexOf(await crypto.subtle.digest('SHA-256', b));
const isAddr = (a) => /^0x[0-9a-fA-F]{40}$/.test(String(a));
const word = (a) => String(a).replace(/^0x/, '').toLowerCase().padStart(64, '0');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// The three proving files from `base` (a URL ending in a directory, e.g. '/evm-pool/'), as bytes; checked against PIN when used.
export async function loadArtifacts(base, fetchImpl = globalThis.fetch.bind(globalThis)) {
  const b = String(base).replace(/\/?$/, '/');
  const get = async (f) => { const r = await fetchImpl(b + f); if (!r.ok) throw new Error(`${f}: HTTP ${r.status}`); return new Uint8Array(await r.arrayBuffer()); };
  const [wasm, zkey, vk] = await Promise.all([get(ARTIFACTS.wasm), get(ARTIFACTS.zkey), get(ARTIFACTS.vk)]);
  return { wasm, zkey, vk };
}

export async function checkedArtifacts({ wasm, zkey, vk }) {
  const w = bytesOf(wasm), z = bytesOf(zkey);
  if (!w || !z) throw new Error('artifacts.wasm and artifacts.zkey must be bytes');
  if ((await sha256(w)) !== PIN.wasm_sha256) throw new Error('transact.wasm does not match the ceremony pin');
  if ((await sha256(z)) !== PIN.zkey_sha256) throw new Error('transact_final.zkey does not match the ceremony pin');
  const v = typeof vk === 'string' ? JSON.parse(vk) : bytesOf(vk) ? JSON.parse(new TextDecoder().decode(bytesOf(vk))) : vk;
  if (vkHash(v) !== PIN.vk_hash) throw new Error('the verification key does not match the ceremony pin');
  return { wasm: w, zkey: z, vk: v };
}

function startProver(art) {
  const url = URL.createObjectURL(new Blob([WORKER_SRC], { type: 'text/javascript' }));
  const worker = new Worker(url);
  URL.revokeObjectURL(url);
  let id = 0;
  const waiting = new Map();
  worker.onmessage = ({ data }) => { const w = waiting.get(data.id); if (!w) return; waiting.delete(data.id); data.ok ? w.resolve(data) : w.reject(new Error(data.error)); };
  worker.onerror = (e) => { for (const w of waiting.values()) w.reject(new Error(e.message || 'prove worker failed')); waiting.clear(); };
  const call = (msg) => new Promise((resolve, reject) => { const i = ++id; waiting.set(i, { resolve, reject }); worker.postMessage({ ...msg, id: i }); });
  const ready = call({ op: 'init', wasm: art.wasm, zkey: art.zkey, vk: art.vk });
  return {
    prove: async (input) => { await ready; const r = await call({ op: 'prove', input }); return { proof: r.proof, publicSignals: r.publicSignals }; },
    terminate: () => worker.terminate(),
  };
}

export async function makeEvmPoolWallet({
  provider = null, chainId = CHAIN_ID, identityKey, pool, router, asset = ZERO, deployBlock = null, logChunk = null,
  read = null, rpc = null, artifacts = null, relay = null, relayer = null, maxRelayFee = null, store = null,
  confirmations = 3, partial = false, prove = null,
} = {}) {
  if (!isAddr(pool) || !isAddr(router) || !isAddr(asset)) throw new Error('pool, router and asset must be 0x addresses (asset 0x0 for ETH)');
  const isToken = BigInt(asset) !== 0n;
  if (isToken && deployBlock == null) throw new Error('a token pool needs deployBlock, the block its pool was opened in');
  if (provider && !provider.request) throw new Error('provider must be an EIP-1193 provider');
  if (read && typeof read !== 'function') throw new Error('read must be a function (method, params) → result');
  if (!provider && !rpc && !read) throw new Error('give a provider, read or rpc');
  const id = Number(chainId);
  const reader = read ? (method, params = []) => read(method, params) : rpc ? jsonRpc(rpc) : (method, params = []) => provider.request({ method, params });
  if (Number(BigInt(await reader('eth_chainId'))) !== id) throw new Error(`the RPC is not on chain ${id}`);
  // The pool and router named are the pair for this asset.
  const addrAt = async (to, sel) => '0x' + String(await reader('eth_call', [{ to, data: sel }, 'latest'])).slice(-40).toLowerCase();
  const [poolAsset, routerPool] = await Promise.all([addrAt(pool, '0x4800d97f'), addrAt(router, '0x7535d246')]);
  if (poolAsset !== asset.toLowerCase()) throw new Error(`the pool's ASSET() is ${poolAsset}, not ${asset}`);
  if (routerPool !== pool.toLowerCase()) throw new Error(`the router's POOL() is ${routerPool}, not ${pool}`);
  const key = typeof identityKey === 'string' ? Uint8Array.from(identityKey.replace(/^0x/, '').match(/../g).map((h) => parseInt(h, 16))) : identityKey;
  if (!(key instanceof Uint8Array) || key.length !== 32) throw new Error('identityKey must be 32 bytes');

  let art = artifacts && typeof artifacts !== 'function' ? await checkedArtifacts(artifacts) : null;
  const loader = typeof artifacts === 'function' ? artifacts : null;
  let prover = null;
  const getProver = async () => {
    if (prover) return prover;
    if (!art) {
      if (!loader) throw new Error('the proving files are not set: pass artifacts or call setArtifacts');
      art = await checkedArtifacts(await loader());
    }
    return (prover = startProver(art));
  };

  let from = null;
  const signer = provider && {
    get address() { return from; },
    async ready() {
      if (from) return;
      if (Number(BigInt(await provider.request({ method: 'eth_chainId' }))) !== id) throw new Error(`the wallet is not on chain ${id}`);
      from = (await provider.request({ method: 'eth_requestAccounts' }))[0];
    },
    async send({ to, data, value }) {
      await this.ready();
      return provider.request({ method: 'eth_sendTransaction', params: [{ from, to, data, value: '0x' + BigInt(value ?? 0).toString(16) }] });
    },
  };

  const keys = evmPoolKeys(zk, key);
  const w = makeCore({
    zk, keys, keeper: relay, store, signer, partial,
    prove: async (input) => (prove ? prove(input) : (await getProver()).prove(input)),
    chain: {
      chainId: id, pool, router, token: asset, rpc: reader, deployBlock: deployBlock ?? 0, logChunk: logChunk ?? undefined, confirmations,
      ...(relayer ? { relayer } : {}), ...(maxRelayFee != null ? { maxRelayFee } : {}),
    },
  });

  const receipt = async (hash, ms = 180_000) => {
    for (const t0 = Date.now(); Date.now() - t0 < ms; await sleep(1000)) {
      const r = await reader('eth_getTransactionReceipt', [hash]).catch(() => null);
      if (r) return r;
    }
    throw new Error(`no receipt for ${hash} yet`);
  };
  const allowance = async (owner) => BigInt(await reader('eth_call', [{ to: asset, data: '0xdd62ed3e' + word(owner) + word(router) }, 'latest']));
  // A token deposit is pulled by the router from the connected wallet: an approval of exactly this amount first, when short.
  async function approveFor(amount, onStep) {
    if (!signer) throw new Error('connect a wallet to deposit');
    await signer.ready();
    if ((await allowance(signer.address)) >= amount) return null;
    onStep('approve the pool router in your wallet');
    const h = await signer.send(approveCall(asset, router, amount));
    onStep('waiting for the approval');
    const rc = await receipt(h);
    if (!(rc.status === '0x1' || rc.status === 1)) throw new Error('the approval failed');
    return h;
  }

  let last = null;
  const opts = (o = {}) => ({ via: o.via ?? null, maxFee: o.maxFee ?? null, onStep: o.onStep ?? (() => {}) });
  return {
    address: w.address,
    chainId: id, pool, router, asset, isToken,
    sync: async () => (last = await w.sync()),
    balance: () => (last ? last.balance : 0n),
    notes: () => w.notes(),
    publicBalance: async (who) => BigInt(isToken
      ? await reader('eth_call', [{ to: asset, data: '0x70a08231' + word(who) }, 'latest'])
      : await reader('eth_getBalance', [who, 'latest'])),
    allowance: isToken ? async (owner) => { if (!owner) { await signer.ready(); owner = signer.address; } return allowance(owner); } : null,
    deposit: async (amount, o = {}) => {
      const a = BigInt(amount), { onStep } = opts(o);
      if (!isToken) return w.deposit({ amount: a, onStep });
      await approveFor(a, onStep);
      return w.deposit({ amount: a, selfCall: (tx) => routerDeposit(router, tx, { kind: 'allowance' }), onStep });
    },
    send: (to, amount, o) => w.send({ to, amount, ...opts(o) }),
    withdraw: (to, amount, o) => w.withdraw({ to, amount, ...opts(o) }),
    quote: (gas) => w.quote(gas),
    spendQuote: (gas, maxFee) => w.spendQuote(gas, maxFee),
    receive: isToken ? null : { address: w.receiveBox, waiting: () => w.waiting(), sweep: (o) => w.sweep(opts(o)) },
    rescan: async () => (last = await w.rescan()),
    setArtifacts: async (a) => { art = await checkedArtifacts(a); prover?.terminate(); prover = null; },
    terminate: () => { prover?.terminate(); prover = null; },
  };
}
