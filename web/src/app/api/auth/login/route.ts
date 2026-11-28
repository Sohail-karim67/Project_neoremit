import bcrypt from "bcryptjs";
import { NextRequest, NextResponse } from "next/server";

import {
  createSession,
  getSessionCookieName,
  getSessionCookieOptions,
} from "@/lib/auth";
import { recordDevice, setDeviceCookie } from "@/lib/devices";
import { prisma } from "@/lib/prisma";
import { loginSchema } from "@/lib/validation";

type LoginBody = {
  email?: unknown;
  password?: unknown;
};

export async function POST(request: NextRequest) {
  try {
    const parsed = loginSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid login details" },
        { status: 400 },
      );
    }
    const body = parsed.data;
    const email =
      typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password =
      typeof body.password === "string" ? body.password : "";

    if (!email || !password) {
      return NextResponse.json(
        { error: "Email and password are required" },
        { status: 400 },
      );
    }

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      return NextResponse.json(
        { error: "Invalid email or password" },
        { status: 401 },
      );
    }

    const token = await createSession(user.id);
    const device = await recordDevice(user.id, request);
    const response = NextResponse.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        walletAddress: user.walletAddress,
        createdAt: user.createdAt,
      },
    });
    response.cookies.set(
      getSessionCookieName(),
      token,
      getSessionCookieOptions(),
    );
    setDeviceCookie(response, device.fingerprint);
    return response;
  } catch (error) {
    console.error("Login failed", error);
    return NextResponse.json(
      { error: "Login failed" },
      { status: 500 },
    );
  }
}
