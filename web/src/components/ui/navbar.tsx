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
} from "lucide-react";

const links = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/send", label: "Send", icon: Send },
  { href: "/cashout", label: "Cash out", icon: Landmark },
  { href: "/rules", label: "Rules", icon: SlidersHorizontal },
  { href: "/insights", label: "Insights", icon: ChartNoAxesCombined },
  { href: "/reserves", label: "Reserves", icon: ShieldCheck },
];

export function Navbar() {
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
        </div>
      </header>
      <nav className="fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200 bg-white/95 px-2 backdrop-blur-xl md:hidden">
        <div className="mx-auto grid max-w-lg grid-cols-6">
          {links.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} className="flex min-w-0 flex-col items-center gap-1 px-1 py-2 text-[10px] font-medium text-slate-500">
              <Icon className="h-5 w-5" />
              <span className="truncate">{label}</span>
            </Link>
          ))}
        </div>
      </nav>
    </>
  );
}
