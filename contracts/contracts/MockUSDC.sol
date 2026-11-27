// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

// Import the OpenZeppelin ERC20 implementations used by the test token.
import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/token/ERC20/extensions/ERC20Burnable.sol";
import "@openzeppelin/contracts/access/AccessControl.sol";

/// @notice Six-decimal mock stablecoin used by NeoRemit contracts and tests.
contract MockUSDC is ERC20, ERC20Burnable, AccessControl {
    // Roles allowed to mint and burn mock USDC.
    bytes32 public constant ISSUER_ROLE = keccak256("ISSUER_ROLE");
    bytes32 public constant BURNER_ROLE = keccak256("BURNER_ROLE");

    // Initialize the mock stablecoin with its name and symbol.
    constructor(address admin) ERC20("Mock USDC", "USDC") {
        if (admin == address(0)) revert();

        // The deployer/admin controls role assignments.
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
    }

    // Match USDC's decimal precision.
    function decimals() public pure override returns (uint8) {
        return 6;
    }

    // Allow only an approved issuer to mint mock tokens.
    function mint(address to, uint256 amount) external onlyRole(ISSUER_ROLE) {
        _mint(to, amount);
    }

    // Allow only an approved burner to burn tokens held by the caller.
    function burn(
        uint256 amount
    ) public override onlyRole(BURNER_ROLE) {
        _burn(_msgSender(), amount);
    }
}
