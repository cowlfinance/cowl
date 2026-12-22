// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Script, console} from "forge-std/Script.sol";
import {VmSafe} from "forge-std/Vm.sol";
import {Cowl} from "../src/Cowl.sol";
import {CowlStaking} from "../src/CowlStaking.sol";
import {CowlLock} from "../src/CowlLock.sol";
import {CowlGovernor} from "../src/CowlGovernor.sol";

/// Deploys COWL, staking, lock and governor from the signer given on the command line
/// (an encrypted keystore: --account). Writes deploy/deployed.json, which verify.sh and
/// wire_site.py read. A dry run (no --broadcast) writes deploy/deployed.dryrun.json instead.
///
///   forge script script/Deploy.s.sol --rpc-url robinhood --account cowl-deployer --broadcast
///
/// Optional: COWL_RECIPIENT and STAKING_OWNER (default: the signer).
contract Deploy is Script {
    function run() external {
        vm.startBroadcast();
        (, address me,) = vm.readCallers();
        address recipient = vm.envOr("COWL_RECIPIENT", me);
        address stakingOwner = vm.envOr("STAKING_OWNER", me);

        Cowl cowl = new Cowl(recipient);
        CowlStaking staking = new CowlStaking(address(cowl), address(cowl), stakingOwner);
        CowlLock lock = new CowlLock();
        CowlGovernor governor = new CowlGovernor(cowl);
        vm.stopBroadcast();

        string memory out = "out";
        vm.serializeString(out, "COWL", _entry("cowl", "Cowl", address(cowl), abi.encode(recipient)));
        vm.serializeString(out, "staking", _entry("staking", "CowlStaking", address(staking), abi.encode(address(cowl), address(cowl), stakingOwner)));
        vm.serializeString(out, "lock", _entry("lock", "CowlLock", address(lock), ""));
        string memory outJson = vm.serializeString(out, "governor", _entry("governor", "CowlGovernor", address(governor), abi.encode(address(cowl))));

        string memory root = "root";
        vm.serializeUint(root, "chainId", block.chainid);
        vm.serializeAddress(root, "deployer", me);
        string memory json = vm.serializeString(root, "out", outJson);

        bool live = vm.isContext(VmSafe.ForgeContext.ScriptBroadcast) || vm.isContext(VmSafe.ForgeContext.ScriptResume);
        string memory path = string.concat(vm.projectRoot(), live ? "/deploy/deployed.json" : "/deploy/deployed.dryrun.json");
        vm.writeJson(json, path);

        console.log("deployer ", me);
        console.log("COWL     ", address(cowl));
        console.log("staking  ", address(staking));
        console.log("lock     ", address(lock));
        console.log("governor ", address(governor));
        console.log("saved to ", path);
    }

    function _entry(string memory key, string memory name, address a, bytes memory args) private returns (string memory) {
        vm.serializeString(key, "contract", name);
        vm.serializeString(key, "constructorArgs", args.length == 0 ? "0x" : vm.toString(args));
        return vm.serializeAddress(key, "address", a);
    }
}
