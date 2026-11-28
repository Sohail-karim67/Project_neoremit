import bcrypt from "bcryptjs";
import { NextRequest, NextResponse } from "next/server";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";

import {
  createSession,
  getSessionCookieName,
  getSessionCookieOptions,
} from "@/lib/auth";
import { recordDevice, setDeviceCookie } from "@/lib/devices";
import { prisma } from "@/lib/prisma";
import { encryptPrivateKey } from "@/lib/wallet-encryption";
import { registerSchema } from "@/lib/validation";

type RegisterBody = {
  email?: unknown;
  name?: unknown;
  password?: unknown;
};

export async function POST(request: NextRequest) {
  try {
    const parsed = registerSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid registration details" },
        { status: 400 },
      );
    }
    const body = parsed.data;
    const email =
      typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const password =
      typeof body.password === "string" ? body.password : "";

    if (!email || !name || password.length < 8) {
      return NextResponse.json(
        { error: "Email, name, and a password of at least 8 characters are required" },
        { status: 400 },
      );
    }

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return NextResponse.json(
        { error: "Email is already registered" },
        { status: 409 },
      );
    }

    const privateKey = generatePrivateKey();
    const account = privateKeyToAccount(privateKey);
    const passwordHash = await bcrypt.hash(password, 12);

    const user = await prisma.user.create({
      data: {
        email,
        name,
        passwordHash,
        walletAddress: account.address,
        encryptedPrivateKey: encryptPrivateKey(privateKey),
      },
    });

    const token = await createSession(user.id);
    const device = await recordDevice(user.id, request);
    const response = NextResponse.json(
      {
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          walletAddress: user.walletAddress,
          createdAt: user.createdAt,
        },
      },
      { status: 201 },
    );
    response.cookies.set(
      getSessionCookieName(),
      token,
      getSessionCookieOptions(),
    );
    setDeviceCookie(response, device.fingerprint);
    return response;
  } catch (error) {
    console.error("Registration failed", error);
    return NextResponse.json(
      { error: "Registration failed" },
      { status: 500 },
    );
  }
}
