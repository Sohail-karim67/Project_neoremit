"use client";

import { useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { Card } from "@/components/ui/card";

type UserProfile = {
  email: string;
  name: string;
  walletAddress: string;
  createdAt: string;
};

export default function SettingsPage() {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/auth/me")
      .then(async (response) => {
        if (response.status === 401) {
          window.location.replace("/login");
          return;
        }
        if (!response.ok) throw new Error("Unable to load account settings");
        const data = await response.json();
        setProfile(data.user);
      })
      .catch(() => setError("Unable to load account settings"));
  }, []);

  return (
    <AppShell title="Settings" description="Review your NeoRemit account details.">
      {error ? (
        <Card className="p-5 text-sm text-red-600">{error}</Card>
      ) : !profile ? (
        <Card className="p-5 text-sm text-slate-500">Loading account settings...</Card>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card className="p-5 sm:p-6">
            <h2 className="font-semibold tracking-tight text-slate-900">Profile</h2>
            <dl className="mt-4 space-y-4 text-sm">
              <div>
                <dt className="text-slate-500">Name</dt>
                <dd className="mt-1 font-medium text-slate-800">{profile.name}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Email</dt>
                <dd className="mt-1 font-medium text-slate-800">{profile.email}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Member since</dt>
                <dd className="mt-1 font-medium text-slate-800">
                  {new Date(profile.createdAt).toLocaleDateString()}
                </dd>
              </div>
            </dl>
          </Card>
          <Card className="p-5 sm:p-6">
            <h2 className="font-semibold tracking-tight text-slate-900">Wallet</h2>
            <p className="mt-2 text-sm text-slate-500">Your demo account wallet address.</p>
            <code className="mt-3 block break-all rounded-xl bg-slate-50 p-3 text-xs text-slate-700">
              {profile.walletAddress}
            </code>
            <p className="mt-3 text-xs leading-5 text-slate-500">
              NeoRemit is a demonstration. PIN, 2FA, and device-management controls are not enabled.
            </p>
          </Card>
        </div>
      )}
    </AppShell>
  );
}
