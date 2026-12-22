# cowl

Private DeFi on Robinhood Chain (chain id 4663). Site: <https://cowl.pw> · X: [@cowlfinance](https://x.com/cowlfinance)

## Status

- **$COWL is live** on Robinhood Chain: `0x0d46f8c041090ed2ce378dca3b97cb2f96a11980` (launched on [Pons](https://ponsfamily.com)).
- **Working on cowl.pw:** swap, stake, lock and send $COWL, and a private balance (shield, private send, unshield).
- **Private balance:** runs on tacit's open-source EVM pool ([github.com/src-company/tacit](https://github.com/src-company/tacit), MIT); proofs are made in the browser by the bundle built from `pool-wallet/` (GPL-3.0).
  - ETH uses tacit's live pool and relay.
  - The $COWL pool is tacit's token pool, opened on 2026-12-22 in block 144168618: pool `0xfB85a94f11f2220c70d680230437168589eeDDC4`, router `0x966590BD7A023456F557E27fc42c7EdeC9595abD`.
  - These contracts are tacit's, not cowl's, and have not been audited by a security firm. Private swaps, the bridge and orders are not built.

## What is here

| Path | What it is |
|---|---|
| [`cowl/`](cowl/) | The site. Static, with no build step. Forked from [tacit](https://github.com/src-company/tacit) (MIT). See [cowl/README.md](cowl/README.md). |
| [`contracts/`](contracts/) | Foundry project: staking for $COWL (safe with fee-on-transfer tokens), time locks, vesting and a governor. 44 tests, 98% line coverage. See [contracts/README.md](contracts/README.md). |
| [`golive.py`](golive.py) | The launch script. It checks the $COWL contract on-chain, writes the address and buy link into the site, deploys, and checks cowl.pw. It never signs anything. |

## Run it

```bash
git clone --recurse-submodules https://github.com/cowlfinance/cowl
cd cowl
python3 -m http.server 8765 --directory cowl      # the site, at http://localhost:8765
cd contracts && forge test                         # the contracts
```

## On-chain

- **CowlLock** `0xded1d1e9ae71777b7f5bffb53b01a984959c333d`: in use, verified on Sourcify.
- **Test run, not $COWL:** a test token, staking contract and governor were deployed before launch, only for testing. [contracts/README.md](contracts/README.md) lists their addresses.

## Credit and license

The site is forked from [tacit](https://github.com/src-company/tacit) by src-company, under the MIT license. Its notice is in [cowl/LICENSE-tacit.txt](cowl/LICENSE-tacit.txt).

Everything here is under the MIT license; see [LICENSE](LICENSE). The exception is [`pool-wallet/`](pool-wallet/) and the bundle built from it, `cowl/js/vendor/cowl-pool-wallet.js`, which are under GPL-3.0 (see [pool-wallet/COPYING](pool-wallet/COPYING) and `cowl/js/vendor/cowl-pool-wallet.LICENSE.txt`).
