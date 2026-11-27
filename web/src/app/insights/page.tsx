"use client";

import { useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { TechnicalDetails } from "@/components/technical-details";
import { formatUsdc } from "@/lib/format";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Toast } from "@/components/ui/toast";

type Transaction = { id: string; type: string; amount: string; status: string; txHash: string | null; createdAt: string };

export default function InsightsPage() {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Transaction | null>(null);
  const [copied, setCopied] = useState("");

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
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="flex flex-wrap gap-2">
            {[
              ["All", "All"],
              ["DEPOSIT", "Deposits"],
              ["TRANSFER_OUT", "Sent"],
              ["TRANSFER_IN", "Received"],
              ["CASHOUT", "Cash-outs"],
            ].map(([value, label]) => (
              <button
                type="button"
                key={value}
                onClick={() => setFilter(value)}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold focus:outline-none focus:ring-4 focus:ring-blue-100 ${filter === value ? "bg-blue-100 text-blue-700" : "border border-slate-200 bg-white text-slate-600"}`}
              >
                {label}
              </button>
            ))}
          </div>
          <Input
            aria-label="Search transactions"
            className="sm:ml-auto sm:max-w-xs"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search transactions"
          />
        </div>
        {loading ? <p className="py-8 text-center text-sm text-slate-500">Loading activity...</p> : error ? <p className="py-8 text-center text-sm text-red-600">{error}</p> : transactions.length === 0 ? <p className="py-8 text-center text-sm text-slate-500">No activity yet.</p> : (
          <div className="mt-3 divide-y divide-slate-100">
            {transactions
              .filter((transaction) =>
                filter === "All" ? true : transaction.type === filter,
              )
              .filter((transaction) =>
                search.trim()
                  ? `${transaction.type} ${transaction.amount} ${transaction.txHash ?? ""}`
                      .toLowerCase()
                      .includes(search.trim().toLowerCase())
                  : true,
              )
              .map((transaction) => (
              <div key={transaction.id} className="py-4">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                  {(() => {
                    const date = new Date(transaction.createdAt);
                    const today = new Date();
                    if (date.toDateString() === today.toDateString()) return "Today";
                    const yesterday = new Date();
                    yesterday.setDate(today.getDate() - 1);
                    if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
                    return "Earlier";
                  })()}
                </p>
                <div className="flex justify-between gap-3">
                  <div><p className="font-medium text-slate-800">{transaction.type.replaceAll("_", " ").toLowerCase()}</p><p className="mt-1 text-xs text-slate-400">{new Date(transaction.createdAt).toLocaleString()}</p></div>
                  <div className="text-right"><p className="font-semibold text-slate-900">${formatUsdc(transaction.amount)}</p><Badge tone={transaction.status === "COMPLETED" ? "green" : "amber"} className="mt-1">{transaction.status.toLowerCase()}</Badge></div>
                </div>
                <TechnicalDetails txHash={transaction.txHash} />
                <button
                  type="button"
                  onClick={() => setSelected(transaction)}
                  className="mt-2 text-xs font-semibold text-blue-600 focus:outline-none focus:ring-4 focus:ring-blue-100"
                >
                  View receipt
                </button>
              </div>
            ))}
          </div>
        )}
      </Card>
      <Modal
        open={selected !== null}
        title="Transaction receipt"
        onClose={() => setSelected(null)}
      >
        {selected && (
          <div className="space-y-3 text-sm">
            <div className="flex justify-between"><span className="text-slate-500">Reference</span><span className="max-w-[220px] truncate font-mono text-xs">{selected.id}</span></div>
            <div className="flex justify-between"><span className="text-slate-500">Date</span><span>{new Date(selected.createdAt).toLocaleString()}</span></div>
            <div className="flex justify-between"><span className="text-slate-500">Amount</span><span className="font-semibold">${formatUsdc(selected.amount)}</span></div>
            <div className="flex justify-between"><span className="text-slate-500">Status</span><Badge tone={selected.status === "COMPLETED" ? "green" : "amber"}>{selected.status.toLowerCase()}</Badge></div>
            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={async () => {
                await navigator.clipboard.writeText(selected.id);
                setCopied("Reference copied");
              }}
            >
              Copy reference
            </Button>
            <TechnicalDetails txHash={selected.txHash} />
          </div>
        )}
      </Modal>
      <Toast message={copied} onClose={() => setCopied("")} />
    </AppShell>
  );
}
