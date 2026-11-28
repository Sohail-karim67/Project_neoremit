import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { getSessionUserId } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getExplorerTxUrl } from "@/lib/network";

export async function GET(request: NextRequest) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).safeParse(
    request.nextUrl.searchParams.get("month"),
  );
  if (!parsed.success) return NextResponse.json({ error: "month must use YYYY-MM" }, { status: 400 });
  const [year, month] = parsed.data.split("-").map(Number);
  const start = new Date(Date.UTC(year, month - 1, 1));
  const end = new Date(Date.UTC(year, month, 1));
  const transactions = await prisma.transaction.findMany({
    where: { userId, createdAt: { gte: start, lt: end } },
    orderBy: { createdAt: "asc" },
    include: { counterparty: { select: { name: true, email: true } } },
  });
  return NextResponse.json({
    month: parsed.data,
    transactions: transactions.map((item) => ({
      id: item.id,
      type: item.type,
      amount: item.amount,
      feeAmount: item.feeAmount,
      counterpartyLabel: item.counterpartyLabel,
      fiatAmount: item.fiatAmount,
      fiatCurrency: item.fiatCurrency,
      fxRate: item.fxRate,
      status: item.status,
      txHash: item.txHash,
      explorerUrl: item.txHash ? getExplorerTxUrl(item.txHash) : null,
      counterparty: item.counterparty,
      createdAt: item.createdAt,
    })),
  });
}
