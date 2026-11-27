"use client";

import { useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatUsdc } from "@/lib/format";

type Entry = { id: string; delta: string; reason: string; createdAt: string };

export default function ReservesPage() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [reserveBalance, setReserveBalance] = useState("0");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/reserves")
      .then(async (response) => {
        if (!response.ok) throw new Error("Unable to load reserves");
        const data = await response.json();
        setEntries(data.entries ?? []);
        setReserveBalance(data.reserveBalance ?? "0");
      })
      .catch(() => setError("Unable to load reserve activity"))
      .finally(() => setLoading(false));
  }, []);

  return (
    <AppShell title="Proof of reserves" description="Simulated backing entries for issued demo funds.">
      <Card className="p-6">
        <div className="flex items-center justify-between">
          <div><p className="text-sm text-slate-500">Demo reserve balance</p><p className="mt-2 text-4xl font-medium tracking-tight text-slate-900">${formatUsdc(reserveBalance)}</p></div>
          <Badge tone="green">Testnet</Badge>
        </div>
      </Card>
      <Card className="mt-5 p-5">
        <h2 className="font-semibold tracking-tight text-slate-900">Reserve activity</h2>
        {loading ? <p className="py-8 text-center text-sm text-slate-500">Loading reserves...</p> : error ? <p className="py-8 text-center text-sm text-red-600">{error}</p> : entries.length === 0 ? <p className="py-8 text-center text-sm text-slate-500">No reserve entries yet.</p> : (
          <div className="mt-3 divide-y divide-slate-100">
            {entries.map((entry) => (
              <div key={entry.id} className="flex items-center justify-between py-4">
                <div><p className="font-medium text-slate-800">{entry.reason}</p><p className="mt-1 text-xs text-slate-400">{new Date(entry.createdAt).toLocaleString()}</p></div>
                <p className={`font-semibold ${entry.delta.startsWith("-") ? "text-red-600" : "text-emerald-600"}`}>{entry.delta.startsWith("-") ? "" : "+"}{formatUsdc(entry.delta)} USD</p>
              </div>
            ))}
          </div>
        )}
      </Card>
    </AppShell>
  );
}
