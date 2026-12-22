// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Test} from "forge-std/Test.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {CowlStaking} from "../src/CowlStaking.sol";

/// A launchpad token as Pons makes one: a plain ERC-20 with a fixed supply, no votes, no permit.
contract LaunchToken is ERC20 {
    constructor(address to) ERC20("cowl", "COWL") {
        _mint(to, 1_000_000_000 ether);
    }
}

/// The same, with a creator tax taken on every transfer (Pons V2 allows one).
contract TaxedLaunchToken is ERC20 {
    address public immutable creator;
    uint256 public immutable taxBps;

    constructor(address to, address creator_, uint256 taxBps_) ERC20("cowl", "COWL") {
        creator = creator_;
        taxBps = taxBps_;
        _mint(to, 1_000_000_000 ether);
    }

    function _update(address from, address to, uint256 value) internal override {
        if (from == address(0) || to == address(0) || from == creator || to == creator) return super._update(from, to, value);
        uint256 tax = (value * taxBps) / 10_000;
        super._update(from, creator, tax);
        super._update(from, to, value - tax);
    }
}

/// CowlStaking for the token Pons launches: plain, and with a transfer tax.
contract CowlStakingPonsTest is Test {
    address owner = makeAddr("owner");
    address creator = makeAddr("creator");
    address alice = makeAddr("alice");
    address bob = makeAddr("bob");

    function _setUp(ERC20 token) internal returns (CowlStaking staking) {
        staking = new CowlStaking(address(token), address(token), owner);
        vm.startPrank(owner);
        token.transfer(alice, 10_000_000 ether);
        token.transfer(bob, 10_000_000 ether);
        token.approve(address(staking), type(uint256).max);
        vm.stopPrank();
        vm.prank(alice);
        token.approve(address(staking), type(uint256).max);
        vm.prank(bob);
        token.approve(address(staking), type(uint256).max);
    }

    function test_plainLaunchToken_stakeEarnExit() public {
        LaunchToken token = new LaunchToken(owner);
        CowlStaking staking = _setUp(token);
        vm.prank(alice);
        staking.stake(1_000_000 ether);
        vm.prank(owner);
        staking.notifyRewardAmount(300_000 ether);
        skip(30 days);

        uint256 before = token.balanceOf(alice);
        vm.prank(alice);
        staking.exit();
        uint256 got = token.balanceOf(alice) - before;
        // all of the stake back, and the whole stream less integer rounding dust
        assertApproxEqAbs(got, 1_300_000 ether, 1 ether);
        assertEq(staking.totalSupply(), 0);
    }

    function test_taxedToken_stakeIsCreditedWithWhatArrives() public {
        TaxedLaunchToken token = new TaxedLaunchToken(owner, creator, 300); // 3%
        CowlStaking staking = _setUp(token);
        vm.prank(alice);
        staking.stake(100 ether);
        assertEq(staking.balanceOf(alice), 97 ether);
        assertEq(staking.totalSupply(), 97 ether);
        assertEq(token.balanceOf(address(staking)), 97 ether);
    }

    function test_taxedToken_rewardsAreWhatArrives() public {
        TaxedLaunchToken token = new TaxedLaunchToken(owner, creator, 300);
        CowlStaking staking = _setUp(token);
        vm.prank(alice);
        staking.stake(100 ether);
        vm.prank(owner);
        staking.notifyRewardAmount(1_000 ether); // the owner is not exempt: 970 arrive
        assertEq(staking.rewardRate(), uint256(970 ether) / 30 days);
    }

    function test_taxedToken_everyoneCanLeave() public {
        TaxedLaunchToken token = new TaxedLaunchToken(owner, creator, 500); // 5%
        CowlStaking staking = _setUp(token);
        vm.prank(alice);
        staking.stake(4_000_000 ether);
        vm.prank(bob);
        staking.stake(1_000_000 ether);
        vm.prank(owner);
        staking.notifyRewardAmount(500_000 ether);
        skip(10 days);
        vm.prank(alice);
        staking.exit();
        skip(25 days);
        vm.prank(bob);
        staking.exit();
        assertEq(staking.totalSupply(), 0);
        // what is left is only rounding dust of the reward stream
        assertLt(token.balanceOf(address(staking)), 1 ether);
    }

    function testFuzz_taxedToken_neverOwesMoreThanItHolds(uint96 a, uint96 b, uint96 reward, uint16 taxBps, uint32 t1, uint32 t2)
        public
    {
        taxBps = uint16(bound(taxBps, 0, 2_000));
        TaxedLaunchToken token = new TaxedLaunchToken(owner, creator, taxBps);
        CowlStaking staking = _setUp(token);
        // what alice and bob hold is already less the tax on the transfer that gave it to them
        uint256 sa = bound(a, 1 ether, token.balanceOf(alice));
        uint256 sb = bound(b, 1 ether, token.balanceOf(bob));
        uint256 r = bound(reward, 1_000 ether, 50_000_000 ether);

        vm.prank(alice);
        staking.stake(sa);
        vm.prank(owner);
        staking.notifyRewardAmount(r);
        skip(bound(t1, 0, 40 days));
        vm.prank(bob);
        staking.stake(sb);
        skip(bound(t2, 0, 40 days));

        vm.prank(alice);
        staking.exit();
        vm.prank(bob);
        staking.exit();
        assertEq(staking.totalSupply(), 0);
    }
}
