// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Script, console} from "forge-std/Script.sol";
import {Cowl} from "../src/Cowl.sol";
import {CowlStaking} from "../src/CowlStaking.sol";
import {CowlLock} from "../src/CowlLock.sol";

/// The deployer's first use of cowl's live contracts (addresses from deploy/deployed.json):
///   1. delegate its COWL votes to itself, so the governor counts them
///   2. stake COWL
///   3. fund staking rewards, streamed over the staking contract's rewardsDuration (30 days)
///   4. lock COWL in the public lock contract until a date
/// Amounts are whole COWL, read from the environment. Set one to 0 to skip that step.
///   STAKE (default 10,000,000)  REWARD (1,000,000)  LOCK (10,000,000)  LOCK_DAYS (30)
///
///   forge script script/Activate.s.sol --rpc-url robinhood --account cowl-deployer --broadcast --slow
contract Activate is Script {
    function run() external {
        string memory j = vm.readFile(string.concat(vm.projectRoot(), "/deploy/deployed.json"));
        Cowl cowl = Cowl(vm.parseJsonAddress(j, ".out.COWL.address"));
        CowlStaking staking = CowlStaking(vm.parseJsonAddress(j, ".out.staking.address"));
        CowlLock lock = CowlLock(vm.parseJsonAddress(j, ".out.lock.address"));

        uint256 stake = vm.envOr("STAKE", uint256(10_000_000)) * 1e18;
        uint256 reward = vm.envOr("REWARD", uint256(1_000_000)) * 1e18;
        uint256 lockAmount = vm.envOr("LOCK", uint256(10_000_000)) * 1e18;
        uint256 lockDays = vm.envOr("LOCK_DAYS", uint256(30));
        require(lockAmount == 0 || lockDays > 0, "LOCK_DAYS must be at least 1");

        vm.startBroadcast();
        (, address me,) = vm.readCallers();
        require(cowl.balanceOf(me) >= stake + reward + lockAmount, "the deployer does not hold that much COWL");
        require(reward == 0 || staking.owner() == me, "only the staking owner can add rewards");

        if (cowl.delegates(me) != me) cowl.delegate(me);

        // stake before the rewards start, so no second of the stream goes to an empty pool
        if (stake + reward > 0) cowl.approve(address(staking), stake + reward);
        if (stake > 0) staking.stake(stake);
        if (reward > 0) staking.notifyRewardAmount(reward);

        uint64 unlockAt = uint64(block.timestamp + lockDays * 1 days);
        uint256 lockId = type(uint256).max;
        if (lockAmount > 0) {
            cowl.approve(address(lock), lockAmount);
            lockId = lock.lockToken(address(cowl), lockAmount, unlockAt, me);
        }
        vm.stopBroadcast();

        console.log("from      ", me);
        console.log("votes     ", cowl.getVotes(me) / 1e18, "COWL (delegated to self)");
        console.log("staked    ", staking.balanceOf(me) / 1e18, "COWL");
        console.log("rewards   ", reward / 1e18, "COWL over", staking.rewardsDuration() / 1 days);
        console.log("            days, ending at unix time", staking.periodFinish());
        if (lockAmount > 0) {
            console.log("lock id   ", lockId);
            console.log("locked    ", lockAmount / 1e18, "COWL until unix time", unlockAt);
        }
    }
}
