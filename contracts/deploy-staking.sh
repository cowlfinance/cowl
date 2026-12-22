#!/usr/bin/env bash
# Deploys COWL staking for the token Pons created. Usage: ./deploy-staking.sh 0xTOKEN
# Signs with the encrypted keystore made by deploy.sh (cowl-deployer); asks its password.
set -euo pipefail
cd "$(dirname "$0")"
TOKEN="${1:-}"; ACC=cowl-deployer; RPC=https://robinhood.drpc.org
[[ "$TOKEN" =~ ^0x[0-9a-fA-F]{40}$ ]] || { echo "Usage: ./deploy-staking.sh 0xTOKEN_ADDRESS"; exit 1; }
[ -f "${FOUNDRY_KEYSTORES:-$HOME/.foundry/keystores}/$ACC" ] || { echo "No keystore $ACC: run ./deploy.sh first to import the key."; exit 1; }
echo "Token:  $(cast call "$TOKEN" 'name()(string)' --rpc-url "$RPC") ($(cast call "$TOKEN" 'symbol()(string)' --rpc-url "$RPC")), supply $(cast call "$TOKEN" 'totalSupply()(uint256)' --rpc-url "$RPC" | awk '{print $1}' | xargs cast from-wei)"
echo "Unlock the keystore to read its address:"
ADDR=$(cast wallet address --account "$ACC")
echo "From:   $ADDR, $(cast balance "$ADDR" --rpc-url "$RPC" --ether) ETH"
read -r -p "Deploy staking for this token? [y/N] " OK
[ "$OK" = "y" ] || [ "$OK" = "Y" ] || { echo "Stopped. Nothing was sent."; exit 0; }
TOKEN="$TOKEN" forge script script/DeployStaking.s.sol --rpc-url "$RPC" --account "$ACC" --broadcast --slow
echo; echo "Done. Tell Claude: staking deployed"
