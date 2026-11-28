import { keccak256, toBytes } from "viem";
import { NextRequest, NextResponse } from "next/server";

import { getSessionUserId } from "@/lib/auth";
import { requestCashoutFromUser } from "@/lib/chain";
import { getExplorerTxUrl } from "@/lib/network";
import { prisma } from "@/lib/prisma";
import { cashoutSchema } from "@/lib/validation";

type CashoutBody = {
  amount?: unknown;
  bankName?: unknown;
  accountNumber?: unknown;
  accountTitle?: unknown;
};

function parseAmount(amount: unknown): bigint {
  if (typeof amount !== "string" && typeof amount !== "number") {
    throw new Error("Amount is required");
  }

  const value =
    typeof amount === "number" ? amount.toString() : amount.trim();
  if (/^\d+$/.test(value)) {
    const baseUnits = BigInt(value);
    if (baseUnits <= BigInt(0)) {
      throw new Error("Amount must be greater than zero");
    }
    return baseUnits;
  }
  if (!/^\d+(?:\.\d{1,6})?$/.test(value)) {
    throw new Error("Amount must contain at most 6 decimal places");
  }

  const [whole, fraction = ""] = value.split(".");
  const baseUnits =
    BigInt(whole) * BigInt(1000000) +
    BigInt(fraction.padEnd(6, "0"));
  if (baseUnits <= BigInt(0)) {
    throw new Error("Amount must be greater than zero");
  }
  return baseUnits;
}

function validatePakistanIban(accountNumber: string): void {
  if (!/^PK\d{2}[A-Z]{4}\d{16}$/.test(accountNumber)) {
    throw new Error(
      "Account must be a valid Pakistani IBAN: PK + 2 digits + 4 letters + 16 digits",
    );
  }
}

function maskAccountNumber(accountNumber: string): string {
  return `****${accountNumber.slice(-4)}`;
}

export async function POST(request: NextRequest) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const parsed = cashoutSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid cashout" },
        { status: 400 },
      );
    }
    const body = parsed.data;
    const bankName =
      typeof body.bankName === "string" ? body.bankName.trim() : "";
    const accountNumber =
      typeof body.accountNumber === "string"
        ? body.accountNumber.replace(/\s/g, "").toUpperCase()
        : "";
    const accountTitle =
      typeof body.accountTitle === "string" ? body.accountTitle.trim() : "";

    if (!bankName) {
      return NextResponse.json(
        { error: "Bank name is required" },
        { status: 400 },
      );
    }
    if (!accountTitle) {
      return NextResponse.json(
        { error: "Account title is required" },
        { status: 400 },
      );
    }
    validatePakistanIban(accountNumber);
    const amount = parseAmount(body.amount);

    const bankDetailsHash = keccak256(
      toBytes(
        JSON.stringify({
          bankName,
          accountNumber,
        }),
      ),
    );

    const { txHash, onchainId } = await requestCashoutFromUser(
      userId,
      amount,
      bankDetailsHash,
    );

    const cashout = await prisma.cashout.create({
      data: {
        userId,
        onchainId: onchainId.toString(),
        bankName,
        accountTitle,
        accountNumberMasked: maskAccountNumber(accountNumber),
        requestTxHash: txHash,
        status: "PENDING",
      },
    });
    await prisma.transaction.create({
      data: {
        userId,
        type: "CASHOUT",
        amount: amount.toString(),
        status: "PENDING",
        txHash,
      },
    });

    return NextResponse.json(
      {
        id: cashout.id,
        onchainId: cashout.onchainId,
        status: cashout.status,
        amount: amount.toString(),
        txHash,
        explorerUrl: getExplorerTxUrl(txHash),
      },
      { status: 201 },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Cashout request failed";
    console.error("Cashout request failed", error);
    return NextResponse.json(
      { error: message },
      { status: 400 },
    );
  }
}
