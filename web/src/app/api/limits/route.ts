import { NextResponse } from "next/server";

import { getSessionUserId } from "@/lib/auth";
import { getUserLimitSnapshot } from "@/lib/limits";

export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json(await getUserLimitSnapshot(userId));
}
