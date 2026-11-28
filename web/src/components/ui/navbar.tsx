"use client";

import Link from "next/link";
import {
  ArrowLeftRight,
  LayoutDashboard,
  Send,
  Landmark,
  SlidersHorizontal,
  ChartNoAxesCombined,
  ShieldCheck,
  History,
  MoreHorizontal,
  Settings,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

const links = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/send", label: "Send", icon: Send },
  { href: "/cashout", label: "Cash out", icon: Landmark },
  { href: "/rules", label: "Rules", icon: SlidersHorizontal },
  { href: "/insights", label: "Insights", icon: ChartNoAxesCombined },
  { href: "/reserves", label: "Reserves", icon: ShieldCheck },
  { href: "/settings", label: "Settings", icon: Settings },
];
const moreLinks = [
  { href: "/rules", label: "Rules", icon: SlidersHorizontal },
  { href: "/reserves", label: "Reserves", icon: ShieldCheck },
  { href: "/insights", label: "Insights", icon: ChartNoAxesCombined },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function Navbar() {
  const router = useRouter();
  const [initials, setInitials] = useState("");
  const [moreOpen, setMoreOpen] = useState(false);

  useEffect(() => {
    fetch("/api/auth/me")
      .then(async (response) => {
        if (!response.ok) return;
        const data = await response.json();
        const name = String(data.user?.name ?? "");
        setInitials(
          name
            .split(" ")
            .filter(Boolean)
            .slice(0, 2)
            .map((part: string) => part[0]?.toUpperCase())
            .join(""),
        );
      })
      .catch(() => {});
  }, []);

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
  }

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-white/70 bg-[#f7f9fc]/85 px-4 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between">
          <Link href="/dashboard" className="flex items-center gap-2 font-bold tracking-tight text-slate-900">
            <ArrowLeftRight className="h-7 w-7 text-blue-500" />
            <span>NeoRemit</span>
          </Link>
          <nav className="hidden items-center gap-1 md:flex">
            {links.map(({ href, label }) => (
              <Link key={href} href={href} className="rounded-xl px-3 py-2 text-sm font-medium text-slate-600 hover:bg-white hover:text-blue-600">
                {label}
              </Link>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            {initials && (
              <span
                aria-label="User avatar"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-100 text-xs font-bold text-blue-700"
              >
                {initials}
              </span>
            )}
            <button
              type="button"
              onClick={logout}
              className="rounded-xl px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-white focus:outline-none focus:ring-4 focus:ring-blue-100"
            >
              Log out
            </button>
          </div>
        </div>
      </header>
      {moreOpen && (
        <div
          id="mobile-more-menu"
          className="fixed bottom-[4.5rem] left-2 right-2 z-50 mx-auto max-w-lg rounded-2xl border border-slate-200 bg-white p-3 shadow-xl md:hidden"
        >
          <div className="grid grid-cols-2 gap-2">
            {moreLinks.map(({ href, label, icon: Icon }) => (
              <Link
                key={href}
                href={href}
                onClick={() => setMoreOpen(false)}
                className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-slate-700 hover:bg-blue-50 hover:text-blue-700"
              >
                <Icon className="h-5 w-5" />
                {label}
              </Link>
            ))}
          </div>
        </div>
      )}
      <nav className="fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200 bg-white/95 px-2 backdrop-blur-xl md:hidden">
        <div className="mx-auto grid max-w-lg grid-cols-5">
          {[
            { href: "/dashboard", label: "Home", icon: LayoutDashboard },
            { href: "/send", label: "Send", icon: Send },
            { href: "/cashout", label: "Cash out", icon: Landmark },
            { href: "/insights", label: "History", icon: History },
          ].map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} className="flex min-w-0 flex-col items-center gap-1 px-1 py-2 text-[10px] font-medium text-slate-500">
              <Icon className="h-5 w-5" />
              <span className="truncate">{label}</span>
            </Link>
          ))}
          <button
            type="button"
            aria-controls="mobile-more-menu"
            aria-expanded={moreOpen}
            onClick={() => setMoreOpen((open) => !open)}
            className={`flex min-w-0 flex-col items-center gap-1 px-1 py-2 text-[10px] font-medium ${moreOpen ? "text-blue-600" : "text-slate-500"}`}
          >
            <MoreHorizontal className="h-5 w-5" />
            <span>More</span>
          </button>
        </div>
      </nav>
    </>
  );
}
