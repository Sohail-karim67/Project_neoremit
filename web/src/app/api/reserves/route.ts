import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";

export async function GET() {
  const entries = await prisma.reserveEntry.findMany({
    orderBy: { createdAt: "desc" },
  });
  let total = BigInt(0);
  for (const entry of entries) total += BigInt(entry.delta);
  return NextResponse.json({
    reserveBalance: total.toString(),
    entries,
  });
}
