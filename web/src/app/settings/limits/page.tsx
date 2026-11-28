"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { AppShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { formatUsdAmount } from "@/lib/format";

type LimitGroup = { used: string; limit: string; remaining: string };
type LimitData = { tier: number; daily: LimitGroup; monthly: LimitGroup };

export default function LimitsPage() {
  const [limits, setLimits] = useState<LimitData | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/limits")
      .then(async (response) => {
        if (response.status === 401) { window.location.replace("/login"); return; }
        const data = await response.json();
        if (!response.ok) throw new Error(data.error ?? "Unable to load limits");
        setLimits(data);
      })
      .catch(() => setError("Unable to load your limits."));
  }, []);

  return (
    <AppShell title="Transfer limits" description="Outgoing transfer and cashout limits refresh on a UTC schedule.">
      {error ? <Card className="p-5 text-sm text-red-600">{error}</Card> : !limits ? <Card className="p-5 text-sm text-slate-500">Loading limits...</Card> : (
        <div className="grid gap-5 md:grid-cols-2">
          {(["daily", "monthly"] as const).map((period) => {
            const value = limits[period];
            const percent = Math.min(100, Number(BigInt(value.used) * BigInt(100) / BigInt(value.limit)));
            return (
              <Card key={period} className="p-5 sm:p-6">
                <h2 className="font-semibold capitalize text-slate-900">{period} limit · Tier {limits.tier}</h2>
                <p className="mt-4 text-3xl font-semibold">${formatUsdAmount(value.used).slice(1)} <span className="text-base font-normal text-slate-400">of ${formatUsdAmount(value.limit).slice(1)}</span></p>
                <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-blue-500" style={{ width: `${percent}%` }} /></div>
                <p className="mt-2 text-sm text-slate-500">${formatUsdAmount(value.remaining).slice(1)} remaining</p>
              </Card>
            );
          })}
          {limits.tier < 1 && (
            <Card className="p-5 sm:p-6 md:col-span-2">
              <h2 className="font-semibold text-slate-900">Increase your limits</h2>
              <p className="mt-2 text-sm text-slate-500">Complete the simulated identity verification to move to Tier 1.</p>
              <Link href="/verify"><Button className="mt-4">Verify identity</Button></Link>
            </Card>
          )}
        </div>
      )}
    </AppShell>
  );
}
