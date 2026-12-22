// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Test} from "forge-std/Test.sol";
import {Cowl} from "../src/Cowl.sol";

contract CowlTest is Test {
    Cowl cowl;
    address treasury = makeAddr("treasury");
    uint256 alicePk = 0xA11CE;
    address alice = vm.addr(alicePk);
    address bob = makeAddr("bob");

    function setUp() public {
        cowl = new Cowl(treasury);
    }

    function test_metadataAndSupply() public view {
        assertEq(cowl.name(), "cowl");
        assertEq(cowl.symbol(), "COWL");
        assertEq(cowl.decimals(), 18);
        assertEq(cowl.totalSupply(), 100_000_000 ether);
        assertEq(cowl.balanceOf(treasury), 100_000_000 ether);
    }

    function test_revertsOnZeroRecipient() public {
        vm.expectRevert();
        new Cowl(address(0));
    }

    /// No owner, mint, pause, blacklist or fee functions exist at all.
    function test_noPrivilegedFunctions() public {
        bytes4[9] memory sels = [
            bytes4(keccak256("owner()")),
            bytes4(keccak256("mint(address,uint256)")),
            bytes4(keccak256("pause()")),
            bytes4(keccak256("blacklist(address)")),
            bytes4(keccak256("setFee(uint256)")),
            bytes4(keccak256("transferOwnership(address)")),
            bytes4(keccak256("renounceOwnership()")),
            bytes4(keccak256("burn(uint256)")),
            bytes4(keccak256("upgradeTo(address)"))
        ];
        for (uint256 i; i < sels.length; i++) {
            (bool ok,) = address(cowl).call(abi.encodeWithSelector(sels[i], address(this), 1));
            assertFalse(ok);
        }
    }

    function testFuzz_transferMovesExactAmount(uint256 amount) public {
        amount = bound(amount, 0, cowl.TOTAL_SUPPLY());
        vm.prank(treasury);
        cowl.transfer(bob, amount);
        assertEq(cowl.balanceOf(bob), amount);
        assertEq(cowl.balanceOf(treasury), cowl.TOTAL_SUPPLY() - amount);
        assertEq(cowl.totalSupply(), cowl.TOTAL_SUPPLY());
    }

    function test_permit() public {
        uint256 deadline = block.timestamp + 1 hours;
        bytes32 structHash = keccak256(
            abi.encode(
                keccak256("Permit(address owner,address spender,uint256 value,uint256 nonce,uint256 deadline)"),
                alice, bob, 5 ether, cowl.nonces(alice), deadline
            )
        );
        bytes32 digest = keccak256(abi.encodePacked("\x19\x01", cowl.DOMAIN_SEPARATOR(), structHash));
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(alicePk, digest);
        cowl.permit(alice, bob, 5 ether, deadline, v, r, s);
        assertEq(cowl.allowance(alice, bob), 5 ether);
        assertEq(cowl.nonces(alice), 1);
    }

    function test_votesUseTimestampClock() public {
        assertEq(cowl.CLOCK_MODE(), "mode=timestamp");
        assertEq(cowl.clock(), block.timestamp);
        vm.prank(treasury);
        cowl.transfer(alice, 1_000 ether);
        vm.prank(alice);
        cowl.delegate(alice);
        assertEq(cowl.getVotes(alice), 1_000 ether);
        uint256 t = block.timestamp;
        vm.warp(t + 10);
        vm.prank(alice);
        cowl.transfer(bob, 400 ether);
        assertEq(cowl.getPastVotes(alice, t), 1_000 ether);
        assertEq(cowl.getVotes(alice), 600 ether);
    }
}
