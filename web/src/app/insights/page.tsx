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

type Transaction = {
  id: string;
  type: string;
  amount: string;
  status: string;
  txHash: string | null;
  createdAt: string;
  counterparty?: { id: string; name: string } | null;
};
type FeeEstimate = { youSaved: { low: string; high: string }; disclaimer: string };

function formatUsd(value: string): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value));
}

export default function InsightsPage() {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Transaction | null>(null);
  const [copied, setCopied] = useState("");
  const [feeEstimate, setFeeEstimate] = useState<FeeEstimate | null>(null);
  const [feeLoading, setFeeLoading] = useState(false);
  const [feeError, setFeeError] = useState("");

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

  const completedTransactions = transactions.filter((item) => item.status === "COMPLETED");
  const sent = completedTransactions
    .filter((item) => item.type === "TRANSFER_OUT")
    .reduce((sum, item) => sum + BigInt(item.amount), BigInt(0));
  const received = completedTransactions
    .filter((item) => item.type === "TRANSFER_IN" || item.type === "DEPOSIT")
    .reduce((sum, item) => sum + BigInt(item.amount), BigInt(0));
  const sentCents = sent / BigInt(10000);
  const sentUsd = `${sentCents / BigInt(100)}.${(sentCents % BigInt(100)).toString().padStart(2, "0")}`;

  useEffect(() => {
    if (sentCents <= BigInt(0)) {
      setFeeEstimate(null);
      setFeeLoading(false);
      setFeeError("");
      return;
    }

    let cancelled = false;
    setFeeLoading(true);
    setFeeEstimate(null);
    setFeeError("");
    fetch(`/api/fees?amount=${encodeURIComponent(sentUsd)}`)
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error ?? "Unable to estimate savings");
        if (!cancelled) setFeeEstimate(data);
      })
      .catch(() => {
        if (!cancelled) setFeeError("Savings estimate is temporarily unavailable.");
      })
      .finally(() => {
        if (!cancelled) setFeeLoading(false);
      });

    return () => { cancelled = true; };
  }, [sentUsd]);

  const monthlySummary = Array.from({ length: 6 }, (_, index) => {
    const date = new Date();
    date.setDate(1);
    date.setMonth(date.getMonth() - (5 - index));
    const monthTransactions = completedTransactions.filter((transaction) => {
      const createdAt = new Date(transaction.createdAt);
      return createdAt.getFullYear() === date.getFullYear() &&
        createdAt.getMonth() === date.getMonth();
    });
    return {
      label: date.toLocaleDateString(undefined, { month: "short" }),
      sent: monthTransactions
        .filter((transaction) => transaction.type === "TRANSFER_OUT")
        .reduce((sum, transaction) => sum + BigInt(transaction.amount), BigInt(0)),
      received: monthTransactions
        .filter((transaction) => transaction.type === "TRANSFER_IN" || transaction.type === "DEPOSIT")
        .reduce((sum, transaction) => sum + BigInt(transaction.amount), BigInt(0)),
    };
  });
  const largestMonthlyValue = monthlySummary.reduce((largest, month) => {
    const monthLargest = month.sent > month.received ? month.sent : month.received;
    return monthLargest > largest ? monthLargest : largest;
  }, BigInt(0));
  const topRecipients = Array.from(
    completedTransactions.reduce((recipients, transaction) => {
      if (transaction.type !== "TRANSFER_OUT" || !transaction.counterparty) return recipients;
      const current = recipients.get(transaction.counterparty.id);
      recipients.set(transaction.counterparty.id, {
        name: transaction.counterparty.name,
        amount: (current?.amount ?? BigInt(0)) + BigInt(transaction.amount),
      });
      return recipients;
    }, new Map<string, { name: string; amount: bigint }>()),
  )
    .map(([id, recipient]) => ({ id, ...recipient }))
    .sort((left, right) => left.amount > right.amount ? -1 : left.amount < right.amount ? 1 : 0)
    .slice(0, 5);
  const filteredTransactions = transactions
    .filter((transaction) =>
      filter === "All" ||
      transaction.type === filter ||
      (filter === "TRANSFER_IN" && transaction.type === "DEPOSIT"),
    )
    .filter((transaction) =>
      search.trim()
        ? `${transaction.type} ${transaction.amount} ${transaction.txHash ?? ""}`
            .toLowerCase()
            .includes(search.trim().toLowerCase())
        : true,
    );
  const groupedTransactions = filteredTransactions.reduce<
    { dateKey: string; label: string; items: Transaction[] }[]
  >((groups, transaction) => {
    const date = new Date(transaction.createdAt);
    const dateKey = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
    let group = groups.find((item) => item.dateKey === dateKey);
    if (!group) {
      const today = new Date();
      const yesterday = new Date();
      yesterday.setDate(today.getDate() - 1);
      const label = date.toDateString() === today.toDateString()
        ? "Today"
        : date.toDateString() === yesterday.toDateString()
          ? "Yesterday"
          : date.toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" });
      group = { dateKey, label, items: [] };
      groups.push(group);
    }
    group.items.push(transaction);
    return groups;
  }, []);

  return (
    <AppShell title="Insights" description="A simple view of your money activity.">
      <div className="grid gap-5 sm:grid-cols-2">
        <Card className="p-5"><p className="text-sm text-slate-500">Sent</p><p className="mt-2 text-3xl font-medium tracking-tight text-slate-900">${formatUsdc(sent)}</p></Card>
        <Card className="p-5"><p className="text-sm text-slate-500">Received</p><p className="mt-2 text-3xl font-medium tracking-tight text-slate-900">${formatUsdc(received)}</p></Card>
      </div>
      <div className="mt-5 grid gap-5 lg:grid-cols-[1.4fr_0.8fr]">
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold tracking-tight text-slate-900">Monthly sent and received</h2>
            <span className="text-xs text-slate-400">Last 6 months</span>
          </div>
          <div className="mt-5 flex h-36 items-end gap-2">
            {monthlySummary.map((month) => {
              const sentHeight = largestMonthlyValue > BigInt(0)
                ? Number(month.sent * BigInt(100) / largestMonthlyValue)
                : 0;
              const receivedHeight = largestMonthlyValue > BigInt(0)
                ? Number(month.received * BigInt(100) / largestMonthlyValue)
                : 0;
              return (
                <div key={month.label} className="flex min-w-0 flex-1 flex-col items-center gap-2">
                  <div className="flex h-28 w-full items-end justify-center gap-1">
                    <div className="w-1/3 rounded-t bg-blue-500" style={{ height: `${sentHeight}%` }} title={`Sent $${formatUsdc(month.sent)}`} />
                    <div className="w-1/3 rounded-t bg-emerald-500" style={{ height: `${receivedHeight}%` }} title={`Received $${formatUsdc(month.received)}`} />
                  </div>
                  <span className="text-xs text-slate-400">{month.label}</span>
                </div>
              );
            })}
          </div>
          <div className="mt-3 flex gap-4 text-xs text-slate-500">
            <span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-blue-500" />Sent</span>
            <span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-emerald-500" />Received</span>
          </div>
        </Card>
        <div className="grid gap-5">
          <Card className="p-5">
            <h2 className="font-semibold tracking-tight text-slate-900">Top recipients</h2>
            {topRecipients.length === 0 ? (
              <p className="mt-4 text-sm text-slate-500">Recipients will appear after your first completed send.</p>
            ) : (
              <ol className="mt-3 divide-y divide-slate-100">
                {topRecipients.map((recipient) => (
                  <li key={recipient.id} className="flex justify-between gap-3 py-3">
                    <span className="truncate text-sm font-medium text-slate-700">{recipient.name}</span>
                    <span className="shrink-0 text-sm font-semibold text-slate-900">${formatUsdc(recipient.amount)}</span>
                  </li>
                ))}
              </ol>
            )}
          </Card>
          <Card className="p-5">
            <h2 className="font-semibold tracking-tight text-slate-900">Saved vs traditional providers</h2>
            {feeLoading ? (
              <p className="mt-3 text-sm text-slate-500">Estimating savings…</p>
            ) : feeError ? (
              <p className="mt-3 text-sm text-amber-700">{feeError}</p>
            ) : feeEstimate ? (
              <>
                <p className="mt-3 text-2xl font-semibold text-emerald-700">
                  {formatUsd(feeEstimate.youSaved.low)}–{formatUsd(feeEstimate.youSaved.high)}
                </p>
                <p className="mt-2 text-xs leading-5 text-slate-500">{feeEstimate.disclaimer}</p>
              </>
            ) : (
              <p className="mt-3 text-sm text-slate-500">Estimated savings appear after completed sends.</p>
            )}
          </Card>
        </div>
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
        {loading ? <p className="py-8 text-center text-sm text-slate-500">Loading activity...</p> : error ? <p className="py-8 text-center text-sm text-red-600">{error}</p> : filteredTransactions.length === 0 ? <p className="py-8 text-center text-sm text-slate-500">No matching activity.</p> : (
          <div className="mt-3">
            {groupedTransactions.map((group) => (
              <section key={group.dateKey} className="border-t border-slate-100 first:border-0">
                <h3 className="py-3 text-xs font-semibold uppercase tracking-wide text-slate-400">{group.label}</h3>
                <div className="divide-y divide-slate-100">
                  {group.items.map((transaction) => (
                    <div key={transaction.id} className="py-4">
                      <div className="flex justify-between gap-3">
                        <div>
                          <p className="font-medium text-slate-800">
                            {transaction.type.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase())}
                          </p>
                          <p className="mt-1 text-xs text-slate-400">{new Date(transaction.createdAt).toLocaleTimeString()}</p>
                        </div>
                        <div className="text-right">
                          <p className="font-semibold text-slate-900">
                            {transaction.type === "DEPOSIT" || transaction.type === "TRANSFER_IN" ? "+" : "−"}${formatUsdc(transaction.amount)}
                          </p>
                          <Badge tone={transaction.status === "COMPLETED" ? "green" : "amber"} className="mt-1">{transaction.status.toLowerCase()}</Badge>
                        </div>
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
              </section>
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
