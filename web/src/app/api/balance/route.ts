import { NextResponse } from "next/server";

import { getSessionUserId } from "@/lib/auth";
import { getBalance } from "@/lib/chain";
import { prisma } from "@/lib/prisma";
import { isAvalancheFuji } from "@/lib/network";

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
    if (
      !isAvalancheFuji &&
      (!process.env.MOCK_USDC_ADDRESS || !process.env.ISSUER_PRIVATE_KEY)
    ) {
      const transactions = await prisma.transaction.findMany({
        where: {
          userId,
          status: "COMPLETED",
        },
        select: { type: true, amount: true },
      });
      let balance = BigInt(0);
      for (const transaction of transactions) {
        const amount = BigInt(transaction.amount);
        if (
          transaction.type === "DEPOSIT" ||
          transaction.type === "TRANSFER_IN"
        ) {
          balance += amount;
        } else if (
          transaction.type === "TRANSFER_OUT" ||
          transaction.type === "CASHOUT"
        ) {
          balance -= amount;
        }
      }
      if (balance < BigInt(0)) balance = BigInt(0);
      return NextResponse.json({
        balance: balance.toString(),
        source: "simulated",
      });
    }
    const balance = await getBalance(user.walletAddress as `0x${string}`);
    return NextResponse.json({ balance: balance.toString() });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unable to read balance" },
      { status: 502 },
    );
  }
}
