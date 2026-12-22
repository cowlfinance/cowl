// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Test} from "forge-std/Test.sol";
import {Cowl} from "../src/Cowl.sol";
import {CowlGovernor} from "../src/CowlGovernor.sol";
import {IGovernor} from "@openzeppelin/contracts/governance/IGovernor.sol";

contract CowlGovernorTest is Test {
    Cowl cowl;
    CowlGovernor gov;
    address treasury = makeAddr("treasury");
    address voter = makeAddr("voter");
    address grantee = makeAddr("grantee");

    function setUp() public {
        cowl = new Cowl(treasury);
        gov = new CowlGovernor(cowl);
        vm.startPrank(treasury);
        cowl.transfer(voter, 5_000_000 ether); // 5%, above the 4% quorum
        cowl.transfer(address(gov), 1_000 ether); // a small treasury the DAO controls
        vm.stopPrank();
        vm.prank(voter);
        cowl.delegate(voter);
        vm.warp(block.timestamp + 1);
    }

    function test_settings() public view {
        assertEq(gov.votingDelay(), 1 days);
        assertEq(gov.votingPeriod(), 7 days);
        assertEq(gov.proposalThreshold(), 100_000 ether);
        assertEq(gov.CLOCK_MODE(), "mode=timestamp");
        assertEq(gov.quorum(block.timestamp - 1), 4_000_000 ether);
    }

    function test_proposeVoteExecute() public {
        address[] memory targets = new address[](1);
        uint256[] memory values = new uint256[](1);
        bytes[] memory calls = new bytes[](1);
        targets[0] = address(cowl);
        calls[0] = abi.encodeCall(cowl.transfer, (grantee, 1_000 ether));
        string memory desc = "Grant 1,000 COWL to the grantee";

        vm.prank(voter);
        uint256 id = gov.propose(targets, values, calls, desc);
        vm.warp(block.timestamp + 1 days + 1);
        vm.prank(voter);
        gov.castVote(id, 1);
        vm.warp(block.timestamp + 7 days);
        assertEq(uint256(gov.state(id)), uint256(IGovernor.ProposalState.Succeeded));
        gov.execute(targets, values, calls, keccak256(bytes(desc)));
        assertEq(cowl.balanceOf(grantee), 1_000 ether);
    }

    function test_belowThresholdCannotPropose() public {
        address small = makeAddr("small");
        vm.prank(treasury);
        cowl.transfer(small, 10 ether);
        vm.prank(small);
        cowl.delegate(small);
        vm.warp(block.timestamp + 1);
        address[] memory t = new address[](1);
        uint256[] memory v = new uint256[](1);
        bytes[] memory c = new bytes[](1);
        t[0] = address(cowl);
        vm.prank(small);
        vm.expectRevert();
        gov.propose(t, v, c, "x");
    }
}
