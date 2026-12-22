// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {ERC20Permit} from "@openzeppelin/contracts/token/ERC20/extensions/ERC20Permit.sol";
import {ERC20Votes} from "@openzeppelin/contracts/token/ERC20/extensions/ERC20Votes.sol";
import {Nonces} from "@openzeppelin/contracts/utils/Nonces.sol";

/// @title cowl (COWL)
/// @notice The cowl token on Robinhood Chain.
/// @dev The whole supply is minted once, in the constructor, and can never grow.
///      There is no owner and no admin: no mint, no pause, no blacklist, no transfer fee,
///      no trading switch, no proxy. Plain OpenZeppelin ERC-20 with EIP-2612 permit and
///      ERC-5805 votes (clocked by timestamp, since block.number on an Arbitrum chain follows L1).
contract Cowl is ERC20, ERC20Permit, ERC20Votes {
    /// @notice 100,000,000 COWL, all of it minted at deploy.
    uint256 public constant TOTAL_SUPPLY = 100_000_000 ether;

    /// @param recipient Receives the whole supply.
    constructor(address recipient) ERC20("cowl", "COWL") ERC20Permit("cowl") {
        _mint(recipient, TOTAL_SUPPLY);
    }

    /// @notice ERC-6372 clock: block timestamp.
    function clock() public view override returns (uint48) {
        return uint48(block.timestamp);
    }

    /// @notice ERC-6372 clock mode: timestamp.
    // solhint-disable-next-line func-name-mixedcase
    function CLOCK_MODE() public pure override returns (string memory) {
        return "mode=timestamp";
    }

    function _update(address from, address to, uint256 value) internal override(ERC20, ERC20Votes) {
        super._update(from, to, value);
    }

    function nonces(address owner) public view override(ERC20Permit, Nonces) returns (uint256) {
        return super.nonces(owner);
    }
}
