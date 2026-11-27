import { NextResponse } from "next/server";

import { getSessionUserId } from "@/lib/auth";
import { getBalance } from "@/lib/chain";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { walletAddress: true },
  });
  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }
  try {
    const balance = await getBalance(user.walletAddress as `0x${string}`);
    return NextResponse.json({ balance: balance.toString() });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unable to read balance" },
      { status: 502 },
    );
  }
}
