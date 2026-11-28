import { NextRequest, NextResponse } from "next/server";

import { getSessionUserId } from "@/lib/auth";
import { getTransactionReceiptStatus } from "@/lib/chain";
import { prisma } from "@/lib/prisma";
import { getExplorerTxUrl } from "@/lib/network";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await context.params;
  const transaction = await prisma.transaction.findFirst({
    where: { id, userId },
    include: { counterparty: { select: { id: true, name: true, email: true } } },
  });
  if (!transaction) return NextResponse.json({ error: "Transaction not found" }, { status: 404 });

  if (transaction.type === "TRANSFER_OUT" && transaction.status === "PENDING" && transaction.txHash) {
    const status = await getTransactionReceiptStatus(transaction.txHash as `0x${string}`);
    if (status !== "PENDING") {
      const updated = await prisma.$transaction(async (database) => {
        const claimed = await database.transaction.updateMany({
          where: { id, userId, status: "PENDING" },
          data: { status },
        });
        if (claimed.count === 1 && status === "COMPLETED" && transaction.counterpartyId) {
          await database.transaction.create({
            data: {
              userId: transaction.counterpartyId,
              type: "TRANSFER_IN",
              amount: transaction.amount,
              fiatAmount: transaction.fiatAmount,
              fiatCurrency: transaction.fiatCurrency,
              fxRate: transaction.fxRate,
              feeAmount: transaction.feeAmount,
              status: "COMPLETED",
              txHash: transaction.txHash,
              counterpartyId: userId,
            },
          });
          await database.notification.create({
            data: {
              userId: transaction.counterpartyId,
              category: "TRANSFER_RECEIVED",
              title: "Money received",
              message: "You received a transfer.",
              href: "/insights",
            },
          });
        }
        return database.transaction.findUniqueOrThrow({
          where: { id },
          include: { counterparty: { select: { id: true, name: true, email: true } } },
        });
      });
      return NextResponse.json({
        ...updated,
        explorerUrl: updated.txHash ? getExplorerTxUrl(updated.txHash) : null,
      });
    }
  }

  return NextResponse.json({
    ...transaction,
    explorerUrl: transaction.txHash ? getExplorerTxUrl(transaction.txHash) : null,
  });
}
