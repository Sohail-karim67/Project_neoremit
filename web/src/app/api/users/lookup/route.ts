import { NextRequest, NextResponse } from "next/server";
import { getAddress, isAddress } from "viem";
import { z } from "zod";

import { getSessionUserId } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isBasename, resolveBasename } from "@/lib/basenames";

export async function GET(request: NextRequest) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const parsed = z.object({ recipient: z.string().trim().min(1).max(255) }).safeParse({
    recipient:
      request.nextUrl.searchParams.get("recipient") ??
      request.nextUrl.searchParams.get("email"),
  });
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid email" },
      { status: 400 },
    );
  }
  const value = parsed.data.recipient;
  const isWallet = isAddress(value);
  const basename = isBasename(value);
  if (!isWallet && !basename && !z.string().email().safeParse(value).success) {
    return NextResponse.json(
      { error: "Enter an email or wallet address" },
      { status: 400 },
    );
  }
  const resolvedAddress = isWallet ? getAddress(value) : basename ? await resolveBasename(value) : null;
  if (basename && !resolvedAddress) {
    return NextResponse.json({ error: "This recipient name is not supported on the active network" }, { status: 404 });
  }
  const recipient = await prisma.user.findUnique({
    where: resolvedAddress
      ? { walletAddress: resolvedAddress }
      : { email: value.toLowerCase() },
    select: { id: true, name: true, email: true, walletAddress: true },
  });
  if (recipient?.id === userId) {
    return NextResponse.json(
      { error: "You can't send money to yourself" },
      { status: 400 },
    );
  }
  if (!recipient && resolvedAddress) {
    const walletAddress = resolvedAddress;
    return NextResponse.json({
      recipient: {
        id: null,
        name: basename ? value : `Wallet ${walletAddress.slice(0, 6)}…${walletAddress.slice(-4)}`,
        email: null,
        walletAddress,
        external: true,
      },
    });
  }
  if (!recipient) return NextResponse.json({ error: "Recipient not found" }, { status: 404 });
  return NextResponse.json({ recipient: { ...recipient, external: false } });
}
