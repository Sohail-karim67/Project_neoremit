import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { getSessionUserId } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { encryptSensitiveValue } from "@/lib/wallet-encryption";

const beneficiarySchema = z.object({
  method: z.enum(["BANK", "JAZZCASH", "EASYPAISA"]),
  title: z.string().trim().min(2).max(80),
  bankName: z.string().trim().min(2).max(80),
  accountNumber: z.string().trim().min(10).max(34),
});

function normalizeAccount(method: string, value: string): string {
  const compact = value.replace(/\s/g, "").toUpperCase();
  if (method === "BANK" && !/^PK\d{2}[A-Z]{4}\d{16}$/.test(compact)) {
    throw new Error("Enter a valid Pakistani IBAN");
  }
  if (method !== "BANK" && !/^\+?92\d{10}$/.test(compact)) {
    throw new Error("Enter a valid +92 mobile number");
  }
  return compact;
}

export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const beneficiaries = await prisma.beneficiary.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      method: true,
      title: true,
      bankName: true,
      accountNumberMasked: true,
      createdAt: true,
    },
  });
  return NextResponse.json({ beneficiaries });
}

export async function POST(request: NextRequest) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = beneficiarySchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid beneficiary" }, { status: 400 });
  }
  try {
    const accountNumber = normalizeAccount(parsed.data.method, parsed.data.accountNumber);
    const beneficiary = await prisma.beneficiary.create({
      data: {
        userId,
        method: parsed.data.method,
        title: parsed.data.title,
        bankName: parsed.data.bankName,
        encryptedAccount: encryptSensitiveValue(accountNumber),
        accountNumberMasked: `****${accountNumber.slice(-4)}`,
      },
      select: {
        id: true,
        method: true,
        title: true,
        bankName: true,
        accountNumberMasked: true,
        createdAt: true,
      },
    });
    return NextResponse.json({ beneficiary }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to save beneficiary" }, { status: 400 });
  }
}
