import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { getSessionUserId } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const verificationSchema = z.object({
  legalName: z.string().trim().min(2).max(80),
  dateOfBirth: z.string().date(),
  country: z.string().trim().min(2).max(80),
  idType: z.enum(["national_id", "passport"]),
  idPlaceholderConfirmed: z.literal(true),
  selfiePlaceholderConfirmed: z.literal(true),
});

export async function POST(request: NextRequest) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = verificationSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Complete all verification steps" }, { status: 400 });
  }
  const user = await prisma.user.update({
    where: { id: userId },
    data: { kycTier: 1, kycStatus: "VERIFIED" },
    select: { kycTier: true, kycStatus: true },
  });
  return NextResponse.json({ verification: user });
}
