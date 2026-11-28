import "server-only";

import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";

const DEVICE_COOKIE = "neoremit_device";

function getDeviceLabel(userAgent: string): string {
  if (/iphone|ipad/i.test(userAgent)) return "iPhone or iPad";
  if (/android/i.test(userAgent)) return "Android device";
  if (/windows/i.test(userAgent)) return "Windows computer";
  if (/macintosh|mac os/i.test(userAgent)) return "Mac";
  if (/linux/i.test(userAgent)) return "Linux computer";
  return "Web browser";
}

export async function recordDevice(userId: string, request: NextRequest) {
  const existingFingerprint = request.cookies.get(DEVICE_COOKIE)?.value;
  const fingerprint =
    existingFingerprint && /^[0-9a-f-]{36}$/i.test(existingFingerprint)
      ? existingFingerprint
      : randomUUID();
  const userAgent = (request.headers.get("user-agent") ?? "Unknown browser").slice(0, 512);

  await prisma.device.upsert({
    where: { userId_fingerprint: { userId, fingerprint } },
    create: {
      userId,
      fingerprint,
      label: getDeviceLabel(userAgent),
      userAgent,
    },
    update: {
      lastSeenAt: new Date(),
      userAgent,
      label: getDeviceLabel(userAgent),
    },
  });
  return { fingerprint, isNew: !existingFingerprint };
}

export function setDeviceCookie(response: NextResponse, fingerprint: string) {
  response.cookies.set(DEVICE_COOKIE, fingerprint, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
}
