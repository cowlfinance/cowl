// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";

contract MockNFT is ERC721("Position", "POS") {
    function mint(address to, uint256 id) external { _mint(to, id); }
}

contract MockERC20 is ERC20("Mock", "MOCK") {
    function mint(address to, uint256 amount) external { _mint(to, amount); }
}

/// Burns 1% of every transfer, to check that CowlLock stores what really arrived.
contract FeeToken is ERC20("Fee", "FEE") {
    function mint(address to, uint256 amount) external { _mint(to, amount); }
    function _update(address from, address to, uint256 value) internal override {
        if (from != address(0) && to != address(0)) {
            uint256 fee = value / 100;
            super._update(from, address(0), fee);
            value -= fee;
        }
        super._update(from, to, value);
    }
}
