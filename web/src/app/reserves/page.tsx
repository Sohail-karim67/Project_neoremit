"use client";

import { useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatUsdc } from "@/lib/format";

type Entry = { id: string; delta: string; type: string; reference: string; createdAt: string };

export default function ReservesPage() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [totalReserves, setTotalReserves] = useState("0");
  const [totalHeldByUsers, setTotalHeldByUsers] = useState("0");
  const [backingPercent, setBackingPercent] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/reserves")
      .then(async (response) => {
        if (!response.ok) throw new Error("Unable to load reserves");
        const data = await response.json();
        setEntries(data.entries ?? []);
        setTotalReserves(data.totalReserves ?? "0");
        setTotalHeldByUsers(data.totalHeldByUsers ?? "0");
        setBackingPercent(data.backingPercent ?? null);
      })
      .catch(() => setError("Unable to load reserve activity"))
      .finally(() => setLoading(false));
  }, []);

  return (
    <AppShell title="Proof of reserves" description="Simulated backing entries for issued demo funds.">
      <div className="grid gap-4 sm:grid-cols-2">
        <Card className="p-5">
          <p className="text-sm text-slate-500">Total held by users</p>
          <p className="mt-2 text-3xl font-medium tracking-tight text-slate-900">${formatUsdc(totalHeldByUsers)}</p>
        </Card>
        <Card className="p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm text-slate-500">Total reserves</p>
              <p className="mt-2 text-3xl font-medium tracking-tight text-slate-900">${formatUsdc(totalReserves)}</p>
            </div>
            <Badge tone={backingPercent && Number.parseFloat(backingPercent) >= 100 ? "green" : "amber"}>
              {backingPercent ? `${backingPercent} backed` : "Ratio unavailable"}
            </Badge>
          </div>
        </Card>
      </div>
      <Card className="mt-4 flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm leading-6 text-slate-600">
          This is simulated reserve accounting, not proof of real assets. The demo token is not USDC.
        </p>
        <a
          href="https://sepolia.basescan.org/address/0x036CbD53842c5426634e7929541eC2318f3dCF7e"
          target="_blank"
          rel="noreferrer"
          className="shrink-0 text-sm font-semibold text-blue-600 hover:text-blue-700"
        >
          USDC contract on Base Sepolia
        </a>
      </Card>
      <Card className="mt-5 p-5">
        <h2 className="font-semibold tracking-tight text-slate-900">Reserve activity</h2>
        {loading ? <p className="py-8 text-center text-sm text-slate-500">Loading reserves...</p> : error ? <p className="py-8 text-center text-sm text-red-600">{error}</p> : entries.length === 0 ? <p className="py-8 text-center text-sm text-slate-500">No reserve entries yet.</p> : (
          <div className="mt-3 divide-y divide-slate-100">
            {entries.map((entry) => (
              <div key={entry.id} className="flex items-center justify-between py-4">
                <div>
                  <p className="font-medium text-slate-800">{entry.type}</p>
                  <p className="mt-1 text-xs text-slate-400">{entry.reference} · {new Date(entry.createdAt).toLocaleString()}</p>
                </div>
                <p className={`font-semibold ${entry.delta.startsWith("-") ? "text-red-600" : "text-emerald-600"}`}>{entry.delta.startsWith("-") ? "" : "+"}{formatUsdc(entry.delta)} USD</p>
              </div>
            ))}
          </div>
        )}
      </Card>
    </AppShell>
  );
}
