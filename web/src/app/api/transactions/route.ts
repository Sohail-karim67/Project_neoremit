import { NextResponse } from "next/server";

import { getSessionUserId } from "@/lib/auth";
import { getExplorerTxUrl } from "@/lib/network";
import { prisma } from "@/lib/prisma";

function formatUsdc(baseUnits: string): string {
  try {
    const amount = BigInt(baseUnits);
    const negative = amount < BigInt(0);
    const absolute = negative ? -amount : amount;
    const whole = absolute / BigInt(1000000);
    const fraction = (absolute % BigInt(1000000))
      .toString()
      .padStart(6, "0")
      .replace(/0+$/, "");
    return `${negative ? "-" : ""}${whole.toString()}${fraction ? `.${fraction}` : ""}`;
  } catch {
    return baseUnits;
  }
}

export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const transactions = await prisma.transaction.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    include: {
      counterparty: {
        select: {
          id: true,
          name: true,
          email: true,
          walletAddress: true,
        },
      },
    },
  });

  return NextResponse.json({
    transactions: transactions.map((transaction) => ({
      id: transaction.id,
      type: transaction.type,
      amount: transaction.amount,
      formattedAmount: formatUsdc(transaction.amount),
      fiatAmount: transaction.fiatAmount,
      fiatCurrency: transaction.fiatCurrency,
      fxRate: transaction.fxRate,
      feeAmount: transaction.feeAmount,
      counterpartyLabel: transaction.counterpartyLabel,
      formattedFeeAmount:
        transaction.feeAmount === null
          ? null
          : formatUsdc(transaction.feeAmount),
      txHash: transaction.txHash,
      explorerUrl: transaction.txHash
        ? getExplorerTxUrl(transaction.txHash)
        : null,
      status: transaction.status,
      counterparty: transaction.counterparty,
      createdAt: transaction.createdAt,
    })),
  });
}
