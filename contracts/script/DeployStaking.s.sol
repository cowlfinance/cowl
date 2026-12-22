// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Script, console} from "forge-std/Script.sol";
import {VmSafe} from "forge-std/Vm.sol";
import {CowlStaking} from "../src/CowlStaking.sol";

/// Deploys CowlStaking for any ERC-20 (such as the COWL that Pons creates): stake it, earn it.
/// Writes deploy/staking-<token>.json for verify.sh.
///
///   TOKEN=0x... forge script script/DeployStaking.s.sol --rpc-url robinhood --account cowl-deployer --broadcast
contract DeployStaking is Script {
    function run() external {
        address token = vm.envAddress("TOKEN");
        require(token.code.length > 0, "TOKEN has no contract code on this chain");
        vm.startBroadcast();
        (, address me,) = vm.readCallers();
        address owner_ = vm.envOr("STAKING_OWNER", me);
        CowlStaking staking = new CowlStaking(token, token, owner_);
        vm.stopBroadcast();

        string memory s = "staking";
        vm.serializeString(s, "contract", "CowlStaking");
        vm.serializeString(s, "constructorArgs", vm.toString(abi.encode(token, token, owner_)));
        string memory entry = vm.serializeAddress(s, "address", address(staking));
        string memory outJson = vm.serializeString("out", "staking", entry);
        vm.serializeUint("root", "chainId", block.chainid);
        vm.serializeAddress("root", "token", token);
        vm.serializeAddress("root", "deployer", me);
        string memory json = vm.serializeString("root", "out", outJson);

        bool live = vm.isContext(VmSafe.ForgeContext.ScriptBroadcast) || vm.isContext(VmSafe.ForgeContext.ScriptResume);
        string memory path = string.concat(vm.projectRoot(), "/deploy/staking-", vm.toString(token), live ? ".json" : ".dryrun.json");
        vm.writeJson(json, path);
        console.log("token    ", token);
        console.log("staking  ", address(staking));
        console.log("owner    ", owner_);
        console.log("saved to ", path);
    }
}
