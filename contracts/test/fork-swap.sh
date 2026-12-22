#!/bin/bash
# Buy and sell COWL through the Uniswap v4 Universal Router on a local fork, as an impersonated holder.
set -e
RPC=http://127.0.0.1:8547
UR=0x8876789976dEcBfCbBbe364623C63652db8C0904
P2=0x000000000022D473030F116dDEE9F6B43aC78BA3
Q=0x8Dc178eFB8111BB0973Dd9d722ebeFF267c98F94
COWL=0x0d46f8c041090ed2ce378dca3b97cb2f96a11980
ETH=0x0000000000000000000000000000000000000000
HOOK=0xb496109611aafb4f4b3792fff19f7bc80e5d65cc
WHO=${WHO:-0x91Ce57AFbaFd924CF6665bd463A48c507efD907f}
KEY="($ETH,$COWL,0,200,$HOOK)"
DL=$(( $(date +%s) + 1200 ))

cast rpc anvil_impersonateAccount $WHO --rpc-url $RPC >/dev/null
cast rpc anvil_setBalance $WHO 0x56BC75E2D63100000 --rpc-url $RPC >/dev/null   # 100 ETH for gas

bal() { cast call $COWL "balanceOf(address)(uint256)" $WHO --rpc-url $RPC | cut -d' ' -f1; }
eth() { cast balance $WHO --rpc-url $RPC; }

swap_input() { # zeroForOne amountIn minOut inCur outCur
  local p0 p1 p2
  p0=$(cast abi-encode "f(((address,address,uint24,int24,address),bool,uint128,uint128,uint256,bytes))" "($KEY,$1,$2,$3,0,0x)")
  p1=$(cast abi-encode "f(address,uint256)" $4 $2)
  p2=$(cast abi-encode "f(address,uint256)" $5 $3)
  cast abi-encode "f(bytes,bytes[])" 0x060c0f "[$p0,$p1,$p2]"
}

echo "== buy: 0.001 ETH -> COWL"
IN=1000000000000000
OUT=$(cast call $Q "quoteExactInputSingle(((address,address,uint24,int24,address),bool,uint128,bytes))(uint256,uint256)" "($KEY,true,$IN,0x)" --rpc-url $RPC | head -1 | cut -d' ' -f1)
MIN=$(python3 -I -c "print($OUT*99//100)")
echo "quote $OUT, min $MIN"
B0=$(bal)
INPUT=$(swap_input true $IN $MIN $ETH $COWL)
CD=$(cast calldata "execute(bytes,bytes[],uint256)" 0x10 "[$INPUT]" $DL)
echo "$CD" > /private/tmp/claude-501/s/168359706121/scratchpad/buy.calldata
cast send $UR "$CD" --value $IN --from $WHO --unlocked --rpc-url $RPC --json | python3 -I -c "import json,sys; r=json.load(sys.stdin); print('status', r['status'], 'gas', int(r['gasUsed'],16))"
B1=$(bal)
echo "COWL received: $(python3 -I -c "print(($B1-$B0)/1e18)")"

echo "== sell: 100000 COWL -> ETH"
AMT=100000000000000000000000
OUT=$(cast call $Q "quoteExactInputSingle(((address,address,uint24,int24,address),bool,uint128,bytes))(uint256,uint256)" "($KEY,false,$AMT,0x)" --rpc-url $RPC | head -1 | cut -d' ' -f1)
MIN=$(python3 -I -c "print($OUT*99//100)")
echo "quote $OUT, min $MIN"
cast send $COWL "approve(address,uint256)" $P2 $(cast max-uint) --from $WHO --unlocked --rpc-url $RPC --json | python3 -I -c "import json,sys; print('approve permit2', json.load(sys.stdin)['status'])"
cast send $P2 "approve(address,address,uint160,uint48)" $COWL $UR $AMT $DL --from $WHO --unlocked --rpc-url $RPC --json | python3 -I -c "import json,sys; print('permit2 approve router', json.load(sys.stdin)['status'])"
E0=$(eth)
INPUT=$(swap_input false $AMT $MIN $COWL $ETH)
CD=$(cast calldata "execute(bytes,bytes[],uint256)" 0x10 "[$INPUT]" $DL)
echo "$CD" > /private/tmp/claude-501/s/168359706121/scratchpad/sell.calldata
cast send $UR "$CD" --from $WHO --unlocked --rpc-url $RPC --json | python3 -I -c "import json,sys; r=json.load(sys.stdin); print('status', r['status'], 'gas', int(r['gasUsed'],16))"
E1=$(eth)
echo "ETH change (incl. gas): $(python3 -I -c "print(($E1-$E0)/1e18)")"
