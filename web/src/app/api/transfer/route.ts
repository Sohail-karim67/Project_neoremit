import { NextRequest, NextResponse } from "next/server";
import { getAddress, isAddress } from "viem";

import { getSessionUserId } from "@/lib/auth";
import { getBalance, transferFromUser } from "@/lib/chain";
import { prisma } from "@/lib/prisma";
import { transferSchema } from "@/lib/validation";

type TransferBody = {
  recipient?: unknown;
  amount?: unknown;
};

function parseAmount(amount: unknown): bigint {
  if (typeof amount !== "string" && typeof amount !== "number") {
    throw new Error("Amount is required");
  }

  const value =
    typeof amount === "number" ? amount.toString() : amount.trim();

  if (/^\d+$/.test(value)) {
    const baseUnits = BigInt(value);
    if (baseUnits <= BigInt(0)) throw new Error("Amount must be greater than zero");
    return baseUnits;
  }

  if (!/^\d+(?:\.\d{1,6})?$/.test(value)) {
    throw new Error("Amount must contain at most 6 decimal places");
  }

  const [whole, fraction = ""] = value.split(".");
  const baseUnits =
    BigInt(whole) * BigInt(1000000) +
    BigInt(fraction.padEnd(6, "0"));
  if (baseUnits <= BigInt(0)) throw new Error("Amount must be greater than zero");
  return baseUnits;
}

async function enforceActiveRules(
  userId: string,
  amount: bigint,
): Promise<void> {
  const rules = await prisma.rule.findMany({
    where: { userId, active: true },
  });
  const now = new Date();
  const utcStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );

  for (const rule of rules) {
    let config: Record<string, unknown>;
    try {
      config = JSON.parse(rule.config) as Record<string, unknown>;
    } catch {
      throw new Error("An active rule has invalid configuration");
    }

    if (rule.type === "DAILY_LIMIT") {
      const rawLimit =
        config.limit ?? config.limitAmount ?? config.dailyLimit;
      if (typeof rawLimit !== "string" && typeof rawLimit !== "number") {
        throw new Error("Daily limit rule has no valid limit");
      }
      const limit = BigInt(String(rawLimit));
      if (limit <= BigInt(0)) {
        throw new Error("Daily limit rule is invalid");
      }

      let total = BigInt(0);
      const matching = await prisma.transaction.findMany({
        where: {
          userId,
          type: "TRANSFER_OUT",
          createdAt: { gte: utcStart },
          status: "COMPLETED",
        },
        select: { amount: true },
      });
      for (const transaction of matching) {
        total += BigInt(transaction.amount);
      }
      if (total + amount > limit) {
        throw new Error("Transfer exceeds your active daily limit");
      }
    }

    if (rule.type === "SCHEDULED") {
      const startHour =
        typeof config.startHour === "number" ? config.startHour : null;
      const endHour =
        typeof config.endHour === "number" ? config.endHour : null;
      const enabled =
        typeof config.enabled === "boolean" ? config.enabled : true;

      if (!enabled) continue;
      if (startHour !== null && endHour !== null) {
        const hour = now.getUTCHours();
        const outsideWindow =
          startHour <= endHour
            ? hour < startHour || hour >= endHour
            : hour < startHour && hour >= endHour;
        if (outsideWindow) {
          throw new Error("Transfer is outside the active scheduled window");
        }
      }

      if (Array.isArray(config.allowedDays)) {
        const allowedDays = config.allowedDays.filter(
          (day): day is number => typeof day === "number",
        );
        if (!allowedDays.includes(now.getUTCDay())) {
          throw new Error("Transfer is not allowed on this scheduled day");
        }
      }
    }
  }
}

export async function POST(request: NextRequest) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const parsed = transferSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid transfer" },
        { status: 400 },
      );
    }
    const body = parsed.data;
    const recipient =
      typeof body.recipient === "string" ? body.recipient.trim() : "";
    if (!recipient) {
      return NextResponse.json(
        { error: "Recipient email or wallet address is required" },
        { status: 400 },
      );
    }

    const amount = parseAmount(body.amount);
    const sender = await prisma.user.findUnique({
      where: { id: userId },
      select: { walletAddress: true },
    });
    if (!sender) {
      return NextResponse.json({ error: "Sender not found" }, { status: 404 });
    }

    const recipientUser = isAddress(recipient)
      ? await prisma.user.findUnique({
          where: { walletAddress: getAddress(recipient) },
        })
      : await prisma.user.findUnique({
          where: { email: recipient.toLowerCase() },
        });

    if (!recipientUser) {
      return NextResponse.json(
        { error: "Recipient not found" },
        { status: 404 },
      );
    }
    if (recipientUser.id === userId) {
      return NextResponse.json(
        { error: "Cannot transfer to your own wallet" },
        { status: 400 },
      );
    }

    await enforceActiveRules(userId, amount);

    const balance = await getBalance(
      getAddress(sender.walletAddress),
    );
    if (balance < amount) {
      return NextResponse.json(
        { error: "Insufficient mUSDC balance" },
        { status: 400 },
      );
    }

    const txHash = await transferFromUser(
      userId,
      getAddress(recipientUser.walletAddress),
      amount,
    );

    await prisma.$transaction([
      prisma.transaction.create({
        data: {
          userId,
          type: "TRANSFER_OUT",
          amount: amount.toString(),
          status: "COMPLETED",
          txHash,
          counterpartyId: recipientUser.id,
        },
      }),
      prisma.transaction.create({
        data: {
          userId: recipientUser.id,
          type: "TRANSFER_IN",
          amount: amount.toString(),
          status: "COMPLETED",
          txHash,
          counterpartyId: userId,
        },
      }),
    ]);

    return NextResponse.json(
      {
        txHash,
        amount: amount.toString(),
        recipient: {
          id: recipientUser.id,
          email: recipientUser.email,
          name: recipientUser.name,
          walletAddress: recipientUser.walletAddress,
        },
      },
      { status: 201 },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Transfer failed";
    console.error("Transfer failed", error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
