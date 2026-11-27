// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

// Import the OpenZeppelin ERC20 implementations used by the test token.
import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/token/ERC20/extensions/ERC20Burnable.sol";

/// @notice Six-decimal mock stablecoin used by NeoRemit contracts and tests.
contract MockUSDC is ERC20, ERC20Burnable {
    // Initialize the mock stablecoin with its name and symbol.
    constructor() ERC20("Mock USDC", "USDC") {}

    // Match USDC's decimal precision.
    function decimals() public pure override returns (uint8) {
        return 6;
    }

    // Allow tests and deployments to mint mock tokens.
    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }
}
