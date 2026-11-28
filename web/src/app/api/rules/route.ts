import { NextRequest, NextResponse } from "next/server";

import { getSessionUserId } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { runDueScheduledRules } from "@/lib/scheduled-rules";

export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const scheduledRuns = await runDueScheduledRules(userId);
  const rules = await prisma.rule.findMany({
    where: { userId },
    orderBy: { id: "asc" },
  });
  return NextResponse.json({ rules, scheduledRuns });
}

export async function POST(request: NextRequest) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json()) as {
    type?: "DAILY_LIMIT" | "SCHEDULED";
    config?: unknown;
    active?: boolean;
  };
  if (body.type !== "DAILY_LIMIT" && body.type !== "SCHEDULED") {
    return NextResponse.json({ error: "Invalid rule type" }, { status: 400 });
  }
  if (
    typeof body.config !== "object" ||
    body.config === null ||
    Array.isArray(body.config)
  ) {
    return NextResponse.json({ error: "Invalid rule config" }, { status: 400 });
  }

  const config = body.config as Record<string, unknown>;
  if (body.type === "DAILY_LIMIT") {
    const rawLimit = config.limit;
    if (
      typeof rawLimit !== "string" ||
      !/^[1-9]\d*$/.test(rawLimit)
    ) {
      return NextResponse.json(
        { error: "Daily limit must be a positive amount in base units" },
        { status: 400 },
      );
    }

    const rule = await prisma.rule.upsert({
      where: { dailyLimitKey: userId },
      create: {
        userId,
        type: body.type,
        config: JSON.stringify(config),
        active: body.active !== false,
        dailyLimitKey: userId,
      },
      update: {
        config: JSON.stringify(config),
        active: body.active !== false,
      },
    });
    return NextResponse.json({ rule });
  }

  const rule = await prisma.rule.create({
    data: {
      userId,
      type: body.type,
      config: JSON.stringify(config),
      active: body.active !== false,
    },
  });
  return NextResponse.json({ rule }, { status: 201 });
}
