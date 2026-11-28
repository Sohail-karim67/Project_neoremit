import { NextRequest, NextResponse } from "next/server";

import { creditUserWallet } from "@/lib/chain";
import { formatMinorUnits, quoteDeposit } from "@/lib/fx";
import { getExplorerTxUrl } from "@/lib/network";
import { prisma } from "@/lib/prisma";
import { isAvalancheFuji } from "@/lib/network";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  let claimedInvoiceId: string | null = null;
  let paymentProcessed = false;

  try {
    const { id } = await context.params;
    const body = (await request.json()) as {
      paymentMethod?: unknown;
    };
    const paymentMethod =
      typeof body.paymentMethod === "string"
        ? body.paymentMethod
        : "simulated_bank";
    if (!["simulated_card", "simulated_bank"].includes(paymentMethod)) {
      return NextResponse.json(
        { error: "Invalid simulated payment method" },
        { status: 400 },
      );
    }

    const invoice = await prisma.invoice.findUnique({
      where: { id },
      include: {
        owner: {
          select: { walletAddress: true },
        },
      },
    });
    if (!invoice) {
      return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
    }
    if (invoice.status === "PAID") {
      return NextResponse.json(
        { error: "Invoice has already been paid", invoice },
        { status: 409 },
      );
    }

    const baseUnits = BigInt(invoice.amount);
    const usdMinor = baseUnits / BigInt(10000);
    const remainder = baseUnits % BigInt(10000);
    if (remainder !== BigInt(0)) {
      return NextResponse.json(
        { error: "Invalid invoice amount" },
        { status: 400 },
      );
    }
    const whole = usdMinor / BigInt(100);
    const cents = (usdMinor % BigInt(100)).toString().padStart(2, "0");
    const quote = await quoteDeposit(`${whole}.${cents}`, "USD");
    const reserveRef = `INVOICE_PAYMENT:${invoice.id}:${crypto.randomUUID()}`;

    const claim = await prisma.invoice.updateMany({
      where: { id: invoice.id, status: "PENDING" },
      data: { status: "PAID", paidAt: new Date() },
    });
    if (claim.count !== 1) {
      return NextResponse.json(
        { error: "Invoice has already been paid or is being processed" },
        { status: 409 },
      );
    }
    claimedInvoiceId = invoice.id;

    const canIssueOnLocalChain =
      Boolean(process.env.MOCK_USDC_ADDRESS) &&
      /^0x[0-9a-fA-F]{64}$/.test(process.env.ISSUER_PRIVATE_KEY ?? "");
    const txHash = isAvalancheFuji || canIssueOnLocalChain
      ? await creditUserWallet(
          invoice.owner.walletAddress as `0x${string}`,
          quote.netUsdcBaseUnits,
        )
      : null;
    paymentProcessed = true;

    await prisma.$transaction([
      prisma.invoice.update({
        where: { id: invoice.id },
        data: {
          status: "PAID",
          txHash,
          paidAt: new Date(),
        },
      }),
      prisma.transaction.create({
        data: {
          userId: invoice.ownerId,
          type: "DEPOSIT",
          amount: quote.netUsdcBaseUnits.toString(),
          fiatAmount: formatMinorUnits(quote.grossFiatMinor),
          fiatCurrency: "USD",
          fxRate: quote.fxRate,
          feeAmount: (
            quote.feeUsdMinor * BigInt(10000)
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

    return NextResponse.json({
      invoice: {
        id: invoice.id,
        status: "PAID",
        txHash,
      },
      explorerUrl: txHash ? getExplorerTxUrl(txHash) : null,
    });
  } catch (error) {
    if (claimedInvoiceId && !paymentProcessed) {
      try {
        await prisma.invoice.updateMany({
          where: {
            id: claimedInvoiceId,
            status: "PAID",
            txHash: null,
          },
          data: { status: "PENDING", paidAt: null },
        });
      } catch (resetError) {
        console.error("Could not release invoice payment claim", resetError);
      }
    }
    console.error("Public invoice payment failed", error);
    return NextResponse.json(
      { error: "Payment could not be completed. Please try again later." },
      { status: 500 },
    );
  }
}
