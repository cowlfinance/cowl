# cowl contracts

cowl's own contracts on Robinhood Chain (chain id 4663), built on OpenZeppelin 5.7.0 and compiled
with solc 0.8.30 (EVM `cancun`, optimizer on, 200 runs).

**$COWL itself is not in this repository.** It is launched on Pons (ponsfamily.com), so its token
contract is Pons's. This repository holds what cowl adds around it: staking, public locks, optional
vesting, and a governor for a token that has votes.

| Contract | What it does | Who controls it |
|---|---|---|
| `CowlStaking` | Stake a token and earn a token, streamed evenly over each 30-day period. Built on the Synthetix StakingRewards design. Stakes and rewards are credited with what actually arrives, so a token with a transfer fee is safe to stake. | The owner can only add rewards, change the length of the *next* period, and return tokens sent here by mistake. The owner can never move staked or reward tokens. Ownership changes in two steps. |
| `CowlLock` | Public time-locks for any ERC-20 amount or ERC-721 token, such as a liquidity position. Anyone can read every lock on-chain. | Nobody. A lock's owner can extend it, hand it on, or withdraw it after its date. |
| `CowlVesting` | Optional team vesting: nothing before the cliff, then a straight-line release. OpenZeppelin's contract, unmodified. | The beneficiary. |
| `CowlGovernor` | On-chain proposals and votes, for a token with ERC-5805 votes. Voting opens 1 day after a proposal and lasts 7 days. | The token's holders. |
| `Cowl` | A 100,000,000-supply ERC-20 with permit and votes, no owner. Used only for the pre-launch test run below. **It is not $COWL.** | Nobody. |

## What is on-chain

| Address | What | Status |
|---|---|---|
| `0xded1d1e9ae71777b7f5bffb53b01a984959c333d` | `CowlLock` | In use: it takes any token. Source verified on Sourcify (exact match). |
| `0xf7decd3f04104b78061cdece270a2da40a9b5505` | `Cowl`, test token | **Test run, not $COWL.** Not sold, not used by cowl.pw. Source verified on Sourcify. |
| `0x4b4427e7c66275166c2341cf74115fb6f80b6a17` | `CowlStaking` for the test token | Test run. Never funded. |
| `0x477ce4c8c6c100bfa47e9afc3da84b08b1d3043e` | `CowlGovernor` for the test token | Test run. |

All four came from deployer `0xd4d571064e7d324a4f5eedc881978d9928a03758`; their addresses are also in
`deploy/deployed.json`. Staking for $COWL is deployed after launch, for the Pons token's address
(see "Launch on Pons" below).

## Tests

```bash
forge test
```

44 tests: unit tests, plus fuzz tests with 2,000 runs each. They check, among other things, that
staking never pays out more than was funded, that every staker can always withdraw, and that a token
taking a 0–20% transfer fee cannot leave a stake unbacked (`test/CowlStakingPons.t.sol`). Line
coverage of `src/` is 98% (`forge coverage`).

**This code has not had a professional audit, and no static analyzer run is recorded here.** It is
mostly plain OpenZeppelin code, and the custom code is about 300 lines. Even so, run Slither and get
an audit before large sums sit in staking.

## Deploy

You deploy from your own wallet. The deploy page never sees your key, and runs only on your computer.

```bash
python3 deploy/serve.py
```

- `http://127.0.0.1:8766/?token=0xCA&lock=0xded1d1e9ae71777b7f5bffb53b01a984959c333d` deploys only
  `CowlStaking` for an existing token (one transaction, about 1.2M gas) and saves to
  `deploy/launch-<CA>.json`. Then fund rewards on the same page.
- `http://127.0.0.1:8766` alone deploys the full set, as in the test run, to `deploy/deployed.json`.

`./verify.sh <file>` publishes the source of what a run deployed on Sourcify, and falls back to
Blockscout's own API. If both fail, upload `verify/<Name>.json` on Blockscout's "Verify & publish"
page as "Solidity (Standard JSON input)", compiler v0.8.30. `python3 build_artifacts.py` rebuilds the
bytecode the deploy page sends, after `forge build`.

After deploy, move staking ownership to a multisig, such as a Safe on Robinhood Chain:
`transferOwnership(safe)` from the deployer, then `acceptOwnership()` from the Safe.

## Launch on Pons

$COWL itself is launched on Pons (ponsfamily.com). Once it is live, from the folder above this one:

1. `python3 golive.py 0xCA https://buy-link`
   checks the CA on Robinhood Chain (code, name, symbol COWL, 18 decimals, supply, owner),
   writes it and the buy link into `cowl/js/config.js`, deploys cowl.pw and checks it is live.
   Every page turns from "launches soon" to the live token, read from the chain, Blockscout and DEX Screener.
2. Staking, when wanted: `cd contracts/deploy && python3 serve.py`, then open
   `http://127.0.0.1:8766/?token=0xCA&lock=0xded1d1e9ae71777b7f5bffb53b01a984959c333d`.
   It deploys only `CowlStaking(CA, CA, owner)` from your wallet (one transaction), saves to
   `deploy/launch-<CA>.json` (never over `deployed.json`), and funds rewards on the same page.
   `CowlStaking` credits what actually arrives, so a Pons token with a transfer tax is safe to stake
   (`test/CowlStakingPons.t.sol`).
3. `python3 golive.py --staking 0xSTAKING` checks it stakes and pays the CA, wires it, deploys,
   and publishes its source on Sourcify.

`python3 golive.py --reset` puts the site back to "launches soon". `--no-deploy` only writes the config.

`activate.sh` and `script/Activate.s.sol` were for the test token and are retired.
