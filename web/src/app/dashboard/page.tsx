"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TechnicalDetails } from "@/components/technical-details";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Toast } from "@/components/ui/toast";
import { formatUsdc } from "@/lib/format";

type Transaction = { id: string; type: string; amount: string; status: string; txHash: string | null; createdAt: string; counterparty?: { name: string } | null };
type Invoice = {
  id: string;
  amount: string;
  description: string;
  status: "PENDING" | "PAID";
  txHash: string | null;
  createdAt: string;
};

function formatInvoiceAmount(amount: string): string {
  const baseUnits = BigInt(amount);
  const usdMinor = baseUnits / BigInt(10000);
  const whole = usdMinor / BigInt(100);
  const cents = (usdMinor % BigInt(100)).toString().padStart(2, "0");
  return `${whole}.${cents}`;
}

export default function DashboardPage() {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [balance, setBalance] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [invoiceModal, setInvoiceModal] = useState(false);
  const [invoiceAmount, setInvoiceAmount] = useState("");
  const [invoiceDescription, setInvoiceDescription] = useState("");
  const [invoiceLoading, setInvoiceLoading] = useState(false);
  const [invoiceError, setInvoiceError] = useState("");
  const [invoiceLink, setInvoiceLink] = useState("");
  const [copied, setCopied] = useState("");

  useEffect(() => {
    Promise.all([
      fetch("/api/balance"),
      fetch("/api/transactions"),
      fetch("/api/invoices"),
    ])
      .then(async ([balanceResponse, transactionResponse, invoiceResponse]) => {
        if (
          balanceResponse.status === 401 ||
          transactionResponse.status === 401 ||
          invoiceResponse.status === 401
        ) {
          window.location.href = "/login";
          return;
        }
        const balanceData = await balanceResponse.json();
        const transactionData = await transactionResponse.json();
        const invoiceData = await invoiceResponse.json();
        setBalance(balanceData.balance ?? null);
        setTransactions(transactionData.transactions ?? []);
        setInvoices(invoiceData.invoices ?? []);
      })
      .catch(() => setError("Unable to load your account"))
      .finally(() => setLoading(false));
  }, []);

  async function createInvoice(event: React.FormEvent) {
    event.preventDefault();
    setInvoiceLoading(true);
    setInvoiceError("");
    setInvoiceLink("");
    setCopied("");
    const response = await fetch("/api/invoices", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        amount: invoiceAmount,
        description: invoiceDescription,
      }),
    });
    const data = await response.json();
    setInvoiceLoading(false);
    if (!response.ok) {
      setInvoiceError(data.error ?? "Unable to create invoice");
      return;
    }
    setInvoices((current) => [data.invoice, ...current]);
    setInvoiceAmount("");
    setInvoiceDescription("");
    setInvoiceLink(data.shareUrl);
  }

  async function copyInvoiceLink(link: string) {
    await navigator.clipboard.writeText(`${window.location.origin}${link}`);
    setCopied("Payment link copied");
  }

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
              <Button variant="outline" type="button" onClick={() => setInvoiceModal(true)}>
                Request payment
              </Button>
            </div>
          </Card>
          <Card className="mt-5 p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-semibold tracking-tight text-slate-900">Payment requests</h2>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setInvoiceModal(true)}
              >
                New invoice
              </Button>
            </div>
            {invoices.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">
                No payment requests yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {invoices.slice(0, 5).map((invoice) => (
                  <div key={invoice.id} className="flex items-center justify-between gap-3 py-4">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-800">
                        {invoice.description}
                      </p>
                      <p className="mt-1 text-xs text-slate-400">
                        ${formatInvoiceAmount(invoice.amount)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge tone={invoice.status === "PAID" ? "green" : "amber"}>
                        {invoice.status.toLowerCase()}
                      </Badge>
                      {invoice.status === "PENDING" && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            copyInvoiceLink(`/pay/${invoice.id}`)
                          }
                        >
                          Copy link
                        </Button>
                      )}
                      {invoice.status === "PAID" && (
                        <TechnicalDetails txHash={invoice.txHash} />
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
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
      <Modal
        open={invoiceModal}
        title="Request payment"
        onClose={() => {
          setInvoiceModal(false);
          setInvoiceLink("");
        }}
      >
        {invoiceLink ? (
          <div>
            <p className="mb-3 text-sm text-slate-500">
              Share this payment link:
            </p>
            <div className="flex gap-2">
              <Input readOnly value={`${window.location.origin}${invoiceLink}`} />
              <Button
                type="button"
                variant="outline"
                onClick={() => copyInvoiceLink(invoiceLink)}
              >
                Copy
              </Button>
            </div>
          </div>
        ) : (
          <form className="space-y-4" onSubmit={createInvoice}>
            <label className="block text-sm font-medium text-slate-700">
              Amount (USD)
              <Input
                className="mt-1.5"
                inputMode="decimal"
                placeholder="0.00"
                value={invoiceAmount}
                onChange={(event) => setInvoiceAmount(event.target.value)}
                required
              />
            </label>
            <label className="block text-sm font-medium text-slate-700">
              Description
              <Input
                className="mt-1.5"
                placeholder="e.g. Laptop repair"
                value={invoiceDescription}
                onChange={(event) => setInvoiceDescription(event.target.value)}
                required
              />
            </label>
            <Button className="w-full" type="submit" disabled={invoiceLoading}>
              {invoiceLoading ? "Creating..." : "Create payment link"}
            </Button>
          </form>
        )}
      </Modal>
      <Toast message={invoiceError} tone="error" onClose={() => setInvoiceError("")} />
      <Toast message={copied} onClose={() => setCopied("")} />
    </AppShell>
  );
}
