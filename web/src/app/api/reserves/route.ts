import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { getBalance, getTreasuryAddress } from "@/lib/chain";
import { isAvalancheFuji } from "@/lib/network";
import { getAddress } from "viem";
import { getConfiguredContractAddress } from "@/lib/contract-address";

function getEntryType(reason: string): string {
  if (reason.startsWith("BANK_DEPOSIT:")) return "Demo deposit";
  if (reason.startsWith("INVOICE_PAYMENT:")) return "Payment link";
  if (reason.startsWith("CASHOUT_COMPLETED:")) return "Cash-out completed";
  return "Reserve adjustment";
}

export async function GET() {
  try {
    const [entries, users] = await Promise.all([
      prisma.reserveEntry.findMany({ orderBy: { createdAt: "desc" } }),
      prisma.user.findMany({ select: { walletAddress: true } }),
    ]);
    let totalHeldByUsers: bigint;
    let totalReserves: bigint;
    let source: "onchain" | "ledger";

    if (isAvalancheFuji) {
      const userBalances = await Promise.all(users.map((user) => getBalance(getAddress(user.walletAddress))));
      totalHeldByUsers = userBalances.reduce((sum, balance) => sum + balance, BigInt(0));
      const vaultAddress = getConfiguredContractAddress(
        process.env.CASHOUT_VAULT_ADDRESS,
      );
      const treasuryAddresses = [
        getTreasuryAddress(),
        vaultAddress,
      ];
      const uniqueTreasuryAddresses = Array.from(
        new Map(
          treasuryAddresses.map((address) => [
            address.toLowerCase(),
            address,
          ]),
        ).values(),
      );
      const treasuryBalances = await Promise.all(uniqueTreasuryAddresses.map((address) => getBalance(getAddress(address))));
      totalReserves = totalHeldByUsers + treasuryBalances.reduce((sum, balance) => sum + balance, BigInt(0));
      source = "onchain";
    } else {
      const transactions = await prisma.transaction.findMany({
        where: { status: "COMPLETED" },
        select: { userId: true, type: true, amount: true },
        orderBy: { createdAt: "asc" },
      });
      const balances = new Map<string, bigint>();
      for (const transaction of transactions) {
        const current = balances.get(transaction.userId) ?? BigInt(0);
        const amount = BigInt(transaction.amount);
        const next = transaction.type === "DEPOSIT" || transaction.type === "TRANSFER_IN"
          ? current + amount
          : transaction.type === "TRANSFER_OUT" || transaction.type === "CASHOUT"
            ? current - amount
            : current;
        balances.set(transaction.userId, next > BigInt(0) ? next : BigInt(0));
      }
      totalHeldByUsers = Array.from(balances.values()).reduce((sum, balance) => sum + balance, BigInt(0));
      totalReserves = entries.reduce((sum, entry) => sum + BigInt(entry.delta), BigInt(0));
      source = "ledger";
    }

    const backingRatioTenths = totalHeldByUsers > BigInt(0)
      ? totalReserves * BigInt(1000) / totalHeldByUsers
      : null;
    return NextResponse.json({
      totalReserves: totalReserves.toString(),
      totalHeldByUsers: totalHeldByUsers.toString(),
      source,
      backingPercent: backingRatioTenths === null
        ? null
        : `${backingRatioTenths / BigInt(10)}.${backingRatioTenths % BigInt(10)}%`,
      entries: entries.map((entry) => ({
        id: entry.id,
        delta: entry.delta,
        type: getEntryType(entry.reason),
        reference: `****${entry.reason.slice(-4)}`,
        createdAt: entry.createdAt,
      })),
    });
  } catch (error) {
    console.error("Reserve totals could not be calculated", error);
    return NextResponse.json({ error: "Reserve totals are temporarily unavailable" }, { status: 502 });
  }
}
