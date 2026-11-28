"use client";

import { useEffect, useState } from "react";

import { AppShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { formatUsdc } from "@/lib/format";
import { downloadPdf } from "@/lib/pdf";

type StatementTransaction = {
  id: string;
  type: string;
  amount: string;
  feeAmount: string | null;
  counterpartyLabel: string | null;
  fiatAmount: string | null;
  fiatCurrency: string | null;
  fxRate: string | null;
  status: string;
  txHash: string | null;
  explorerUrl: string | null;
  counterparty: { name: string; email: string } | null;
  createdAt: string;
};

function csvEscape(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}

function thisMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

export default function StatementsPage() {
  const [month, setMonth] = useState(thisMonth());
  const [transactions, setTransactions] = useState<StatementTransaction[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function loadStatement() {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/statements?month=${encodeURIComponent(month)}`);
      if (response.status === 401) { window.location.replace("/login"); return; }
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Unable to load statement");
      setTransactions(data.transactions ?? []);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to load statement");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void loadStatement(); }, [month]);

  const rows = transactions.map((item) => [
    item.id,
    item.type,
    item.status,
    formatUsdc(item.amount),
    item.feeAmount ? formatUsdc(item.feeAmount) : "",
    item.fiatAmount ?? "",
    item.fiatCurrency ?? "",
    item.fxRate ?? "",
    item.counterparty?.name ?? item.counterparty?.email ?? item.counterpartyLabel ?? "",
    new Date(item.createdAt).toISOString(),
    item.txHash ?? "",
  ]);
  const csv = [
    ["Reference", "Type", "Status", "USD amount", "USD fee", "Fiat amount", "Currency", "FX rate", "Counterparty", "Date", "Transaction hash"],
    ...rows,
  ].map((line) => line.map((value) => csvEscape(String(value))).join(",")).join("\r\n");

  function downloadCsv() {
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const anchor = window.document.createElement("a");
    anchor.href = url;
    anchor.download = `neoremit-statement-${month}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  function downloadStatementPdf() {
    const pdfRows = transactions.map((item) =>
      `${new Date(item.createdAt).toLocaleDateString()} | ${item.type} | USD ${formatUsdc(item.amount)} | ${item.status} | ${item.counterparty?.name ?? item.counterparty?.email ?? item.counterpartyLabel ?? "No counterparty"}`,
    );
    downloadPdf(`neoremit-statement-${month}.pdf`, `NeoRemit monthly statement - ${month}`, pdfRows);
  }

  return (
    <AppShell title="Monthly statements" description="Export your transaction history for a selected month.">
      <Card className="p-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <label className="block text-sm font-medium text-slate-700">Statement month
            <input className="mt-1.5 block h-11 rounded-xl border border-slate-200 px-3" type="month" value={month} onChange={(event) => setMonth(event.target.value)} />
          </label>
          <div className="flex gap-2">
            <Button type="button" variant="outline" disabled={!transactions.length} onClick={downloadCsv}>Download CSV</Button>
            <Button type="button" disabled={!transactions.length} onClick={downloadStatementPdf}>Download PDF</Button>
          </div>
        </div>
      </Card>
      <Card className="mt-5 p-5">
        {loading ? <p className="py-6 text-sm text-slate-500">Loading statement...</p> : error ? <p className="py-6 text-sm text-red-600">{error}</p> : transactions.length ? (
          <div className="divide-y divide-slate-100">
            {transactions.map((item) => <div key={item.id} className="flex flex-wrap justify-between gap-3 py-3 text-sm"><div><p className="font-medium text-slate-800">{item.type.replaceAll("_", " ")}</p><p className="text-xs text-slate-500">{new Date(item.createdAt).toLocaleString()}</p></div><p className="font-semibold">${formatUsdc(item.amount)} · {item.status.toLowerCase()}</p></div>)}
          </div>
        ) : <p className="py-6 text-sm text-slate-500">No transactions for this month.</p>}
      </Card>
    </AppShell>
  );
}
