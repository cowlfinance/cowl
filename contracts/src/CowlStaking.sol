// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IERC20Permit} from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Permit.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @title cowl staking
/// @notice Stake COWL, earn COWL streamed evenly over each reward period.
/// @dev The Synthetix StakingRewards design on OpenZeppelin parts. The owner can only add
///      rewards, set the length of the next period, and rescue tokens sent here by mistake.
///      The owner can never move staked tokens or reward tokens. Works with standard ERC-20s
///      and with ones that take a fee on transfer (such as a launchpad token with a creator
///      tax): stakes and rewards are credited with what actually arrives. Not for rebasing tokens.
contract CowlStaking is Ownable2Step, ReentrancyGuard {
    using SafeERC20 for IERC20;

    IERC20 public immutable stakingToken;
    IERC20 public immutable rewardsToken;

    uint256 public periodFinish;
    uint256 public rewardRate;
    uint256 public rewardsDuration = 30 days;
    uint256 public lastUpdateTime;
    uint256 public rewardPerTokenStored;

    /// @notice All tokens staked.
    uint256 public totalSupply;
    mapping(address account => uint256) public balanceOf;
    mapping(address account => uint256) public userRewardPerTokenPaid;
    mapping(address account => uint256) public rewards;

    event Staked(address indexed account, uint256 amount);
    event Withdrawn(address indexed account, uint256 amount);
    event RewardPaid(address indexed account, uint256 reward);
    event RewardAdded(uint256 reward, uint256 periodFinish);
    event RewardsDurationUpdated(uint256 duration);
    event Recovered(address indexed token, uint256 amount);

    error ZeroAmount();
    error ZeroAddress();
    error RewardTooHigh();
    error PeriodNotFinished();
    error CannotRecoverPoolToken();

    constructor(address stakingToken_, address rewardsToken_, address owner_) Ownable(owner_) {
        if (stakingToken_ == address(0) || rewardsToken_ == address(0)) revert ZeroAddress();
        stakingToken = IERC20(stakingToken_);
        rewardsToken = IERC20(rewardsToken_);
    }

    // ---------------------------------------------------------------- views

    function lastTimeRewardApplicable() public view returns (uint256) {
        return block.timestamp < periodFinish ? block.timestamp : periodFinish;
    }

    function rewardPerToken() public view returns (uint256) {
        if (totalSupply == 0) return rewardPerTokenStored;
        return rewardPerTokenStored + ((lastTimeRewardApplicable() - lastUpdateTime) * rewardRate * 1e18) / totalSupply;
    }

    function earned(address account) public view returns (uint256) {
        return (balanceOf[account] * (rewardPerToken() - userRewardPerTokenPaid[account])) / 1e18 + rewards[account];
    }

    function getRewardForDuration() external view returns (uint256) {
        return rewardRate * rewardsDuration;
    }

    // ---------------------------------------------------------------- stakers

    modifier updateReward(address account) {
        rewardPerTokenStored = rewardPerToken();
        lastUpdateTime = lastTimeRewardApplicable();
        if (account != address(0)) {
            rewards[account] = earned(account);
            userRewardPerTokenPaid[account] = rewardPerTokenStored;
        }
        _;
    }

    function stake(uint256 amount) public nonReentrant updateReward(msg.sender) {
        if (amount == 0) revert ZeroAmount();
        // credit what arrived, so a transfer fee can never leave a stake unbacked
        uint256 received = _pull(stakingToken, amount);
        if (received == 0) revert ZeroAmount();
        totalSupply += received;
        balanceOf[msg.sender] += received;
        emit Staked(msg.sender, received);
    }

    /// @notice Approve and stake in one transaction with an EIP-2612 signature.
    /// @dev A failed permit is ignored so a front-run permit cannot block the stake;
    ///      the transfer then needs an allowance that already exists.
    function stakeWithPermit(uint256 amount, uint256 deadline, uint8 v, bytes32 r, bytes32 s) external {
        try IERC20Permit(address(stakingToken)).permit(msg.sender, address(this), amount, deadline, v, r, s) {} catch {}
        stake(amount);
    }

    function withdraw(uint256 amount) public nonReentrant updateReward(msg.sender) {
        if (amount == 0) revert ZeroAmount();
        totalSupply -= amount;
        balanceOf[msg.sender] -= amount;
        stakingToken.safeTransfer(msg.sender, amount);
        emit Withdrawn(msg.sender, amount);
    }

    function getReward() public nonReentrant updateReward(msg.sender) {
        uint256 reward = rewards[msg.sender];
        if (reward > 0) {
            rewards[msg.sender] = 0;
            rewardsToken.safeTransfer(msg.sender, reward);
            emit RewardPaid(msg.sender, reward);
        }
    }

    function exit() external {
        withdraw(balanceOf[msg.sender]);
        getReward();
    }

    // ---------------------------------------------------------------- owner

    /// @notice Pull `reward` from the owner and stream it, plus anything left of the
    ///         current period, over the next `rewardsDuration`.
    function notifyRewardAmount(uint256 reward) external onlyOwner nonReentrant updateReward(address(0)) {
        if (reward == 0) revert ZeroAmount();
        reward = _pull(rewardsToken, reward);

        if (block.timestamp >= periodFinish) {
            rewardRate = reward / rewardsDuration;
        } else {
            uint256 leftover = (periodFinish - block.timestamp) * rewardRate;
            rewardRate = (reward + leftover) / rewardsDuration;
        }
        if (rewardRate == 0) revert ZeroAmount();

        // Never promise more than the contract holds beyond what stakers deposited.
        uint256 available = rewardsToken.balanceOf(address(this));
        if (address(rewardsToken) == address(stakingToken)) available -= totalSupply;
        if (rewardRate > available / rewardsDuration) revert RewardTooHigh();

        lastUpdateTime = block.timestamp;
        periodFinish = block.timestamp + rewardsDuration;
        emit RewardAdded(reward, periodFinish);
    }

    function setRewardsDuration(uint256 duration) external onlyOwner {
        if (block.timestamp <= periodFinish) revert PeriodNotFinished();
        if (duration == 0) revert ZeroAmount();
        rewardsDuration = duration;
        emit RewardsDurationUpdated(duration);
    }

    /// @dev Takes `amount` from the caller and returns how much actually arrived.
    function _pull(IERC20 token, uint256 amount) private returns (uint256) {
        uint256 before = token.balanceOf(address(this));
        token.safeTransferFrom(msg.sender, address(this), amount);
        return token.balanceOf(address(this)) - before;
    }

    /// @notice Return a token sent here by mistake. Never the staking or the reward token.
    function recoverERC20(address token, uint256 amount) external onlyOwner {
        if (token == address(stakingToken) || token == address(rewardsToken)) revert CannotRecoverPoolToken();
        IERC20(token).safeTransfer(owner(), amount);
        emit Recovered(token, amount);
    }
}
