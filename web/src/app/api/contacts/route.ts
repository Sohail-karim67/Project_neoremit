import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { getSessionUserId } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const contactSchema = z.object({
  recipient: z.string().trim().min(1).max(255),
  displayName: z.string().trim().min(1).max(80),
});

export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const contacts = await prisma.contact.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json({ contacts });
}

export async function POST(request: NextRequest) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = contactSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid contact" }, { status: 400 });
  }
  const recipient = parsed.data.recipient.trim();
  const contact = await prisma.contact.upsert({
    where: { userId_recipient: { userId, recipient } },
    create: { userId, recipient, displayName: parsed.data.displayName },
    update: { displayName: parsed.data.displayName },
  });
  return NextResponse.json({ contact }, { status: 201 });
}
