// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IERC721} from "@openzeppelin/contracts/token/ERC721/IERC721.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @title cowl lock
/// @notice Time-locks ERC-20 amounts or ERC-721 tokens (such as a Uniswap v4 liquidity
///         position) until a set time. Anyone can read every lock on-chain.
/// @dev No owner and no admin. A lock can only be extended, handed to a new owner, or
///      withdrawn by its owner once its time has passed. NFTs sent here with
///      safeTransferFrom outside lockNft are refused, so nothing gets stuck.
contract CowlLock is ReentrancyGuard {
    using SafeERC20 for IERC20;

    struct Lock {
        address owner;
        address token;
        uint64 unlockAt;
        bool isNft;
        bool withdrawn;
        uint256 amountOrId;
    }

    Lock[] private _locks;

    event Locked(
        uint256 indexed id, address indexed owner, address indexed token, bool isNft, uint256 amountOrId, uint64 unlockAt
    );
    event Extended(uint256 indexed id, uint64 unlockAt);
    event LockOwnerChanged(uint256 indexed id, address indexed newOwner);
    event Withdrawn(uint256 indexed id, address indexed to);

    error ZeroAmount();
    error ZeroAddress();
    error UnlockInPast();
    error NotLockOwner();
    error StillLocked();
    error AlreadyWithdrawn();
    error NotExtended();
    error NotReceived();

    /// @notice Lock `amount` of `token` until `unlockAt` for `owner_`.
    /// @return id The new lock's id. The amount stored is what actually arrived.
    function lockToken(address token, uint256 amount, uint64 unlockAt, address owner_)
        external
        nonReentrant
        returns (uint256 id)
    {
        if (amount == 0) revert ZeroAmount();
        _check(token, unlockAt, owner_);
        uint256 before = IERC20(token).balanceOf(address(this));
        IERC20(token).safeTransferFrom(msg.sender, address(this), amount);
        uint256 received = IERC20(token).balanceOf(address(this)) - before;
        if (received == 0) revert NotReceived();
        id = _store(owner_, token, unlockAt, false, received);
    }

    /// @notice Lock ERC-721 `tokenId` of `nft` until `unlockAt` for `owner_`.
    function lockNft(address nft, uint256 tokenId, uint64 unlockAt, address owner_)
        external
        nonReentrant
        returns (uint256 id)
    {
        _check(nft, unlockAt, owner_);
        id = _store(owner_, nft, unlockAt, true, tokenId);
        IERC721(nft).transferFrom(msg.sender, address(this), tokenId);
        if (IERC721(nft).ownerOf(tokenId) != address(this)) revert NotReceived();
    }

    function extend(uint256 id, uint64 newUnlockAt) external {
        Lock storage l = _own(id);
        if (newUnlockAt <= l.unlockAt) revert NotExtended();
        l.unlockAt = newUnlockAt;
        emit Extended(id, newUnlockAt);
    }

    function transferLockOwnership(uint256 id, address newOwner) external {
        if (newOwner == address(0)) revert ZeroAddress();
        Lock storage l = _own(id);
        l.owner = newOwner;
        emit LockOwnerChanged(id, newOwner);
    }

    function withdraw(uint256 id, address to) external nonReentrant {
        if (to == address(0)) revert ZeroAddress();
        Lock storage l = _own(id);
        if (block.timestamp < l.unlockAt) revert StillLocked();
        l.withdrawn = true;
        if (l.isNft) IERC721(l.token).safeTransferFrom(address(this), to, l.amountOrId);
        else IERC20(l.token).safeTransfer(to, l.amountOrId);
        emit Withdrawn(id, to);
    }

    function lockCount() external view returns (uint256) {
        return _locks.length;
    }

    function getLock(uint256 id) external view returns (Lock memory) {
        return _locks[id];
    }

    function _check(address token, uint64 unlockAt, address owner_) private view {
        if (token == address(0) || owner_ == address(0)) revert ZeroAddress();
        if (unlockAt <= block.timestamp) revert UnlockInPast();
    }

    function _store(address owner_, address token, uint64 unlockAt, bool isNft, uint256 amountOrId)
        private
        returns (uint256 id)
    {
        id = _locks.length;
        _locks.push(Lock(owner_, token, unlockAt, isNft, false, amountOrId));
        emit Locked(id, owner_, token, isNft, amountOrId, unlockAt);
    }

    function _own(uint256 id) private view returns (Lock storage l) {
        l = _locks[id];
        if (l.owner != msg.sender) revert NotLockOwner();
        if (l.withdrawn) revert AlreadyWithdrawn();
    }
}
