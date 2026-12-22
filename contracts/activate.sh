#!/usr/bin/env bash
# The deployer's first use of cowl's live contracts: delegate votes, stake, fund staking rewards, lock.
# Signs with the encrypted keystore made by deploy.sh (cowl-deployer); asks its password once.
# Amounts are whole COWL; change them like this:  STAKE=5000000 REWARD=500000 LOCK=0 ./activate.sh
set -euo pipefail
cd "$(dirname "$0")"
# Retired: deploy/deployed.json is the pre-launch test run, not $COWL. $COWL launches on Pons;
# for it use the deploy page in token mode (see "Launch on Pons" in README.md).
if [ "${I_MEAN_THE_TEST_TOKEN:-}" != "yes" ]; then
  echo "activate.sh is retired: it targets the pre-launch test token in deploy/deployed.json, which is not \$COWL."
  echo "\$COWL launches on Pons. See \"Launch on Pons\" in README.md."
  exit 1
fi
ACC=cowl-deployer; RPC=https://robinhood.drpc.org
export STAKE="${STAKE:-10000000}" REWARD="${REWARD:-1000000}" LOCK="${LOCK:-10000000}" LOCK_DAYS="${LOCK_DAYS:-30}"
[ -f "${FOUNDRY_KEYSTORES:-$HOME/.foundry/keystores}/$ACC" ] || { echo "No keystore $ACC: run ./deploy.sh first to import the key."; exit 1; }
COWL=$(python3 -c 'import json;print(json.load(open("deploy/deployed.json"))["out"]["COWL"]["address"])')
echo "Unlock the keystore to read its address:"
ADDR=$(cast wallet address --account "$ACC")
HELD=$(cast call "$COWL" 'balanceOf(address)(uint256)' "$ADDR" --rpc-url "$RPC" | awk '{print $1}' | xargs cast from-wei)
echo
echo "From:    $ADDR · $(cast balance "$ADDR" --rpc-url "$RPC" --ether) ETH · $HELD COWL"
echo "1. Delegate its COWL votes to itself"
echo "2. Stake         $STAKE COWL   (can be unstaked any time)"
echo "3. Add rewards   $REWARD COWL  (streamed to stakers over 30 days; cannot be taken back)"
echo "4. Lock          $LOCK COWL    (until $LOCK_DAYS days from now; cannot be taken out before)"
read -r -p "Send these transactions from this address? [y/N] " OK
[ "$OK" = "y" ] || [ "$OK" = "Y" ] || { echo "Stopped. Nothing was sent."; exit 0; }
forge script script/Activate.s.sol --rpc-url "$RPC" --account "$ACC" --broadcast --slow
echo; echo "Done. Tell Claude: activated"
