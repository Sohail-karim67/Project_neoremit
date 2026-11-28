import { NextRequest, NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { getExplorerTxUrl } from "@/lib/network";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const invoice = await prisma.invoice.findUnique({
    where: { id },
    include: {
      owner: {
        select: { name: true },
      },
    },
  });
  if (!invoice) {
    return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
  }

  return NextResponse.json({
    invoice: {
      id: invoice.id,
      amount: invoice.amount,
      description: invoice.description,
      status: invoice.status,
      createdAt: invoice.createdAt,
      paidAt: invoice.paidAt,
      txHash: invoice.txHash,
      explorerUrl: invoice.txHash ? getExplorerTxUrl(invoice.txHash) : null,
      ownerName: invoice.owner.name,
    },
  });
}
