// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Test} from "forge-std/Test.sol";
import {CowlLock} from "../src/CowlLock.sol";
import {MockERC20, MockNFT, FeeToken} from "./mocks/Mocks.sol";

contract CowlLockTest is Test {
    CowlLock lock;
    MockERC20 token;
    MockNFT nft;
    address alice = makeAddr("alice");
    address bob = makeAddr("bob");
    uint64 later;

    function setUp() public {
        lock = new CowlLock();
        token = new MockERC20();
        nft = new MockNFT();
        token.mint(alice, 1_000 ether);
        nft.mint(alice, 7);
        later = uint64(block.timestamp + 365 days);
        vm.startPrank(alice);
        token.approve(address(lock), type(uint256).max);
        nft.setApprovalForAll(address(lock), true);
        vm.stopPrank();
    }

    function test_lockAndWithdrawToken() public {
        vm.prank(alice);
        uint256 id = lock.lockToken(address(token), 100 ether, later, alice);
        CowlLock.Lock memory l = lock.getLock(id);
        assertEq(l.amountOrId, 100 ether);
        assertEq(l.owner, alice);
        vm.prank(alice);
        vm.expectRevert(CowlLock.StillLocked.selector);
        lock.withdraw(id, alice);
        vm.warp(later);
        vm.prank(alice);
        lock.withdraw(id, alice);
        assertEq(token.balanceOf(alice), 1_000 ether);
        vm.prank(alice);
        vm.expectRevert(CowlLock.AlreadyWithdrawn.selector);
        lock.withdraw(id, alice);
    }

    function test_lockAndWithdrawNft() public {
        vm.prank(alice);
        uint256 id = lock.lockNft(address(nft), 7, later, alice);
        assertEq(nft.ownerOf(7), address(lock));
        vm.warp(later + 1);
        vm.prank(alice);
        lock.withdraw(id, bob);
        assertEq(nft.ownerOf(7), bob);
    }

    function test_onlyLockOwnerCanAct() public {
        vm.prank(alice);
        uint256 id = lock.lockToken(address(token), 1 ether, later, alice);
        vm.warp(later);
        vm.startPrank(bob);
        vm.expectRevert(CowlLock.NotLockOwner.selector);
        lock.withdraw(id, bob);
        vm.expectRevert(CowlLock.NotLockOwner.selector);
        lock.extend(id, later + 1);
        vm.expectRevert(CowlLock.NotLockOwner.selector);
        lock.transferLockOwnership(id, bob);
        vm.stopPrank();
    }

    function test_extendOnlyForward() public {
        vm.prank(alice);
        uint256 id = lock.lockToken(address(token), 1 ether, later, alice);
        vm.prank(alice);
        vm.expectRevert(CowlLock.NotExtended.selector);
        lock.extend(id, later);
        vm.prank(alice);
        lock.extend(id, later + 30 days);
        assertEq(lock.getLock(id).unlockAt, later + 30 days);
    }

    function test_handOverLock() public {
        vm.prank(alice);
        uint256 id = lock.lockToken(address(token), 1 ether, later, alice);
        vm.prank(alice);
        lock.transferLockOwnership(id, bob);
        vm.warp(later);
        vm.prank(bob);
        lock.withdraw(id, bob);
        assertEq(token.balanceOf(bob), 1 ether);
    }

    function test_rejectsBadInput() public {
        vm.startPrank(alice);
        vm.expectRevert(CowlLock.UnlockInPast.selector);
        lock.lockToken(address(token), 1 ether, uint64(block.timestamp), alice);
        vm.expectRevert(CowlLock.ZeroAmount.selector);
        lock.lockToken(address(token), 0, later, alice);
        vm.expectRevert(CowlLock.ZeroAddress.selector);
        lock.lockToken(address(token), 1 ether, later, address(0));
        vm.stopPrank();
    }

    function test_feeTokenStoresWhatArrived() public {
        FeeToken fee = new FeeToken();
        fee.mint(alice, 100 ether);
        vm.startPrank(alice);
        fee.approve(address(lock), type(uint256).max);
        uint256 id = lock.lockToken(address(fee), 100 ether, later, alice);
        vm.stopPrank();
        assertEq(lock.getLock(id).amountOrId, 99 ether);
        vm.warp(later);
        vm.prank(alice);
        lock.withdraw(id, alice); // would revert if it tried to send 100
    }

    function test_unsolicitedSafeTransferRefused() public {
        vm.prank(alice);
        vm.expectRevert();
        nft.safeTransferFrom(alice, address(lock), 7);
    }

    function testFuzz_cannotWithdrawEarly(uint64 unlockIn, uint64 tryAt) public {
        unlockIn = uint64(bound(unlockIn, 1, 10 * 365 days));
        uint64 unlockAt = uint64(block.timestamp) + unlockIn;
        vm.prank(alice);
        uint256 id = lock.lockToken(address(token), 1 ether, unlockAt, alice);
        tryAt = uint64(bound(tryAt, block.timestamp, unlockAt - 1));
        vm.warp(tryAt);
        vm.prank(alice);
        vm.expectRevert(CowlLock.StillLocked.selector);
        lock.withdraw(id, alice);
    }

    function test_zeroTargetsRejected() public {
        vm.prank(alice);
        uint256 id = lock.lockToken(address(token), 1 ether, later, alice);
        vm.startPrank(alice);
        vm.expectRevert(CowlLock.ZeroAddress.selector);
        lock.transferLockOwnership(id, address(0));
        vm.warp(later);
        vm.expectRevert(CowlLock.ZeroAddress.selector);
        lock.withdraw(id, address(0));
        vm.expectRevert(CowlLock.ZeroAddress.selector);
        lock.lockNft(address(0), 7, later + 1 days, alice);
        vm.stopPrank();
        assertEq(lock.lockCount(), 1);
    }
}
