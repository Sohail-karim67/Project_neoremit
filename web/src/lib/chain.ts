import "server-only";

import {
  createPublicClient,
  createWalletClient,
  encodeFunctionData,
  formatEther,
  getAddress,
  http,
  parseEther,
  type Address,
  type WalletClient,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { baseSepolia } from "viem/chains";

import mockUsdcArtifact from "../../../contracts/artifacts/contracts/MockUSDC.sol/MockUSDC.json";
import cashoutVaultArtifact from "../../../contracts/artifacts/contracts/CashoutVault.sol/CashoutVault.json";
import { getUserWalletClient } from "./wallet-client";

const RPC_URL =
  process.env.NEXT_PUBLIC_BASE_SEPOLIA_RPC ?? "https://sepolia.base.org";
const TRANSFER_FEE_BUFFER_WEI = parseEther("0.0001");
const RELAYER_FUND_WEI = parseEther("0.001");
const MAX_RETRIES = 3;

export const publicClient = createPublicClient({
  chain: baseSepolia,
  transport: http(RPC_URL),
});

export class ChainOperationError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "ChainOperationError";
  }
}

function getUsdcAddress(): Address {
  const address = process.env.MOCK_USDC_ADDRESS;
  if (!address) {
    throw new ChainOperationError(
      "MockUSDC contract address is not configured (MOCK_USDC_ADDRESS)",
    );
  }
  try {
    return getAddress(address);
  } catch {
    throw new ChainOperationError("MOCK_USDC_ADDRESS is invalid");
  }
}

function getPrivateKey(
  name: "ISSUER_PRIVATE_KEY" | "RELAYER_PRIVATE_KEY",
): `0x${string}` {
  const key = process.env[name];
  if (!/^0x[0-9a-fA-F]{64}$/.test(key ?? "")) {
    throw new ChainOperationError(`${name} is not configured with a valid private key`);
  }
  return key as `0x${string}`;
}

function getWalletClient(privateKey: `0x${string}`): WalletClient {
  return createWalletClient({
    account: privateKeyToAccount(privateKey),
    chain: baseSepolia,
    transport: http(RPC_URL),
  });
}

async function withRetry<T>(
  operationName: string,
  operation: () => Promise<T>,
): Promise<T> {
  let lastError: unknown;

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      if (attempt < MAX_RETRIES) {
        await new Promise((resolve) => setTimeout(resolve, 250 * attempt));
      }
    }
  }

  throw new ChainOperationError(
    `${operationName} failed after ${MAX_RETRIES} attempts`,
    { cause: lastError },
  );
}

function parseBaseUnits(amount: bigint | string): bigint {
  if (typeof amount === "string" && !/^\d+$/.test(amount)) {
    throw new ChainOperationError("Amount must be integer base units");
  }
  const parsed = typeof amount === "bigint" ? amount : BigInt(amount);
  if (parsed <= BigInt(0)) {
    throw new ChainOperationError("Amount must be greater than zero");
  }
  return parsed;
}

async function waitForTransaction(txHash: `0x${string}`): Promise<void> {
  const receipt = await publicClient.waitForTransactionReceipt({
    hash: txHash,
  });
  if (receipt.status !== "success") {
    throw new ChainOperationError(
      `Transaction reverted on Base Sepolia: ${txHash}`,
    );
  }
}

export async function getBalance(address: Address): Promise<bigint> {
  let account: Address;
  try {
    account = getAddress(address);
  } catch {
    throw new ChainOperationError("Invalid wallet address");
  }

  return withRetry("getBalance", () =>
    publicClient.readContract({
      address: getUsdcAddress(),
      abi: mockUsdcArtifact.abi,
      functionName: "balanceOf",
      args: [account],
    }),
  ) as Promise<bigint>;
}

export async function mintTo(
  address: Address,
  amount: bigint | string,
  reserveRef: string,
): Promise<`0x${string}`> {
  const recipient = getAddress(address);
  const baseUnits = parseBaseUnits(amount);
  if (!reserveRef.trim()) {
    throw new ChainOperationError("reserveRef is required");
  }

  const issuer = getWalletClient(getPrivateKey("ISSUER_PRIVATE_KEY"));
  const txHash = await withRetry("mintTo", () =>
    issuer.writeContract({
      address: getUsdcAddress(),
      abi: mockUsdcArtifact.abi,
      functionName: "mint",
      args: [recipient, baseUnits],
      chain: baseSepolia,
      account: issuer.account!,
    }),
  );

  await waitForTransaction(txHash);
  return txHash;
}

