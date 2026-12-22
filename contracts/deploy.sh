#!/usr/bin/env bash
# Deploys cowl to Robinhood Chain from an encrypted Foundry keystore.
# Your private key is typed only into cast's hidden prompt and saved encrypted in
# ~/.foundry/keystores/cowl-deployer. Nothing here prints or stores it in plain text.
set -euo pipefail
cd "$(dirname "$0")"
ACC=cowl-deployer
RPC=https://robinhood.drpc.org

if [ ! -f "${FOUNDRY_KEYSTORES:-$HOME/.foundry/keystores}/$ACC" ]; then
  echo "Paste the deployer's private key at the hidden prompt (nothing shows as you paste),"
  echo "then choose a password that encrypts it on this Mac."
  cast wallet import "$ACC" --interactive
fi

echo "Unlock the keystore to read its address:"
ADDR=$(cast wallet address --account "$ACC")
BAL=$(cast balance "$ADDR" --rpc-url "$RPC" --ether)
echo
echo "Deployer: $ADDR"
echo "Balance:  $BAL ETH on Robinhood Chain (about 0.0002 ETH is needed)"
read -r -p "Deploy COWL, staking, lock and governor from this address? [y/N] " OK
[ "$OK" = "y" ] || [ "$OK" = "Y" ] || { echo "Stopped. Nothing was sent."; exit 0; }

forge script script/Deploy.s.sol --rpc-url "$RPC" --account "$ACC" --broadcast --slow
echo
echo "Deployed. Tell Claude: deployed"
