// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Test} from "forge-std/Test.sol";
import {Cowl} from "../src/Cowl.sol";
import {CowlStaking} from "../src/CowlStaking.sol";
import {MockERC20} from "./mocks/Mocks.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

contract CowlStakingTest is Test {
    Cowl cowl;
    CowlStaking staking;
    address owner = makeAddr("owner");
    address alice = makeAddr("alice");
    address bob = makeAddr("bob");

    function setUp() public {
        cowl = new Cowl(owner);
        staking = new CowlStaking(address(cowl), address(cowl), owner);
        vm.startPrank(owner);
        cowl.transfer(alice, 1_000_000 ether);
        cowl.transfer(bob, 1_000_000 ether);
        cowl.approve(address(staking), type(uint256).max);
        vm.stopPrank();
        vm.prank(alice);
        cowl.approve(address(staking), type(uint256).max);
        vm.prank(bob);
        cowl.approve(address(staking), type(uint256).max);
    }

    function _fund(uint256 amount) internal {
        vm.prank(owner);
        staking.notifyRewardAmount(amount);
    }

    function test_stakeAndWithdraw() public {
        vm.prank(alice);
        staking.stake(100 ether);
        assertEq(staking.balanceOf(alice), 100 ether);
        assertEq(staking.totalSupply(), 100 ether);
        vm.prank(alice);
        staking.withdraw(40 ether);
        assertEq(staking.balanceOf(alice), 60 ether);
        assertEq(cowl.balanceOf(alice), 1_000_000 ether - 60 ether);
    }

    function test_zeroAmountsRevert() public {
        vm.startPrank(alice);
        vm.expectRevert(CowlStaking.ZeroAmount.selector);
        staking.stake(0);
        vm.expectRevert(CowlStaking.ZeroAmount.selector);
        staking.withdraw(0);
        vm.stopPrank();
    }

    function test_cannotWithdrawMoreThanStaked() public {
        vm.prank(alice);
        staking.stake(10 ether);
        vm.prank(alice);
        vm.expectRevert();
        staking.withdraw(11 ether);
    }

    function test_singleStakerEarnsWholePeriod() public {
        vm.prank(alice);
        staking.stake(100 ether);
        _fund(30_000 ether);
        vm.warp(block.timestamp + 30 days);
        uint256 e = staking.earned(alice);
        assertApproxEqAbs(e, 30_000 ether, 1e9);
        assertLe(e, 30_000 ether);
        vm.prank(alice);
        staking.getReward();
        assertEq(staking.earned(alice), 0);
    }

    function test_rewardsSplitByStake() public {
        vm.prank(alice);
        staking.stake(100 ether);
        vm.prank(bob);
        staking.stake(300 ether);
        _fund(40_000 ether);
        vm.warp(block.timestamp + 30 days);
        assertApproxEqRel(staking.earned(alice), 10_000 ether, 1e12);
        assertApproxEqRel(staking.earned(bob), 30_000 ether, 1e12);
    }

    function test_rewardsStopAtPeriodEnd() public {
        vm.prank(alice);
        staking.stake(1 ether);
        _fund(3_000 ether);
        vm.warp(block.timestamp + 60 days);
        assertLe(staking.earned(alice), 3_000 ether);
    }

    function test_topUpKeepsLeftover() public {
        vm.prank(alice);
        staking.stake(1 ether);
        _fund(3_000 ether);
        vm.warp(block.timestamp + 15 days);
        _fund(3_000 ether);
        vm.warp(block.timestamp + 30 days);
        assertApproxEqAbs(staking.earned(alice), 6_000 ether, 1e10);
    }

    function test_stakedTokensAreNeverRewards() public {
        // 1M staked. Owner tries to promise rewards it never paid in: impossible, notify pulls them.
        vm.prank(alice);
        staking.stake(1_000_000 ether);
        address poor = makeAddr("poor");
        vm.prank(owner);
        staking.transferOwnership(poor);
        vm.prank(poor);
        staking.acceptOwnership();
        vm.prank(poor);
        vm.expectRevert(); // no balance or allowance to pull
        staking.notifyRewardAmount(1_000 ether);
        // Alice can always take her full stake back.
        vm.prank(alice);
        staking.exit();
        assertEq(cowl.balanceOf(alice), 1_000_000 ether);
    }

    function test_onlyOwnerAdmin() public {
        vm.startPrank(alice);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice));
        staking.notifyRewardAmount(1 ether);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice));
        staking.setRewardsDuration(1 days);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice));
        staking.recoverERC20(address(cowl), 1);
        vm.stopPrank();
    }

    function test_ownerCannotRecoverPoolToken() public {
        vm.prank(owner);
        vm.expectRevert(CowlStaking.CannotRecoverPoolToken.selector);
        staking.recoverERC20(address(cowl), 1);
    }

    function test_recoverStrayToken() public {
        MockERC20 stray = new MockERC20();
        stray.mint(address(staking), 5 ether);
        vm.prank(owner);
        staking.recoverERC20(address(stray), 5 ether);
        assertEq(stray.balanceOf(owner), 5 ether);
    }

    function test_durationOnlyBetweenPeriods() public {
        _fund(3_000 ether);
        vm.prank(owner);
        vm.expectRevert(CowlStaking.PeriodNotFinished.selector);
        staking.setRewardsDuration(7 days);
        vm.warp(block.timestamp + 31 days);
        vm.prank(owner);
        staking.setRewardsDuration(7 days);
        assertEq(staking.rewardsDuration(), 7 days);
    }

    function test_ownershipIsTwoStep() public {
        vm.prank(owner);
        staking.transferOwnership(alice);
        assertEq(staking.owner(), owner);
        vm.prank(alice);
        staking.acceptOwnership();
        assertEq(staking.owner(), alice);
    }

    function test_stakeWithPermit() public {
        uint256 pk = 0xB0B0;
        address carol = vm.addr(pk);
        vm.prank(owner);
        cowl.transfer(carol, 50 ether);
        uint256 deadline = block.timestamp + 1 hours;
        bytes32 structHash = keccak256(
            abi.encode(
                keccak256("Permit(address owner,address spender,uint256 value,uint256 nonce,uint256 deadline)"),
                carol, address(staking), 50 ether, cowl.nonces(carol), deadline
            )
        );
        (uint8 v, bytes32 r, bytes32 s) =
            vm.sign(pk, keccak256(abi.encodePacked("\x19\x01", cowl.DOMAIN_SEPARATOR(), structHash)));
        // Someone front-runs the permit: the stake must still go through.
        cowl.permit(carol, address(staking), 50 ether, deadline, v, r, s);
        vm.prank(carol);
        staking.stakeWithPermit(50 ether, deadline, v, r, s);
        assertEq(staking.balanceOf(carol), 50 ether);
    }

    /// However stakes, withdrawals and time fall, nobody is ever paid more than was funded,
    /// and every staker can always withdraw their whole stake.
    function testFuzz_neverPaysMoreThanFunded(uint96 a, uint96 b, uint96 reward, uint32 t1, uint32 t2) public {
        uint256 sa = bound(a, 1, 1_000_000 ether);
        uint256 sb = bound(b, 1, 1_000_000 ether);
        uint256 r = bound(reward, 30 days, 10_000_000 ether);
        vm.prank(alice);
        staking.stake(sa);
        _fund(r);
        vm.warp(block.timestamp + bound(t1, 0, 40 days));
        vm.prank(bob);
        staking.stake(sb);
        vm.warp(block.timestamp + bound(t2, 0, 40 days));
        uint256 before = cowl.balanceOf(alice) + cowl.balanceOf(bob);
        vm.prank(alice);
        staking.exit();
        vm.prank(bob);
        staking.exit();
        uint256 paid = cowl.balanceOf(alice) + cowl.balanceOf(bob) - before - sa - sb;
        assertLe(paid, r);
        assertEq(staking.totalSupply(), 0);
    }

    function test_constructorRejectsZero() public {
        vm.expectRevert(CowlStaking.ZeroAddress.selector);
        new CowlStaking(address(0), address(cowl), owner);
        vm.expectRevert(CowlStaking.ZeroAddress.selector);
        new CowlStaking(address(cowl), address(0), owner);
    }

    function test_zeroDurationAndZeroReward() public {
        vm.startPrank(owner);
        vm.expectRevert(CowlStaking.ZeroAmount.selector);
        staking.setRewardsDuration(0);
        vm.expectRevert(CowlStaking.ZeroAmount.selector);
        staking.notifyRewardAmount(0);
        vm.expectRevert(CowlStaking.ZeroAmount.selector); // rounds to a zero rate
        staking.notifyRewardAmount(1);
        vm.stopPrank();
    }

    function test_getRewardWithNothingEarnedIsNoop() public {
        vm.prank(alice);
        staking.getReward();
        assertEq(cowl.balanceOf(alice), 1_000_000 ether);
        assertEq(staking.getRewardForDuration(), 0);
    }

    function test_exitReturnsStakeAndRewards() public {
        vm.prank(alice);
        staking.stake(10 ether);
        _fund(3_000 ether);
        assertApproxEqAbs(staking.getRewardForDuration(), 3_000 ether, 1e7);
        vm.warp(block.timestamp + 30 days);
        vm.prank(alice);
        staking.exit();
        assertEq(staking.balanceOf(alice), 0);
        assertApproxEqAbs(cowl.balanceOf(alice), 1_000_000 ether + 3_000 ether, 1e10);
    }
}
