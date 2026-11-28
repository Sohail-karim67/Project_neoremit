import bcrypt from "bcryptjs";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { getSessionUserId } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const settingsSchema = z.object({
  pin: z.string().regex(/^\d{4,8}$/).optional(),
  twoFactorEnabled: z.boolean().optional(),
}).refine((value) => value.pin !== undefined || value.twoFactorEnabled !== undefined);

export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const [user, devices] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { email: true, name: true, walletAddress: true, createdAt: true, kycTier: true, kycStatus: true, twoFactorEnabled: true, pinHash: true },
    }),
    prisma.device.findMany({
      where: { userId },
      orderBy: { lastSeenAt: "desc" },
      select: { id: true, label: true, userAgent: true, lastSeenAt: true, createdAt: true },
    }),
  ]);
  if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });
  return NextResponse.json({
    user: { ...user, hasPin: Boolean(user.pinHash), pinHash: undefined },
    devices,
  });
}

export async function PATCH(request: NextRequest) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = settingsSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Invalid settings" }, { status: 400 });
  const data: { pinHash?: string; twoFactorEnabled?: boolean } = {};
  if (parsed.data.pin) data.pinHash = await bcrypt.hash(parsed.data.pin, 12);
  if (parsed.data.twoFactorEnabled !== undefined) data.twoFactorEnabled = parsed.data.twoFactorEnabled;
  const user = await prisma.user.update({
    where: { id: userId },
    data,
    select: { twoFactorEnabled: true },
  });
  return NextResponse.json({ settings: { ...user, hasPin: Boolean(data.pinHash) } });
}
