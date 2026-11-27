import "dotenv/config";
import { createPublicClient, createWalletClient, http } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { baseSepolia } from "viem/chains";

import vaultArtifact from "../../contracts/artifacts/contracts/CashoutVault.sol/CashoutVault.json";
import { prisma } from "../src/lib/prisma";

function getRequiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not configured`);
  return value;
}

async function main(): Promise<void> {
  const vaultAddress = getRequiredEnv("CASHOUT_VAULT_ADDRESS");
  const operatorKey = getRequiredEnv("OPERATOR_PRIVATE_KEY");
  if (!/^0x[0-9a-fA-F]{64}$/.test(operatorKey)) {
    throw new Error("OPERATOR_PRIVATE_KEY is invalid");
  }

  const rpcUrl =
    process.env.NEXT_PUBLIC_BASE_SEPOLIA_RPC ?? "https://sepolia.base.org";
  const publicClient = createPublicClient({
    chain: baseSepolia,
    transport: http(rpcUrl),
  });
  const operator = createWalletClient({
    account: privateKeyToAccount(operatorKey as `0x${string}`),
    chain: baseSepolia,
    transport: http(rpcUrl),
  });

  console.log("Listening for CashoutRequested events...");

  publicClient.watchContractEvent({
    address: vaultAddress as `0x${string}`,
    abi: vaultArtifact.abi,
    eventName: "CashoutRequested",
    onLogs: async (logs) => {
      for (const log of logs) {
        const id = (
          log as unknown as { args: { id: bigint } }
        ).args.id;
        if (typeof id !== "bigint") continue;

        const cashout = await prisma.cashout.findUnique({
          where: { onchainId: id.toString() },
        });
        if (!cashout || cashout.status !== "PENDING") continue;

        const delayMs =
          8_000 + Math.floor(Math.random() * 7_000);
        await new Promise((resolve) => setTimeout(resolve, delayMs));

        try {
          const txHash = await operator.writeContract({
            address: vaultAddress as `0x${string}`,
            abi: vaultArtifact.abi,
            functionName: "completeCashout",
            args: [id],
            chain: baseSepolia,
            account: operator.account!,
          });

          const receipt = await publicClient.waitForTransactionReceipt({
            hash: txHash,
          });
          if (receipt.status !== "success") {
            throw new Error(`Completion transaction reverted: ${txHash}`);
          }

          const transaction = await prisma.transaction.findFirstOrThrow({
            where: {
              txHash: log.transactionHash,
              userId: cashout.userId,
              type: "CASHOUT",
              status: "PENDING",
            },
            select: { amount: true },
          });

          await prisma.$transaction([
            prisma.cashout.update({
              where: { id: cashout.id },
              data: {
                status: "COMPLETED",
                completedAt: new Date(),
              },
            }),
            prisma.transaction.updateMany({
              where: {
                userId: cashout.userId,
                type: "CASHOUT",
                status: "PENDING",
                txHash: log.transactionHash,
              },
              data: {
                status: "COMPLETED",
              },
            }),
            prisma.reserveEntry.create({
              data: {
                delta: (-BigInt(transaction.amount)).toString(),
                reason: `CASHOUT_COMPLETED:${cashout.onchainId}`,
              },
            }),
          ]);

          console.log(`Completed cashout ${id}: ${txHash}`);
        } catch (error) {
          console.error(`Failed to complete cashout ${id}`, error);
        }
      }
    },
    onError: (error) => {
      console.error("CashoutRequested listener error", error);
    },
  });
}

void main();
