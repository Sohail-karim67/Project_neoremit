"use client";

import { useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { TechnicalDetails } from "@/components/technical-details";
import { formatUsdc } from "@/lib/format";

type Transaction = { id: string; type: string; amount: string; status: string; txHash: string | null; createdAt: string };

export default function InsightsPage() {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/transactions")
      .then(async (response) => {
        if (response.status === 401) { window.location.href = "/login"; return; }
        if (!response.ok) throw new Error("Unable to load insights");
        const data = await response.json();
        setTransactions(data.transactions ?? []);
      })
      .catch(() => setError("Unable to load insights"))
      .finally(() => setLoading(false));
  }, []);

  const sent = transactions.filter((item) => item.type === "TRANSFER_OUT").reduce((sum, item) => sum + BigInt(item.amount), BigInt(0));
  const received = transactions.filter((item) => item.type === "TRANSFER_IN").reduce((sum, item) => sum + BigInt(item.amount), BigInt(0));

  return (
    <AppShell title="Insights" description="A simple view of your money activity.">
      <div className="grid gap-5 sm:grid-cols-2">
        <Card className="p-5"><p className="text-sm text-slate-500">Sent</p><p className="mt-2 text-3xl font-medium tracking-tight text-slate-900">${formatUsdc(sent)}</p></Card>
        <Card className="p-5"><p className="text-sm text-slate-500">Received</p><p className="mt-2 text-3xl font-medium tracking-tight text-slate-900">${formatUsdc(received)}</p></Card>
      </div>
      <Card className="mt-5 p-5">
        <h2 className="font-semibold tracking-tight text-slate-900">All activity</h2>
        {loading ? <p className="py-8 text-center text-sm text-slate-500">Loading activity...</p> : error ? <p className="py-8 text-center text-sm text-red-600">{error}</p> : transactions.length === 0 ? <p className="py-8 text-center text-sm text-slate-500">No activity yet.</p> : (
          <div className="mt-3 divide-y divide-slate-100">
            {transactions.map((transaction) => (
              <div key={transaction.id} className="py-4">
                <div className="flex justify-between gap-3">
                  <div><p className="font-medium text-slate-800">{transaction.type.replaceAll("_", " ").toLowerCase()}</p><p className="mt-1 text-xs text-slate-400">{new Date(transaction.createdAt).toLocaleString()}</p></div>
                  <div className="text-right"><p className="font-semibold text-slate-900">${formatUsdc(transaction.amount)}</p><Badge tone={transaction.status === "COMPLETED" ? "green" : "amber"} className="mt-1">{transaction.status.toLowerCase()}</Badge></div>
                </div>
                <TechnicalDetails txHash={transaction.txHash} />
              </div>
            ))}
          </div>
        )}
      </Card>
    </AppShell>
  );
}
