"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TechnicalDetails } from "@/components/technical-details";
import { formatUsdc } from "@/lib/format";

type Transaction = { id: string; type: string; amount: string; status: string; txHash: string | null; createdAt: string; counterparty?: { name: string } | null };

export default function DashboardPage() {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [balance, setBalance] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([fetch("/api/balance"), fetch("/api/transactions")])
      .then(async ([balanceResponse, transactionResponse]) => {
        if (balanceResponse.status === 401 || transactionResponse.status === 401) {
          window.location.href = "/login";
          return;
        }
        const balanceData = await balanceResponse.json();
        const transactionData = await transactionResponse.json();
        setBalance(balanceData.balance ?? null);
        setTransactions(transactionData.transactions ?? []);
      })
      .catch(() => setError("Unable to load your account"))
      .finally(() => setLoading(false));
  }, []);

  const usd = balance ? formatUsdc(balance) : "0";
  const pkr = balance ? (BigInt(balance) * BigInt(280) / BigInt(1000000)).toString() : "0";

  return (
    <AppShell title="Good morning" description="Here is where your money is today.">
      {loading && <Card className="p-6 text-sm text-slate-500">Loading your balance...</Card>}
      {error && <Card className="p-6 text-sm text-red-600">{error}</Card>}
      {!loading && !error && (
        <>
          <Card className="p-6">
            <p className="text-sm font-medium text-slate-500">Available balance</p>
            <p className="mt-2 text-4xl font-medium tracking-tight text-slate-900">${usd} <span className="text-lg text-slate-400">USD</span></p>
            <p className="mt-1 text-sm text-slate-500">≈ PKR {pkr}</p>
            <div className="mt-5 flex gap-3">
              <Link href="/send"><Button>Send money</Button></Link>
              <Link href="/cashout"><Button variant="outline">Cash out</Button></Link>
            </div>
          </Card>
          <Card className="mt-5 p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-semibold tracking-tight text-slate-900">Recent activity</h2>
              <Link href="/insights" className="text-sm font-semibold text-blue-600">View all</Link>
            </div>
            {transactions.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">No transactions yet. Make your first deposit or transfer.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {transactions.slice(0, 5).map((transaction) => (
                  <div key={transaction.id} className="py-4">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="font-medium text-slate-800">{transaction.type.replaceAll("_", " ").toLowerCase()}</p>
                        <p className="mt-1 text-xs text-slate-400">{new Date(transaction.createdAt).toLocaleDateString()}</p>
                      </div>
                      <div className="text-right">
                        <p className="font-semibold text-slate-900">{formatUsdc(transaction.amount)} USD</p>
                        <Badge tone={transaction.status === "COMPLETED" ? "green" : "amber"} className="mt-1">{transaction.status.toLowerCase()}</Badge>
                      </div>
                    </div>
                    <TechnicalDetails txHash={transaction.txHash} />
                  </div>
                ))}
              </div>
            )}
          </Card>
        </>
      )}
    </AppShell>
  );
}
