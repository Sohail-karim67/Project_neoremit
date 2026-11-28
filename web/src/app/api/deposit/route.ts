import { NextRequest, NextResponse } from "next/server";

import { getSessionUserId } from "@/lib/auth";
import { creditUserWallet } from "@/lib/chain";
import { formatMinorUnits, quoteDeposit, type FiatCurrency } from "@/lib/fx";
import { getExplorerTxUrl } from "@/lib/network";
import { prisma } from "@/lib/prisma";
import { isAvalancheFuji } from "@/lib/network";

type DepositBody = {
  amount?: unknown;
  currency?: unknown;
  senderLabel?: unknown;
};

export async function POST(request: NextRequest) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await request.json()) as DepositBody;
    const currency =
      typeof body.currency === "string"
        ? body.currency.trim().toUpperCase()
        : "USD";
    const senderLabel =
      typeof body.senderLabel === "string"
        ? body.senderLabel.trim()
        : "";

    if (currency !== "USD" && currency !== "PKR") {
      return NextResponse.json(
        { error: "Currency must be USD or PKR" },
        { status: 400 },
      );
    }
    if (!senderLabel) {
      return NextResponse.json(
        { error: "senderLabel is required" },
        { status: 400 },
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { walletAddress: true },
    });
    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const quote = await quoteDeposit(
      body.amount,
      currency as FiatCurrency,
    );
    const reserveRef = `BANK_DEPOSIT:${senderLabel}:${crypto.randomUUID()}`;
    const canIssueOnLocalChain =
      Boolean(process.env.MOCK_USDC_ADDRESS) &&
      /^0x[0-9a-fA-F]{64}$/.test(process.env.ISSUER_PRIVATE_KEY ?? "");
    const txHash = isAvalancheFuji || canIssueOnLocalChain
      ? await creditUserWallet(
          user.walletAddress as `0x${string}`,
          quote.netUsdcBaseUnits,
        )
      : null;

    await prisma.$transaction([
      prisma.transaction.create({
        data: {
          userId,
          type: "DEPOSIT",
          amount: quote.netUsdcBaseUnits.toString(),
          fiatAmount: formatMinorUnits(quote.grossFiatMinor),
          fiatCurrency: currency,
          fxRate: quote.fxRate,
          feeAmount: (
            quote.feeUsdMinor *
            BigInt(10000)
          ).toString(),
          txHash,
          status: "COMPLETED",
        },
      }),
      prisma.reserveEntry.create({
        data: {
          delta: quote.netUsdcBaseUnits.toString(),
          reason: reserveRef,
        },
      }),
    ]);

    return NextResponse.json(
      {
        txHash,
        explorerUrl: txHash ? getExplorerTxUrl(txHash) : null,
        amount: quote.netUsdcBaseUnits.toString(),
        fiatAmount: formatMinorUnits(quote.grossFiatMinor),
        fiatCurrency: currency,
        fxRate: quote.fxRate,
        feeAmount: (quote.feeUsdMinor * BigInt(10000)).toString(),
        senderLabel,
        fxSource: quote.source,
      },
      { status: 201 },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Deposit failed";
    console.error("Deposit failed", error);
    return NextResponse.json(
      { error: message },
      { status: 500 },
    );
  }
}
