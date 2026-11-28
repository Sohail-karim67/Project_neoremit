import { NextRequest, NextResponse } from "next/server";

import { getSessionUserId } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

type RuleParams = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, context: RuleParams) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const existing = await prisma.rule.findFirst({ where: { id, userId } });
  if (!existing) {
    return NextResponse.json({ error: "Rule not found" }, { status: 404 });
  }

  const body = (await request.json()) as {
    config?: unknown;
    active?: unknown;
  };
  const data: { config?: string; active?: boolean } = {};
  if (body.active !== undefined) {
    if (typeof body.active !== "boolean") {
      return NextResponse.json({ error: "Invalid active value" }, { status: 400 });
    }
    data.active = body.active;
  }
  if (body.config !== undefined) {
    if (
      typeof body.config !== "object" ||
      body.config === null ||
      Array.isArray(body.config)
    ) {
      return NextResponse.json({ error: "Invalid rule config" }, { status: 400 });
    }
    const config = body.config as Record<string, unknown>;
    if (existing.type === "DAILY_LIMIT") {
      const rawLimit = config.limit;
      if (typeof rawLimit !== "string" || !/^[1-9]\d*$/.test(rawLimit)) {
        return NextResponse.json(
          { error: "Daily limit must be a positive amount in base units" },
          { status: 400 },
        );
      }
    }
    data.config = JSON.stringify(config);
  }
  if (Object.keys(data).length === 0) {
    return NextResponse.json({ error: "No rule changes provided" }, { status: 400 });
  }

  const rule = await prisma.rule.update({ where: { id }, data });
  return NextResponse.json({ rule });
}

export async function DELETE(_request: NextRequest, context: RuleParams) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const deleted = await prisma.rule.deleteMany({ where: { id, userId } });
  if (deleted.count === 0) {
    return NextResponse.json({ error: "Rule not found" }, { status: 404 });
  }
  return NextResponse.json({ success: true });
}
