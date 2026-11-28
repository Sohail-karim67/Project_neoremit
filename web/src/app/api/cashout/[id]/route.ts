import { NextRequest, NextResponse } from "next/server";

import { getSessionUserId } from "@/lib/auth";
import { processCashoutIfDue } from "@/lib/cashout-processor";
import { prisma } from "@/lib/prisma";
import { getExplorerTxUrl } from "@/lib/network";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  let cashout = await prisma.cashout.findFirst({
    where: { id, userId },
  });
  if (!cashout) {
    return NextResponse.json(
      { error: "Cashout not found" },
      { status: 404 },
    );
  }

  try {
    await processCashoutIfDue(cashout.id, userId);
  } catch (error) {
    console.error("Cashout processing failed", error);
    return NextResponse.json(
      { error: "Cashout processing is temporarily unavailable" },
      { status: 502 },
    );
  }
  cashout = await prisma.cashout.findUniqueOrThrow({ where: { id } });

  return NextResponse.json({
    id: cashout.id,
    onchainId: cashout.onchainId,
    bankName: cashout.bankName,
    method: cashout.method,
    accountNumberMasked: cashout.accountNumberMasked,
    status: cashout.status,
    requestTxHash: cashout.requestTxHash,
    completionTxHash: cashout.completionTxHash,
    explorerUrl: getExplorerTxUrl(cashout.completionTxHash ?? cashout.requestTxHash),
    createdAt: cashout.createdAt,
    completedAt: cashout.completedAt,
  });
}
