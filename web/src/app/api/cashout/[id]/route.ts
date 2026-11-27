import { NextRequest, NextResponse } from "next/server";

import { getSessionUserId } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const cashout = await prisma.cashout.findFirst({
    where: { id, userId },
  });
  if (!cashout) {
    return NextResponse.json(
      { error: "Cashout not found" },
      { status: 404 },
    );
  }

  return NextResponse.json({
    id: cashout.id,
    onchainId: cashout.onchainId,
    bankName: cashout.bankName,
    accountNumberMasked: cashout.accountNumberMasked,
    status: cashout.status,
    createdAt: cashout.createdAt,
    completedAt: cashout.completedAt,
  });
}
