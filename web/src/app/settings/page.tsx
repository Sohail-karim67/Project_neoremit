"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { AppShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Toast } from "@/components/ui/toast";

type SettingsData = {
  user: {
    email: string;
    name: string;
    walletAddress: string;
    createdAt: string;
    kycTier: number;
    kycStatus: string;
    twoFactorEnabled: boolean;
    hasPin: boolean;
  };
  devices: { id: string; label: string; userAgent: string; lastSeenAt: string }[];
};

export default function SettingsPage() {
  const [data, setData] = useState<SettingsData | null>(null);
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function load() {
    const response = await fetch("/api/settings");
    if (response.status === 401) {
      window.location.replace("/login");
      return;
    }
    if (!response.ok) throw new Error("Unable to load settings");
    setData(await response.json());
  }

  useEffect(() => {
    load().catch(() => setError("Unable to load settings."));
  }, []);

  async function saveSettings(change: { pin?: string; twoFactorEnabled?: boolean }) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(change),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Unable to update settings");
      await load();
      setPin("");
      setMessage(change.pin ? "PIN updated." : "Two-factor setting updated.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to update settings");
    } finally {
      setBusy(false);
    }
  }

  async function removeDevice(id: string) {
    const response = await fetch(`/api/settings/devices/${id}`, { method: "DELETE" });
    if (!response.ok) {
      setError("Unable to remove device.");
      return;
    }
    setData((current) => current ? { ...current, devices: current.devices.filter((device) => device.id !== id) } : current);
  }

  return (
    <AppShell title="Settings" description="Manage your profile and account security.">
      {data ? (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card className="p-5 sm:p-6">
            <h2 className="font-semibold text-slate-900">Profile</h2>
            <dl className="mt-4 space-y-4 text-sm">
              <div><dt className="text-slate-500">Name</dt><dd className="mt-1 font-medium">{data.user.name}</dd></div>
              <div><dt className="text-slate-500">Email</dt><dd className="mt-1 font-medium">{data.user.email}</dd></div>
              <div><dt className="text-slate-500">Member since</dt><dd className="mt-1 font-medium">{new Date(data.user.createdAt).toLocaleDateString()}</dd></div>
            </dl>
            <Link href="/receive" className="mt-5 inline-block text-sm font-semibold text-blue-600">View receive details</Link>
          </Card>
          <Card className="p-5 sm:p-6">
            <h2 className="font-semibold text-slate-900">Wallet</h2>
            <p className="mt-2 text-sm text-slate-500">Your custodial demo wallet address.</p>
            <code className="mt-3 block break-all rounded-xl bg-slate-50 p-3 text-xs">{data.user.walletAddress}</code>
            <Link href="/settings/limits" className="mt-4 inline-block text-sm font-semibold text-blue-600">View transfer limits</Link>
          </Card>
          <Card className="p-5 sm:p-6">
            <h2 className="font-semibold text-slate-900">Security</h2>
            <form className="mt-4 flex flex-col gap-3 sm:flex-row" onSubmit={(event) => { event.preventDefault(); void saveSettings({ pin }); }}>
              <Input type="password" inputMode="numeric" minLength={4} maxLength={8} pattern="[0-9]{4,8}" placeholder={data.user.hasPin ? "Enter a new 4–8 digit PIN" : "Choose a 4–8 digit PIN"} value={pin} onChange={(event) => setPin(event.target.value)} />
              <Button type="submit" disabled={busy || pin.length < 4}>{data.user.hasPin ? "Change PIN" : "Set PIN"}</Button>
            </form>
            <label className="mt-5 flex items-center justify-between gap-4 text-sm">
              <span><span className="block font-medium text-slate-800">Two-factor authentication</span><span className="text-xs text-slate-500">Simulated demo setting</span></span>
              <input type="checkbox" checked={data.user.twoFactorEnabled} disabled={busy} onChange={(event) => void saveSettings({ twoFactorEnabled: event.target.checked })} />
            </label>
            <p className="mt-3 text-xs text-slate-400">This demo stores a PIN hash. The 2FA toggle does not send real codes.</p>
          </Card>
          <Card className="p-5 sm:p-6">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-slate-900">Identity verification</h2>
              <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">Tier {data.user.kycTier} · {data.user.kycStatus.toLowerCase()}</span>
            </div>
            <p className="mt-2 text-sm text-slate-500">Complete a simulated identity check to unlock higher limits.</p>
            {data.user.kycTier < 1 && <Link href="/verify" className="mt-4 inline-block text-sm font-semibold text-blue-600">Verify identity</Link>}
          </Card>
          <Card className="p-5 sm:p-6 lg:col-span-2">
            <h2 className="font-semibold text-slate-900">Devices</h2>
            {data.devices.length === 0 ? <p className="mt-3 text-sm text-slate-500">No recent devices.</p> : (
              <ul className="mt-3 divide-y divide-slate-100">
                {data.devices.map((device) => (
                  <li key={device.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div><p className="font-medium text-slate-800">{device.label}</p><p className="text-xs text-slate-500">Last active {new Date(device.lastSeenAt).toLocaleString()}</p></div>
                    <Button type="button" size="sm" variant="outline" onClick={() => void removeDevice(device.id)}>Remove</Button>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-3 text-xs text-slate-400">Signing out is available in the navigation bar.</p>
          </Card>
        </div>
      ) : <Card className="p-5 text-sm text-slate-500">Loading settings...</Card>}
      {error && <Toast message={error} tone="error" onClose={() => setError("")} />}
      {message && <Toast message={message} onClose={() => setMessage("")} />}
    </AppShell>
  );
}
