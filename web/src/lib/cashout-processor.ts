import "server-only";

import cashoutVaultArtifact from "@/contracts/CashoutVault.json";
import { createPublicClient, createWalletClient, http } from "viem";
import { privateKeyToAccount } from "viem/accounts";

import {
  getConfiguredContractAddress,
} from "@/lib/contract-address";
import { configuredChain, rpcUrl } from "@/lib/network";
import { prisma } from "@/lib/prisma";
import { isAvalancheFuji } from "@/lib/network";

const PROCESS_AFTER_MS = 10_000;

function getCashoutClients() {
  const rawVaultAddress = process.env.CASHOUT_VAULT_ADDRESS;
  const vaultAddress = getConfiguredContractAddress(rawVaultAddress);
  const operatorKey = process.env.OPERATOR_PRIVATE_KEY;
  if (!/^0x[0-9a-fA-F]{64}$/.test(operatorKey ?? "")) {
    throw new Error("OPERATOR_PRIVATE_KEY is not configured with a valid key");
  }

  const account = privateKeyToAccount(operatorKey as `0x${string}`);
  const publicClient = createPublicClient({
    chain: configuredChain,
    transport: http(rpcUrl),
  });
  const operator = createWalletClient({
    account,
    chain: configuredChain,
    transport: http(rpcUrl),
  });
  return { vaultAddress, account, publicClient, operator };
}

async function finalizeCashout(
  cashoutId: string,
  completionTxHash: `0x${string}`,
): Promise<void> {
  const cashout = await prisma.cashout.findUnique({
    where: { id: cashoutId },
  });
  if (!cashout || cashout.status === "COMPLETED") return;

  const transaction = await prisma.transaction.findFirst({
    where: {
      userId: cashout.userId,
      type: "CASHOUT",
      status: "PENDING",
      txHash: cashout.requestTxHash,
    },
    select: { id: true, amount: true },
  });
  if (!transaction) {
    throw new Error("Pending cashout transaction record was not found");
  }

  const reserveReason = `CASHOUT_COMPLETED:${cashout.onchainId}`;
  await prisma.$transaction([
    prisma.cashout.updateMany({
      where: { id: cashout.id, status: { not: "COMPLETED" } },
      data: {
        status: "COMPLETED",
        completionTxHash,
        completedAt: new Date(),
      },
    }),
    prisma.transaction.updateMany({
      where: { id: transaction.id, status: "PENDING" },
      data: { status: "COMPLETED" },
    }),
    prisma.reserveEntry.upsert({
      where: { reason: reserveReason },
      create: {
        delta: (-BigInt(transaction.amount)).toString(),
        reason: reserveReason,
      },
      update: {},
    }),
    prisma.notification.create({
      data: {
        userId: cashout.userId,
        category: "CASHOUT_UPDATE",
        title: "Cashout paid",
        message: "Your simulated PKR payout has been marked paid.",
        href: "/cashout",
      },
    }),
  ]);
}

export async function processCashoutIfDue(
  cashoutId: string,
  userId: string,
): Promise<void> {
  let cashout = await prisma.cashout.findFirst({
    where: { id: cashoutId, userId },
  });
  if (!cashout || cashout.status === "COMPLETED") return;

  const dueAt = new Date(cashout.createdAt.getTime() + PROCESS_AFTER_MS);
  if (isAvalancheFuji) {
    if (cashout.status !== "SENT_ON_FUJI" || dueAt > new Date()) return;
    await finalizeCashout(cashout.id, cashout.requestTxHash as `0x${string}`);
    return;
  }
  if (cashout.status === "PENDING" && dueAt > new Date()) return;
  const clients = getCashoutClients();

  let claimedThisRequest = false;
  if (cashout.status === "PENDING") {
    const claimed = await prisma.cashout.updateMany({
      where: {
        id: cashout.id,
        userId,
        status: "PENDING",
        createdAt: { lte: dueAt },
      },
      data: { status: "PROCESSING" },
    });
    if (claimed.count !== 1) return;
    cashout = { ...cashout, status: "PROCESSING" };
    claimedThisRequest = true;
  }

  if (cashout.status !== "PROCESSING") return;
  if (!claimedThisRequest && !cashout.completionTxHash) return;

  let completionTxHash = cashout.completionTxHash as `0x${string}` | null;
  if (completionTxHash) {
    const receipt = await clients.publicClient.waitForTransactionReceipt({
      hash: completionTxHash,
    });
    if (receipt.status === "reverted") {
      await prisma.cashout.updateMany({
        where: {
          id: cashout.id,
          status: "PROCESSING",
          completionTxHash,
        },
        data: { status: "PENDING", completionTxHash: null },
      });
      return;
    }
  } else {
    try {
      completionTxHash = await clients.operator.writeContract({
        address: clients.vaultAddress,
        abi: cashoutVaultArtifact.abi,
        functionName: "completeCashout",
        args: [BigInt(cashout.onchainId)],
        chain: configuredChain,
        account: clients.account,
      });
    } catch (error) {
      await prisma.cashout.updateMany({
        where: { id: cashout.id, status: "PROCESSING" },
        data: { status: "PENDING" },
      });
      throw new Error("Unable to submit on-chain cashout completion", {
        cause: error,
      });
    }

    await prisma.cashout.updateMany({
      where: { id: cashout.id, status: "PROCESSING" },
      data: { completionTxHash },
    });

    const receipt = await clients.publicClient.waitForTransactionReceipt({
      hash: completionTxHash,
    });
    if (receipt.status === "reverted") {
      await prisma.cashout.updateMany({
        where: {
          id: cashout.id,
          status: "PROCESSING",
          completionTxHash,
        },
        data: { status: "PENDING", completionTxHash: null },
      });
      throw new Error("On-chain cashout completion reverted");
    }
  }

  await finalizeCashout(cashout.id, completionTxHash);
}
