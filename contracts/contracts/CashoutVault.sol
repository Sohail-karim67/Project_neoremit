// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

// Import access control, reentrancy protection, and safe token transfers.
import "@openzeppelin/contracts/access/AccessControl.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "./MockUSDC.sol";

/// @notice Holds mock USDC until an operator completes or refunds a cashout request.
contract CashoutVault is AccessControl, ReentrancyGuard {
    // Use SafeERC20 for all transfers from the vault.
    using SafeERC20 for MockUSDC;

    // Operators are allowed to finalize or refund requests.
    bytes32 public constant OPERATOR_ROLE = keccak256("OPERATOR_ROLE");

    // Track the lifecycle state of each cashout.
    enum Status {
        Pending,
        Completed,
        Refunded
    }

    // Store all request details and its current status.
    struct CashoutRequest {
        uint256 id;
        address user;
        uint256 amount;
        bytes32 bankDetailsHash;
        Status status;
    }

    // The USDC token held and burned by this vault.
    MockUSDC public immutable usdc;

    // Incremental request identifier, starting at 1.
    uint256 public nextRequestId;

    // Map a request ID to its immutable and mutable request data.
    mapping(uint256 => CashoutRequest) public requests;

    // Notify clients when a user submits a cashout request.
    event CashoutRequested(
        uint256 indexed id,
        address indexed user,
        uint256 amount,
        bytes32 bankDetailsHash
    );

    // Notify clients when an operator completes a request.
    event CashoutCompleted(uint256 indexed id);

    // Notify clients when an operator refunds a request.
    event CashoutRefunded(uint256 indexed id);

    // Reject calls that supply no cashout amount.
    error ZeroAmount();

    // Reject operations on requests that are not Pending.
    error RequestNotPending(uint256 id);
    // Reject an invalid token or administrator address.
    error InvalidAddress();

    // Configure the token and grant the deployer all control roles.
    constructor(address usdcAddress, address admin) {
        if (usdcAddress == address(0) || admin == address(0)) {
            revert InvalidAddress();
        }

        usdc = MockUSDC(usdcAddress);
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(OPERATOR_ROLE, admin);
        nextRequestId = 1;
    }

    // Pull USDC from the user and create a pending cashout request.
    function requestCashout(
        uint256 amount,
        bytes32 bankDetailsHash
    ) external nonReentrant returns (uint256 id) {
        // Reject zero-value requests.
        if (amount == 0) revert ZeroAmount();

        // Pull the funds before recording the request.
        usdc.safeTransferFrom(msg.sender, address(this), amount);

        // Allocate and store the request.
        id = nextRequestId++;
        requests[id] = CashoutRequest({
            id: id,
            user: msg.sender,
            amount: amount,
            bankDetailsHash: bankDetailsHash,
            status: Status.Pending
        });

        // Emit the complete request details for off-chain processing.
        emit CashoutRequested(id, msg.sender, amount, bankDetailsHash);
    }

    // Burn the held USDC after an operator verifies an off-chain payout.
    function completeCashout(
        uint256 id
    ) external onlyRole(OPERATOR_ROLE) nonReentrant {
        // Load and validate the pending request.
        CashoutRequest storage request = requests[id];
        if (request.id != id || request.status != Status.Pending) {
            revert RequestNotPending(id);
        }

        // Mark the request complete before burning the held tokens.
        request.status = Status.Completed;
        usdc.burn(request.amount);

        // Emit the completion event.
        emit CashoutCompleted(id);
    }

    // Return held USDC to the original requester after an operator refund.
    function refundCashout(
        uint256 id
    ) external onlyRole(OPERATOR_ROLE) nonReentrant {
        // Load and validate the pending request.
        CashoutRequest storage request = requests[id];
        if (request.id != id || request.status != Status.Pending) {
            revert RequestNotPending(id);
        }

        // Mark the request refunded before transferring tokens.
        request.status = Status.Refunded;
        usdc.safeTransfer(request.user, request.amount);

        // Emit the refund event.
        emit CashoutRefunded(id);
    }
}
