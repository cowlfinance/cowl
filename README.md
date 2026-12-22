# cowl

Private DeFi on Robinhood Chain (chain id 4663). Site: <https://cowl.pw> · X: [@cowlfinance](https://x.com/cowlfinance)

## Status

- **$COWL has not launched.** It launches on [Pons](https://ponsfamily.com). Its address will be posted only on cowl.pw and @cowlfinance.
- **The private pool is a design, not built.** Shielding, private swaps, the bridge and notes depend on it. There is no pool contract and no circuit code in this repository yet, and the site says so on every page that needs it.
- **Working today:**
  - the site: wallet sign-in, a `cowl1` ID, and live data from Robinhood Chain, Blockscout and CoinGecko;
  - the contracts below, with tests;
  - the launch script.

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

Everything here is under the MIT license; see [LICENSE](LICENSE).
