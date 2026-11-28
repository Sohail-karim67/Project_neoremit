import { NextRequest, NextResponse } from "next/server";
import { getAddress, isAddress } from "viem";

import { getSessionUserId } from "@/lib/auth";
import { getBalance, submitTransferFromUser } from "@/lib/chain";
import { prisma } from "@/lib/prisma";
import { enforceUserLimits } from "@/lib/limits";
import { transferSchema } from "@/lib/validation";
import { getExplorerTxUrl } from "@/lib/network";
import { isBasename, resolveBasename } from "@/lib/basenames";
import { estimateFees } from "@/lib/fees";
import { quoteDeposit } from "@/lib/fx";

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
          status: { in: ["PENDING", "COMPLETED"] },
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

    const resolvedAddress = isAddress(recipient)
      ? getAddress(recipient)
      : isBasename(recipient)
        ? await resolveBasename(recipient)
        : null;
    if (isBasename(recipient) && !resolvedAddress) {
      return NextResponse.json({ error: "This recipient name is not supported on the active network" }, { status: 400 });
    }
    const recipientUser = resolvedAddress
      ? await prisma.user.findUnique({
          where: { walletAddress: resolvedAddress },
        })
      : await prisma.user.findUnique({
          where: { email: recipient.toLowerCase() },
        });
    const recipientAddress = recipientUser
      ? getAddress(recipientUser.walletAddress)
      : resolvedAddress;
    if (!recipientAddress) {
      return NextResponse.json(
        { error: "Recipient not found" },
        { status: 404 },
      );
    }
    if (recipientUser?.id === userId || recipientAddress.toLowerCase() === sender.walletAddress.toLowerCase()) {
      return NextResponse.json(
        { error: "You can't send money to yourself" },
        { status: 400 },
      );
    }

    await enforceActiveRules(userId, amount);
    const limitWarnings = await enforceUserLimits(userId, amount);
    const fxQuote = await quoteDeposit("1", "USD");
    const feeMinor = estimateFees(amount / BigInt(10000) || BigInt(1)).neoRemitFeeMinor;
    const pkrAmount = amount * BigInt(fxQuote.fxRate) / BigInt(1000000);

    const balance = await getBalance(getAddress(sender.walletAddress));
    if (balance < amount) {
      return NextResponse.json(
        { error: "Insufficient mUSDC balance" },
        { status: 400 },
      );
    }

    const senderTransaction = await prisma.transaction.create({
      data: {
        userId,
        type: "TRANSFER_OUT",
        amount: amount.toString(),
        status: "PENDING",
        counterpartyId: recipientUser?.id ?? null,
        counterpartyLabel: recipientUser?.name ?? recipient,
        fiatAmount: pkrAmount.toString(),
        fiatCurrency: "PKR",
        fxRate: fxQuote.fxRate,
        feeAmount: (feeMinor * BigInt(10000)).toString(),
      },
    });
    let txHash: `0x${string}`;
    try {
      txHash = await submitTransferFromUser(userId, recipientAddress, amount);
      await prisma.transaction.update({
        where: { id: senderTransaction.id },
        data: { txHash },
      });
      if (limitWarnings.dailyNearLimit || limitWarnings.monthlyNearLimit) {
        await prisma.notification.create({
          data: {
            userId,
            category: "LIMIT_WARNING",
            title: "Approaching your transfer limit",
            message: "You are approaching your current KYC tier limit.",
            href: "/settings/limits",
          },
        });
      }
    } catch (error) {
      await prisma.transaction.update({
        where: { id: senderTransaction.id },
        data: { status: "FAILED" },
      });
      throw error;
    }

    return NextResponse.json(
      {
        txHash,
        amount: amount.toString(),
        transactionId: senderTransaction.id,
        explorerUrl: getExplorerTxUrl(txHash),
        status: "PENDING",
        recipient: {
          id: recipientUser?.id ?? null,
          email: recipientUser?.email ?? null,
          name: recipientUser?.name ?? `Wallet ${recipientAddress.slice(0, 6)}…${recipientAddress.slice(-4)}`,
          walletAddress: recipientAddress,
        },
      },
      { status: 201 },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Transfer failed";
    console.error("Transfer failed", error);
    const clientError = /limit|amount|recipient|balance|wallet|rule/i.test(message);
    return NextResponse.json(
      { error: clientError ? message : "Transfer could not be completed. Please try again." },
      { status: clientError ? 400 : 502 },
    );
  }
}
