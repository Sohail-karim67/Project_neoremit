import { NextRequest, NextResponse } from "next/server";

import { getSessionUserId } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await context.params;
  const result = await prisma.beneficiary.deleteMany({ where: { id, userId } });
  if (!result.count) return NextResponse.json({ error: "Beneficiary not found" }, { status: 404 });
  return NextResponse.json({ success: true });
}
