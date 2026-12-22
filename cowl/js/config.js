/* cowl — everything the pages say that is not code: names, chain, tokens, prices, figures, links.
   Change it here and every page follows. Every figure the pages show is read live (Robinhood Chain,
   Blockscout, CoinGecko); a part whose contract is not set here says plainly that it is not live yet. */
window.CONFIG = {
  name: 'cowl',
  version: 'v1',
  ticker: 'COWL',
  idPrefix: 'cowl1',
  domain: 'cowl.pw',

  /* $COWL launches on Pons. At launch, golive.py sets contracts.COWL (the CA) and launch.buy (the buy link),
     and every page turns from "launches soon" to the live token. */
  /* the Uniswap v4 pool $COWL trades in (opened by Pons): native ETH / COWL, read from its Initialize event.
     The swap card uses it through the Universal Router and the V4 quoter below. */
  cowlPool: { id: '0x7cbdd650df83d7c4617abb73449d7279a02a911a261c5febe3102544e8411247', c0: '0x0000000000000000000000000000000000000000',
    c1: '0x0d46f8c041090ed2ce378dca3b97cb2f96a11980', fee: 0, tickSpacing: 200, hooks: '0xb496109611aafb4f4b3792fff19f7bc80e5d65cc' },
  launch: { venue: 'Pons', url: 'https://ponsfamily.com', buy: 'https://ponsfamily.com/launchpad/0x0d46f8c041090ed2ce378dca3b97cb2f96a11980' },

  /* A test run deployed before launch. It is NOT $COWL; the Security page names it so nobody mistakes it. */
  testRun: {
    deployer: '0xd4d571064e7d324a4f5eedc881978d9928a03758',
    COWL: '0xf7decd3f04104b78061cdece270a2da40a9b5505',
    staking: '0x4b4427e7c66275166c2341cf74115fb6f80b6a17',
    governor: '0x477ce4c8c6c100bfa47e9afc3da84b08b1d3043e',
  },
  tagline: 'Private DeFi on Robinhood Chain.',

  chain: {
    id: 4663,
    hex: '0x1237',
    name: 'Robinhood Chain',
    short: 'Robinhood',
    rpcs: ['https://robinhood.drpc.org', 'https://robinhood-rpc.publicnode.com', 'https://rpc.mainnet.chain.robinhood.com'],
    explorer: 'https://robinhoodchain.blockscout.com',
    currency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
  },
  l1: { id: 1, name: 'Ethereum', explorer: 'https://etherscan.io' },

  /* private pools: tacit's open-source EVM pool (github.com/src-company/tacit, MIT), proofs made in the browser.
     ETH is tacit's live pool and relay; the $COWL pool is tacit's token pool at its CreateX address, opened by one
     transaction from any wallet; it was opened in block 144168618 (tx 0xc2cd71d4b66a4cef67a0c85cb31f6122bc26c772707f9e5978552828356a8e8c). Not audited by a security firm. */
  privatePools: {
    ETH: { pool: '0x000000c2A20657CE25f2Ba99737933D031AFBEE9', router: '0x0000006C96Afa6f1cD4DF8FE19bc0d8B6A6Cd7B5', asset: '0x0000000000000000000000000000000000000000', deployBlock: 73991661, relay: 'https://tacit-evm-pool-keepers.onrender.com/4663/evm-pool/keeper' },
    COWL: { pool: '0xfB85a94f11f2220c70d680230437168589eeDDC4', router: '0x966590BD7A023456F557E27fc42c7EdeC9595abD', asset: '0x0d46f8c041090ed2ce378dca3b97cb2f96a11980', deployBlock: 144168618, relay: null },
  },

  /* contracts on Robinhood Chain that cowl routes through (public, verified elsewhere) */
  contracts: {
    WETH: '0x0Bd7D308f8E1639FAb988df18A8011f41EAcAD73',
    USDG: '0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168',
    uniswapV4Router: '0x8876789976dEcBfCbBbe364623C63652db8C0904',
    uniswapV4Quoter: '0x8Dc178eFB8111BB0973Dd9d722ebeFF267c98F94',
    permit2: '0x000000000022D473030F116dDEE9F6B43aC78BA3',
    /* cowl's own contracts (contracts/ in the repo). Each part of the site goes live on its own
       as soon as its address is set here. The deploy page writes these for you. */
    /* The contracts in contracts/deploy/deployed.json (a 100M COWL, its staking and governor) were a
       pre-launch test run: they are not $COWL and are not shown. Only the lock is reused: it takes any token. */
    COWL: '0x0d46f8c041090ed2ce378dca3b97cb2f96a11980',          // the CA of $COWL on Pons: set at launch
    staking: '0xb0a388355c4471701ea46325beafa2883389316d',       // CowlStaking for that CA: deployed from your wallet after launch
    lock: '0xded1d1e9ae71777b7f5bffb53b01a984959c333d',      // public time-locks for any token or LP position
    governor: '',      // needs a token with votes: none at launch
    vesting: '',       // team vesting (optional)
    pool: '',          // cowl's own pool contract: none. The private pools in use are tacit's (privatePools above).
  },

  /* prices in USD. ETH is read live from CoinGecko when the page opens (this is the fallback).
     COWL has no market yet, so it has no price. Stock tokens are a reference price, of the date below. */
  prices: { ETH: 1483.12, USDG: 1, USDC: 1, USDT: 1, cUSD: 1, TSLA: 397.77, NVDA: 143.70, SPY: 612.40, AAPL: 241.30 },
  stockPricesAsOf: '21 Dec 2026',

  /* tokens: sym → name, mark (sprite id), where it lives, private or not */
  tokens: {
    ETH:   { name: 'Ether', mark: 'tk-eth', note: 'native' },
    cETH:  { name: 'Private ETH', mark: 'tk-ceth', priv: true, note: 'one for one with ETH' },
    COWL:  { name: 'cowl', mark: 'tk-cowl', note: 'the native token' },
    WETH:  { name: 'Wrapped Ether', mark: 'tk-weth', note: 'on Robinhood Chain' },
    USDG:  { name: 'Global Dollar', mark: 'tk-usdg', note: 'stablecoin on Robinhood Chain' },
    cUSD:  { name: 'Private dollar', mark: 'tk-cusd', priv: true, note: 'one for one with USDG' },
    USDC:  { name: 'USD Coin', mark: 'tk-usdc', note: 'on Ethereum' },
    USDT:  { name: 'Tether', mark: 'tk-usdt', note: 'on Ethereum' },
    TSLA:  { name: 'Tesla stock token', mark: 'st-TSLA', stock: true },
    NVDA:  { name: 'NVIDIA stock token', mark: 'st-NVDA', stock: true },
    SPY:   { name: 'S&P 500 ETF token', mark: 'st-SPY', stock: true },
    AAPL:  { name: 'Apple stock token', mark: 'st-AAPL', stock: true },
  },

  /* everything else is read live */
  stats: {},

  links: {
    whitepaper: '#/whitepaper',
    build: '#/build',
    security: '#/security',
    source: 'https://github.com/cowlfinance/cowl',  // this site, the contracts and the launch script
    contract: 'https://robinhoodchain.blockscout.com',
    stats: '#/stats',
    x: 'https://x.com/cowlfinance',
    xHandle: '@cowlfinance',
    discord: '',                               // empty: the Discord links are hidden
    github: 'https://github.com/cowlfinance/cowl',  // the header and footer GitHub icons open the repo
  },
};
