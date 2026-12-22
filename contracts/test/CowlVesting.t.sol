// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Test} from "forge-std/Test.sol";
import {Cowl} from "../src/Cowl.sol";
import {CowlVesting} from "../src/CowlVesting.sol";

contract CowlVestingTest is Test {
    function test_cliffThenLinear() public {
        address team = makeAddr("team");
        Cowl cowl = new Cowl(address(this));
        uint64 start = uint64(block.timestamp);
        CowlVesting v = new CowlVesting(team, start, 720 days, 180 days);
        cowl.transfer(address(v), 720 ether);

        vm.warp(start + 179 days);
        assertEq(v.releasable(address(cowl)), 0);
        vm.warp(start + 360 days);
        assertEq(v.releasable(address(cowl)), 360 ether);
        v.release(address(cowl));
        assertEq(cowl.balanceOf(team), 360 ether);
        vm.warp(start + 720 days);
        v.release(address(cowl));
        assertEq(cowl.balanceOf(team), 720 ether);
    }
}
