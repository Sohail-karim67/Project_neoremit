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

import mockUsdcArtifact from "@/contracts/MockUSDC.json";
import cashoutVaultArtifact from "@/contracts/CashoutVault.json";
import {
  CONTRACTS_NOT_CONFIGURED_MESSAGE,
  getConfiguredContractAddress,
} from "@/lib/contract-address";
import {
  configuredChain,
  isAvalancheFuji,
  rpcUrl,
} from "@/lib/network";
import { getUserWalletClient } from "./wallet-client";

const TRANSFER_FEE_BUFFER_WEI = parseEther("0.0001");
const RELAYER_FUND_WEI = parseEther("0.001");
const MAX_RETRIES = 3;
export const publicClient = createPublicClient({
  chain: configuredChain,
  transport: http(rpcUrl),
});

export class ChainOperationError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "ChainOperationError";
  }
}

function getUsdcAddress(): Address {
  try {
    return getConfiguredContractAddress(process.env.MOCK_USDC_ADDRESS);
  } catch (error) {
    throw new ChainOperationError(CONTRACTS_NOT_CONFIGURED_MESSAGE, {
      cause: error,
    });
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
    chain: configuredChain,
    transport: http(rpcUrl),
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
    timeout: isAvalancheFuji ? 300_000 : 180_000,
  });
  if (receipt.status !== "success") {
    throw new ChainOperationError(
      `Transaction reverted on chain ${configuredChain.id}: ${txHash}`,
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
      chain: configuredChain,
      account: issuer.account!,
    }),
  );

  await waitForTransaction(txHash);
  return txHash;
}

export async function creditUserWallet(
  address: Address,
  amount: bigint | string,
): Promise<`0x${string}`> {
  const recipient = getAddress(address);
  const baseUnits = parseBaseUnits(amount);
  return mintTo(recipient, baseUnits, `DEPOSIT:${crypto.randomUUID()}`);
}

export function getTreasuryAddress(): Address {
  const account = privateKeyToAccount(getPrivateKey("ISSUER_PRIVATE_KEY"));
  return account.address;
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
      chain: configuredChain,
      account: relayer.account!,
    }),
  ).then(waitForTransaction);
}

export async function transferFromUser(
  userId: string,
  to: Address,
  amount: bigint | string,
): Promise<`0x${string}`> {
  const txHash = await submitTransferFromUser(userId, to, amount);
  await waitForTransaction(txHash);
  return txHash;
}

export async function submitTransferFromUser(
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
      chain: configuredChain,
      account,
    }),
  );
  return txHash;
}

export async function getTransactionReceiptStatus(
  txHash: `0x${string}`,
): Promise<"PENDING" | "COMPLETED" | "FAILED"> {
  try {
    const receipt = await publicClient.getTransactionReceipt({ hash: txHash });
    return receipt.status === "success" ? "COMPLETED" : "FAILED";
  } catch (error) {
    if (error instanceof Error && error.name === "TransactionReceiptNotFoundError") {
      return "PENDING";
    }
    throw error;
  }
}

export async function requestCashoutFromUser(
  userId: string,
  amount: bigint | string,
  bankDetailsHash: `0x${string}`,
): Promise<{ txHash: `0x${string}`; onchainId: bigint }> {
  const baseUnits = parseBaseUnits(amount);
  let vault: Address;
  try {
    vault = getConfiguredContractAddress(
      process.env.CASHOUT_VAULT_ADDRESS,
    );
  } catch (error) {
    throw new ChainOperationError(CONTRACTS_NOT_CONFIGURED_MESSAGE, {
      cause: error,
    });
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
      chain: configuredChain,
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
      chain: configuredChain,
      account,
    }),
  );
  await waitForTransaction(txHash);

  const receipt = await publicClient.getTransactionReceipt({ hash: txHash });
  const log = await publicClient.getContractEvents({
    address: vault,
    abi: cashoutVaultArtifact.abi,
    eventName: "CashoutRequested",
    fromBlock: receipt.blockNumber,
    toBlock: receipt.blockNumber,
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
  chain: configuredChain,
  rpcUrl,
  feeBuffer: formatEther(TRANSFER_FEE_BUFFER_WEI),
};
