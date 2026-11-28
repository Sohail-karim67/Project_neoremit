import { keccak256, toBytes } from "viem";
import { NextRequest, NextResponse } from "next/server";

import { getSessionUserId } from "@/lib/auth";
import { requestCashoutFromUser } from "@/lib/chain";
import { getExplorerTxUrl } from "@/lib/network";
import { enforceUserLimits } from "@/lib/limits";
import { prisma } from "@/lib/prisma";
import { decryptSensitiveValue } from "@/lib/wallet-encryption";
import { quoteDeposit } from "@/lib/fx";
import { isAvalancheFuji } from "@/lib/network";
import { z } from "zod";

const cashoutSchema = z.object({
  amount: z.union([z.string(), z.number()]),
  method: z.enum(["BANK", "JAZZCASH", "EASYPAISA"]).default("BANK"),
  bankName: z.string().trim().max(80).optional(),
  bankCode: z.string().trim().length(4).optional(),
  accountNumber: z.string().trim().max(34).optional(),
  accountTitle: z.string().trim().min(2).max(80).optional(),
  beneficiaryId: z.string().optional(),
});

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
    let bankName = body.bankName?.trim() ?? "";
    let accountNumber = body.accountNumber?.replace(/\s/g, "").toUpperCase() ?? "";
    let accountTitle = body.accountTitle?.trim() ?? "";
    let method = body.method;
    if (!bankName && method !== "BANK") {
      bankName = method === "JAZZCASH" ? "JazzCash" : "Easypaisa";
    }

    if (body.beneficiaryId) {
      const beneficiary = await prisma.beneficiary.findFirst({
        where: { id: body.beneficiaryId, userId },
      });
      if (!beneficiary) {
        return NextResponse.json({ error: "Beneficiary not found" }, { status: 404 });
      }
      method = beneficiary.method as typeof method;
      bankName = beneficiary.bankName;
      accountTitle = beneficiary.title;
      accountNumber = decryptSensitiveValue(beneficiary.encryptedAccount);
    }

    if (!bankName || !accountTitle) {
      return NextResponse.json({ error: "Choose a payout method and provide the account title" }, { status: 400 });
    }
    if (method === "BANK") {
      validatePakistanIban(accountNumber);
      if (body.bankCode && accountNumber.slice(4, 8) !== body.bankCode) {
        return NextResponse.json({ error: "The IBAN bank code does not match the selected bank" }, { status: 400 });
      }
    } else if (!/^\+?92\d{10}$/.test(accountNumber)) {
      return NextResponse.json({ error: "Enter a valid +92 mobile number" }, { status: 400 });
    }
    const amount = parseAmount(body.amount);
    const limitWarnings = await enforceUserLimits(userId, amount);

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
        method,
        requestTxHash: txHash,
        status: isAvalancheFuji ? "SENT_ON_FUJI" : "PENDING",
      },
    });
    const quote = await quoteDeposit("1", "USD");
    const pkrAmount = amount * BigInt(quote.fxRate);
    const transaction = await prisma.transaction.create({
      data: {
        userId,
        type: "CASHOUT",
        amount: amount.toString(),
        counterpartyLabel: accountTitle,
        fiatAmount: (pkrAmount / BigInt(1000000)).toString(),
        fiatCurrency: "PKR",
        fxRate: quote.fxRate,
        feeAmount: BigInt(1000000).toString(),
        status: "PENDING",
        txHash,
      },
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
    await prisma.notification.create({
      data: {
        userId,
        category: "CASHOUT_UPDATE",
        title: "Cashout requested",
        message: "Your payout request was submitted and is being processed.",
        href: "/cashout",
      },
    });

    return NextResponse.json(
      {
        id: cashout.id,
        onchainId: cashout.onchainId,
        status: cashout.status,
        amount: amount.toString(),
        transactionId: transaction.id,
        method,
        txHash,
        explorerUrl: getExplorerTxUrl(txHash),
      },
      { status: 201 },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Cashout request failed";
    console.error("Cashout request failed", error);
    const invalidRequest = /required|valid|must|limit|greater than|decimal|IBAN|mobile|bank code|beneficiary/i.test(message);
    return NextResponse.json(
      { error: invalidRequest ? message : "Cashout could not be completed. Please try again." },
      { status: invalidRequest ? 400 : 502 },
    );
  }
}
