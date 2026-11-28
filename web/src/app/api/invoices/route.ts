import { NextRequest, NextResponse } from "next/server";

import { getSessionUserId } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getExplorerTxUrl } from "@/lib/network";

function parseUsdAmount(value: unknown): bigint {
  if (typeof value !== "string" && typeof value !== "number") {
    throw new Error("Amount is required");
  }
  const normalized =
    typeof value === "number" ? value.toString() : value.trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) {
    throw new Error("Amount must have at most two decimal places");
  }
  const [whole, fraction = ""] = normalized.split(".");
  const amount =
    BigInt(whole) * BigInt(100) +
    BigInt(fraction.padEnd(2, "0"));
  if (amount <= BigInt(0)) throw new Error("Amount must be greater than zero");
  return amount * BigInt(10000);
}

export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const invoices = await prisma.invoice.findMany({
    where: { ownerId: userId },
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json({
    invoices: invoices.map((invoice) => ({
      ...invoice,
      explorerUrl: invoice.txHash ? getExplorerTxUrl(invoice.txHash) : null,
    })),
  });
}

export async function POST(request: NextRequest) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await request.json()) as {
      amount?: unknown;
      description?: unknown;
    };
    const description =
      typeof body.description === "string" ? body.description.trim() : "";
    if (!description) {
      return NextResponse.json(
        { error: "Description is required" },
        { status: 400 },
      );
    }

    const amount = parseUsdAmount(body.amount);
    const invoice = await prisma.invoice.create({
      data: {
        ownerId: userId,
        amount: amount.toString(),
        description,
      },
    });

    return NextResponse.json(
      {
        invoice,
        shareUrl: `/pay/${invoice.id}`,
      },
      { status: 201 },
    );
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unable to create invoice" },
      { status: 400 },
    );
  }
}
