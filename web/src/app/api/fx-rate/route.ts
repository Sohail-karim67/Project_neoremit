import { NextResponse } from "next/server";

import { quoteDeposit } from "@/lib/fx";

export async function GET() {
  const quote = await quoteDeposit("1", "USD");
  return NextResponse.json({ fxRate: quote.fxRate, source: quote.source });
}
