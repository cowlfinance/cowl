#!/usr/bin/env bash
# Publishes and verifies the source of every contract in deploy/deployed.json.
#  1. Sourcify (supports Robinhood Chain 4663; Blockscout and scanners read it)
#  2. Blockscout's own API, if Sourcify fails
#  3. If both fail: upload verify/<Name>.json on Blockscout > the contract > Verify & publish >
#     "Solidity (Standard JSON input)", compiler v0.8.30.
# Settings come from foundry.toml (solc 0.8.30, cancun, 200 runs), so the source matches the bytecode.
set -uo pipefail
cd "$(dirname "$0")"
FILE="${1:-deploy/deployed.json}"
[ -f "$FILE" ] || { echo "No $FILE yet: deploy first."; exit 1; }
FILE="$FILE" python3 -c 'import json, os; d=json.load(open(os.environ["FILE"]))
for k,v in d["out"].items():
  if not v.get("external"): print(v["contract"], v["address"], v["constructorArgs"])' |
while read -r NAME ADDR ARGS; do
  echo "== $NAME at $ADDR"
  if forge verify-contract "$ADDR" "src/$NAME.sol:$NAME" --chain-id 4663 --verifier sourcify --watch; then
    echo "   verified on Sourcify"; continue
  fi
  EXTRA=(); [ "$ARGS" != "0x" ] && EXTRA=(--constructor-args "$ARGS")
  if forge verify-contract "$ADDR" "src/$NAME.sol:$NAME" --chain-id 4663 --verifier blockscout \
       --verifier-url "https://robinhoodchain.blockscout.com/api/" "${EXTRA[@]}" --watch; then
    echo "   verified on Blockscout"; continue
  fi
  echo "!! $NAME: upload verify/$NAME.json on Blockscout by hand (see the top of this script)"
done
