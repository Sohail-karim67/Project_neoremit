import { NextResponse } from "next/server";

import { getSessionUserId } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { walletAddress: true },
  });
  if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });
  const digits = user.walletAddress.replace(/^0x/, "").slice(-9);
  const accountNumber = (digits.replace(/[a-f]/gi, (letter) => String(parseInt(letter, 16) % 10)).slice(0, 9)).padStart(9, "0");
  return NextResponse.json({
    walletAddress: user.walletAddress,
    bank: { accountNumber, routingNumber: "021000021", bankName: "NeoRemit Demo Bank" },
    simulated: true,
  });
}
