# cowl — building private DeFi on Robinhood Chain

**cowl** (a hooded cloak: what Robin Hood wore to stay hidden) is a fork of the
[tacit](https://github.com/src-company/tacit) front end (MIT), re-pointed at **Robinhood Chain**
(chain id `4663`), with its own name, token (`$COWL`) and ID prefix (`cowl1…`). Live at
<https://cowl.pw>.

What cowl adds to the fork: live Robinhood Chain data, the $COWL launch wiring, and its own contracts
(staking and public locks, in [`../contracts`](../contracts)).

## What works today

- **Sign-in** with any browser wallet (EIP-6963, switched to or added as Robinhood Chain) or a passkey
  on this device. The `cowl1…` ID is derived from the wallet address or the passkey.
- **Live chain data**: block number, gas price, and a signed-in wallet's ETH, WETH and USDG balances,
  read from Robinhood Chain's RPC.
- **Prices**: ETH live from CoinGecko. Stock token prices are a dated reference
  (`stockPricesAsOf` in `js/config.js`), not a feed.
- **$COWL**: until its address is set, every page says it launches on Pons. Once `golive.py` sets
  it: holders and transfers from Blockscout's API, supply and owner read from the token, public locks
  from `CowlLock`, price and liquidity from DEX Screener once a pair is indexed, and staking once
  `CowlStaking` is deployed for it.

Nothing on the site shows a figure it did not read. A part with no contract says "not live yet".

## Not built yet

Private swaps, private sends to a `cowl1` ID, the bridge, borrowing and vaults, farms, notes across
two chains, etching tokens, Quiver points, tasks, the prover swarm and a cowl setup ceremony. The site
keeps these pages, each marked "not live yet", and the Whitepaper and Q-Day pages describe the design.
The private balance that is live (shield, private send, unshield) runs on tacit's EVM pool: pool and
router addresses are in `js/config.js` under `privatePools`, and the wallet code is in `../pool-wallet/`.

## Run it

It is a static site: no build step, no dependencies.

```bash
python3 -m http.server 8765 --directory cowl
```

Then open <http://localhost:8765>. Passkeys need `https://` or `localhost`.

## Ship it

```bash
vercel deploy --prod
```

At launch, `python3 golive.py 0xCA https://buy-link` (in the folder above) checks the token on-chain,
writes it into `js/config.js`, deploys and checks cowl.pw. See `../contracts/README.md`,
"Launch on Pons".

## Files

```
index.html        shell: header, menus, footer, SVG marks
css/cowl.css      the whole look (tacit's Graphite skin, Robinhood lime accent)
js/config.js      names, chain, token and contract addresses, links: every page reads it
js/wallet.js      EIP-6963 wallets, Robinhood Chain switch, passkeys, JSON-RPC
js/live.js        on-chain, Blockscout, CoinGecko and DEX Screener reads
js/glyphs.js      the living ASCII field and stamps (tacit's, MIT)
js/ui.js          helpers, sheets, the move card, pixel art
js/views.js       every page
js/app.js         router, sign-in, account menu
fonts/            IBM Plex Mono, Instrument Serif, Schibsted Grotesk (SIL OFL)
```

The site never asks for a seed phrase or a private key. tacit's "import a private key" option was
left out on purpose.

## Credit

The design, the page structure, the glyph layer and several marks come from
[src-company/tacit](https://github.com/src-company/tacit), released under the MIT License. Its
notice is kept in `LICENSE-tacit.txt` and must stay with any copy of this code. The fonts are under
the SIL Open Font License (`fonts/*-OFL.txt`).