async function ensureUserEthBalance(
  address: Address,
  relayer: WalletClient,
): Promise<void> {
  const balance = await withRetry("getUserEthBalance", () =>
    publicClient.getBalance({ address }),
  );

  if (balance >= TRANSFER_FEE_BUFFER_WEI) return;

  await withRetry("topUpUserEth", () =>
    relayer.sendTransaction({
      to: address,
      value: RELAYER_FUND_WEI,
      chain: baseSepolia,
      account: relayer.account!,
    }),
  ).then(waitForTransaction);
}

export async function transferFromUser(
  userId: string,
  to: Address,
  amount: bigint | string,
): Promise<`0x${string}`> {
  const recipient = getAddress(to);
  const baseUnits = parseBaseUnits(amount);
  const userClient = await getUserWalletClient(userId);
  const account = userClient.account;
  if (!account) {
    throw new ChainOperationError("User wallet account is unavailable");
  }

  const relayer = getWalletClient(getPrivateKey("RELAYER_PRIVATE_KEY"));
  await ensureUserEthBalance(account.address, relayer);

  const txHash = await withRetry("transferFromUser", () =>
    userClient.writeContract({
      address: getUsdcAddress(),
      abi: mockUsdcArtifact.abi,
      functionName: "transfer",
      args: [recipient, baseUnits],
      chain: baseSepolia,
      account,
    }),
  );
  await waitForTransaction(txHash);
  return txHash;
}

export async function requestCashoutFromUser(
  userId: string,
  amount: bigint | string,
  bankDetailsHash: `0x${string}`,
): Promise<{ txHash: `0x${string}`; onchainId: bigint }> {
  const baseUnits = parseBaseUnits(amount);
  const vaultAddress = process.env.CASHOUT_VAULT_ADDRESS;
  if (!vaultAddress) {
    throw new ChainOperationError(
      "Cashout vault address is not configured (CASHOUT_VAULT_ADDRESS)",
    );
  }

  let vault: Address;
  try {
    vault = getAddress(vaultAddress);
  } catch {
    throw new ChainOperationError("CASHOUT_VAULT_ADDRESS is invalid");
  }

  const userClient = await getUserWalletClient(userId);
  const account = userClient.account;
  if (!account) {
    throw new ChainOperationError("User wallet account is unavailable");
  }

  const relayer = getWalletClient(getPrivateKey("RELAYER_PRIVATE_KEY"));
  await ensureUserEthBalance(account.address, relayer);

  const balance = await getBalance(account.address);
  if (balance < baseUnits) {
    throw new ChainOperationError("Insufficient mUSDC balance");
  }

  const approveHash = await withRetry("approveCashout", () =>
    userClient.writeContract({
      address: getUsdcAddress(),
      abi: mockUsdcArtifact.abi,
      functionName: "approve",
      args: [vault, baseUnits],
      chain: baseSepolia,
      account,
    }),
  );
  await waitForTransaction(approveHash);

  const txHash = await withRetry("requestCashout", () =>
    userClient.writeContract({
      address: vault,
      abi: cashoutVaultArtifact.abi,
      functionName: "requestCashout",
      args: [baseUnits, bankDetailsHash],
      chain: baseSepolia,
      account,
    }),
  );
  await waitForTransaction(txHash);

  const log = await publicClient.getContractEvents({
    address: vault,
    abi: cashoutVaultArtifact.abi,
    eventName: "CashoutRequested",
    fromBlock: "earliest",
  }).then((events) =>
    events
      .filter((event) =>
        (event as unknown as { transactionHash: `0x${string}` })
          .transactionHash === txHash
      )
      .at(-1),
  );
  if (!log) {
    throw new ChainOperationError(
      "CashoutRequested event not found after request",
    );
  }

  return {
    txHash,
    onchainId: (
      log as unknown as { args: { id: bigint } }
    ).args.id,
  };
}

export async function encodeMockUsdcTransfer(
  to: Address,
  amount: bigint | string,
): Promise<`0x${string}`> {
  return encodeFunctionData({
    abi: mockUsdcArtifact.abi,
    functionName: "transfer",
    args: [getAddress(to), parseBaseUnits(amount)],
  });
}

export const chainDefaults = {
  chain: baseSepolia,
  rpcUrl: RPC_URL,
  feeBuffer: formatEther(TRANSFER_FEE_BUFFER_WEI),
};
