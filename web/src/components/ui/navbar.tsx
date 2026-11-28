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
  Bell,
  FileText,
  Clock3,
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
  { href: "/receive", label: "Receive", icon: Send },
  { href: "/recurring", label: "Recurring", icon: Clock3 },
  { href: "/statements", label: "Statements", icon: FileText },
  { href: "/settings/limits", label: "Limits", icon: ShieldCheck },
];

type UserNotification = {
  id: string;
  title: string;
  message: string;
  href: string | null;
  readAt: string | null;
  createdAt: string;
};

export function Navbar() {
  const router = useRouter();
  const isFuji = process.env.NEXT_PUBLIC_CHAIN_ID === "43113";
  const [initials, setInitials] = useState("");
  const [moreOpen, setMoreOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notifications, setNotifications] = useState<UserNotification[]>([]);

  async function loadNotifications() {
    const response = await fetch("/api/notifications");
    if (!response.ok) return;
    const data = await response.json();
    setNotifications(data.notifications ?? []);
  }

  useEffect(() => {
    void loadNotifications();
    const interval = window.setInterval(() => void loadNotifications(), 30_000);
    return () => window.clearInterval(interval);
  }, []);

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

  async function openNotification(notification: UserNotification) {
    if (!notification.readAt) {
      await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: notification.id }),
      });
      setNotifications((current) => current.map((item) => item.id === notification.id ? { ...item, readAt: new Date().toISOString() } : item));
    }
    setNotificationsOpen(false);
    if (notification.href) router.push(notification.href);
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
            <span className="hidden rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700 sm:inline-flex">
              {isFuji ? "Avalanche Fuji" : "Local test chain"}
            </span>
            <div className="relative">
              <button
                type="button"
                aria-label="Notifications"
                aria-expanded={notificationsOpen}
                onClick={() => setNotificationsOpen((open) => !open)}
                className="relative flex h-9 w-9 items-center justify-center rounded-full text-slate-600 hover:bg-white"
              >
                <Bell className="h-5 w-5" />
                {notifications.some((item) => !item.readAt) && <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-blue-600" />}
              </button>
              {notificationsOpen && (
                <div className="absolute right-0 top-12 z-50 w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-slate-200 bg-white p-3 shadow-xl">
                  <div className="flex items-center justify-between px-2 py-1">
                    <h2 className="text-sm font-semibold text-slate-900">Notifications</h2>
                    <button
                      type="button"
                      className="text-xs font-semibold text-blue-600"
                      onClick={async () => {
                        await fetch("/api/notifications", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ readAll: true }) });
                        setNotifications((current) => current.map((item) => ({ ...item, readAt: item.readAt ?? new Date().toISOString() })));
                      }}
                    >
                      Mark all read
                    </button>
                  </div>
                  {notifications.length === 0 ? <p className="px-2 py-5 text-sm text-slate-500">You are all caught up.</p> : (
                    <ul className="mt-2 max-h-80 overflow-y-auto">
                      {notifications.slice(0, 8).map((notification) => (
                        <li key={notification.id}>
                          <button type="button" onClick={() => void openNotification(notification)} className={`w-full rounded-xl px-2 py-3 text-left hover:bg-slate-50 ${notification.readAt ? "" : "bg-blue-50/60"}`}>
                            <span className="block text-sm font-semibold text-slate-800">{notification.title}</span>
                            <span className="mt-1 block text-xs text-slate-500">{notification.message}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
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
