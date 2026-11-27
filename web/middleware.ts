import { NextRequest, NextResponse } from "next/server";

const protectedPaths = [
  "/dashboard",
  "/send",
  "/cashout",
  "/rules",
  "/insights",
  "/reserves",
];

export function middleware(request: NextRequest) {
  const needsProtection = protectedPaths.some(
    (path) =>
      request.nextUrl.pathname === path ||
      request.nextUrl.pathname.startsWith(`${path}/`),
  );
  if (!needsProtection) return NextResponse.next();

  const session = request.cookies.get("neoremit_session")?.value;
  if (!session) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", request.nextUrl.pathname);
    return NextResponse.redirect(loginUrl);
  }
  return NextResponse.next();
}
