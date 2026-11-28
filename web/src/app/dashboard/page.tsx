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
import { formatPkrAmount, formatUsdc } from "@/lib/format";
import { ArrowDownToLine, ArrowUpRight, HandCoins, QrCode } from "lucide-react";
import { TransactionReceiptButton } from "@/components/transaction-receipt";

type Transaction = { id: string; type: string; amount: string; status: string; txHash: string | null; explorerUrl?: string | null; createdAt: string; counterparty?: { name: string } | null; counterpartyLabel?: string | null; fiatAmount?: string | null; fiatCurrency?: string | null; fxRate?: string | null; feeAmount?: string | null };
type Invoice = {
  id: string;
  amount: string;
  description: string;
  status: "PENDING" | "PAID";
  txHash: string | null;
  explorerUrl?: string | null;
  createdAt: string;
};

function formatInvoiceAmount(amount: string): string {
  const baseUnits = BigInt(amount);
  const usdMinor = baseUnits / BigInt(10000);
  const whole = usdMinor / BigInt(100);
  const cents = (usdMinor % BigInt(100)).toString().padStart(2, "0");
  return `${new Intl.NumberFormat("en-US").format(whole)}.${cents}`;
}

export default function DashboardPage() {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [balance, setBalance] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activityError, setActivityError] = useState("");
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [invoiceModal, setInvoiceModal] = useState(false);
  const [invoiceAmount, setInvoiceAmount] = useState("");
  const [invoiceDescription, setInvoiceDescription] = useState("");
  const [invoiceLoading, setInvoiceLoading] = useState(false);
  const [invoiceError, setInvoiceError] = useState("");
  const [invoiceLink, setInvoiceLink] = useState("");
  const [copied, setCopied] = useState("");
  const [balanceCurrency, setBalanceCurrency] = useState<"USD" | "PKR">("USD");
  const [demoLoading, setDemoLoading] = useState(false);
  const [onboardingStep, setOnboardingStep] = useState(0);
  const [greeting, setGreeting] = useState("Welcome back");
  const [fxRate, setFxRate] = useState("280");

  useEffect(() => {
    const hour = new Date().getHours();
    setGreeting(hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening");
    fetch("/api/fx-rate")
      .then(async (response) => {
        if (!response.ok) return;
        const data = await response.json();
        if (/^\d+$/.test(String(data.fxRate)) && BigInt(data.fxRate) > BigInt(0)) {
          setFxRate(String(data.fxRate));
        }
      })
      .catch(() => {});
    if (!window.localStorage.getItem("neoremit_onboarding_done")) {
      setOnboardingStep(1);
    }

    let cancelled = false;
    const loadWithTimeout = async (url: string) => {
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 8000);
      try {
        return await fetch(url, { signal: controller.signal });
      } finally {
        window.clearTimeout(timeout);
      }
    };

    void Promise.all([
      loadWithTimeout("/api/balance"),
      loadWithTimeout("/api/transactions"),
      loadWithTimeout("/api/invoices"),
      loadWithTimeout("/api/rules"),
    ])
      .then(async ([balanceResponse, transactionResponse, invoiceResponse]) => {
        if (cancelled) return;
        if (
          balanceResponse.status === 401 ||
          transactionResponse.status === 401 ||
          invoiceResponse.status === 401
        ) {
          window.location.replace("/login");
          return;
        }

        const [balanceData, transactionData, invoiceData] =
          await Promise.all([
            balanceResponse.ok
              ? balanceResponse.json()
              : Promise.resolve({ balance: "0" }),
            transactionResponse.ok
              ? transactionResponse.json()
              : Promise.resolve({ transactions: [] }),
            invoiceResponse.ok
              ? invoiceResponse.json()
              : Promise.resolve({ invoices: [] }),
          ]);

        setBalance(balanceData.balance ?? "0");
        setTransactions(transactionData.transactions ?? []);
        setInvoices(invoiceData.invoices ?? []);
        if (!balanceResponse.ok) {
          setError("Balance is temporarily unavailable");
        }
      })
      .catch(() => {
        if (!cancelled) {
          setBalance("0");
          setError("Unable to load your account");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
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

  async function addDemoMoney() {
    setDemoLoading(true);
    setError("");
    setActivityError("");
    try {
      const response = await fetch("/api/deposit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: "500",
          currency: "USD",
          senderLabel: "Demo money",
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error ?? "Unable to add demo money");
        return;
      }
      setBalance(String(BigInt(balance ?? "0") + BigInt(data.amount)));
      const transactionResponse = await fetch("/api/transactions");
      if (!transactionResponse.ok) {
        setActivityError("Your deposit succeeded, but recent activity could not be refreshed.");
        return;
      }
      const transactionData = await transactionResponse.json();
      setTransactions(transactionData.transactions ?? []);
    } catch {
      setError("Unable to add demo money. Please try again.");
    } finally {
      setDemoLoading(false);
    }
  }

  const usd = balance ? formatUsdc(balance) : "0";
  const pkr = balance
    ? formatPkrAmount(BigInt(balance) * BigInt(fxRate) / BigInt(1000000))
    : "0";
  const activityDays = Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() - (6 - index));
    const dayTransactions = transactions.filter(
      (transaction) => new Date(transaction.createdAt).toDateString() === date.toDateString(),
    );
    return {
      date,
      inflow: dayTransactions
        .filter((transaction) => transaction.type === "DEPOSIT" || transaction.type === "TRANSFER_IN")
        .reduce((total, transaction) => total + BigInt(transaction.amount), BigInt(0)),
      outflow: dayTransactions
        .filter((transaction) => transaction.type === "TRANSFER_OUT" || transaction.type === "CASHOUT")
        .reduce((total, transaction) => total + BigInt(transaction.amount), BigInt(0)),
    };
  });
  const largestActivity = activityDays.reduce(
    (largest, day) => day.inflow > largest ? day.inflow : day.outflow > largest ? day.outflow : largest,
    BigInt(0),
  );

  return (
    <AppShell title={greeting} description="Here is where your money is today.">
      <div className="mb-5 flex flex-col gap-2 rounded-xl border border-blue-100 bg-blue-50/80 px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm font-medium text-blue-800">
          Demo mode: $500 deposit less a 1% fee ($5) credits $495. No real money.
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={addDemoMoney}
          disabled={demoLoading}
        >
          {demoLoading ? "Adding..." : "Add demo money"}
        </Button>
      </div>
      {error && <Card className="p-6 text-sm text-red-600">{error}</Card>}
      {!loading && !error && (
        <>
          <Card className="p-6">
            <div className="flex items-start justify-between">
              <p className="text-sm font-medium text-slate-500">Available balance</p>
              <div className="flex rounded-xl bg-slate-100 p-1">
                {(["USD", "PKR"] as const).map((currency) => (
                  <button
                    type="button"
                    key={currency}
                    onClick={() => setBalanceCurrency(currency)}
                    className={`rounded-lg px-2 py-1 text-xs font-semibold ${balanceCurrency === currency ? "bg-white text-blue-600 shadow-sm" : "text-slate-500"}`}
                  >
                    {currency}
                  </button>
                ))}
              </div>
            </div>
            {balanceCurrency === "USD" ? (
              <p className="mt-2 text-4xl font-medium tracking-tight text-slate-900">${usd} <span className="text-lg text-slate-400">USD</span></p>
            ) : (
              <p className="mt-2 text-4xl font-medium tracking-tight text-slate-900">PKR {pkr}</p>
            )}
            <p className="mt-1 text-sm text-slate-500">
              {balanceCurrency === "USD" ? `≈ PKR ${pkr}` : `≈ $${usd}`}
            </p>
            <div className="mt-5 grid grid-cols-3 gap-2 sm:flex sm:gap-3">
              <Link href="/send" className="min-w-0">
                <Button className="h-auto w-full flex-col gap-1 px-2 py-3 text-xs sm:w-auto sm:flex-row sm:px-4 sm:text-sm">
                  <ArrowUpRight className="h-4 w-4" /> Send
                </Button>
              </Link>
              <Link href="/cashout" className="min-w-0">
                <Button variant="outline" className="h-auto w-full flex-col gap-1 px-2 py-3 text-xs sm:w-auto sm:flex-row sm:px-4 sm:text-sm">
                  <ArrowDownToLine className="h-4 w-4" /> Cash out
                </Button>
              </Link>
              <Link href="/receive" className="min-w-0">
                <Button variant="outline" className="h-auto w-full flex-col gap-1 px-2 py-3 text-xs sm:w-auto sm:flex-row sm:px-4 sm:text-sm">
                  <QrCode className="h-4 w-4" /> Receive
                </Button>
              </Link>
              <Button variant="outline" type="button" onClick={() => setInvoiceModal(true)} className="h-auto w-full flex-col gap-1 px-2 py-3 text-xs sm:w-auto sm:flex-row sm:px-4 sm:text-sm">
                <HandCoins className="h-4 w-4" /> Request
              </Button>
            </div>
          </Card>
          <Card className="mt-5 p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-semibold tracking-tight text-slate-900">7-day activity</h2>
              <span className="text-xs text-slate-400">Last 7 days</span>
            </div>
            <div className="flex h-24 items-end gap-2">
              {activityDays.map((day) => {
                const inflowHeight = largestActivity > BigInt(0)
                  ? Number(day.inflow * BigInt(100) / largestActivity)
                  : 0;
                const outflowHeight = largestActivity > BigInt(0)
                  ? Number(day.outflow * BigInt(100) / largestActivity)
                  : 0;
                return (
                <div key={day.date.toISOString()} className="flex flex-1 flex-col items-center justify-end gap-2">
                  <div className="flex h-[72px] w-full items-end justify-center gap-1">
                    <div className="w-1/3 rounded-t bg-gradient-to-t from-blue-500 to-blue-200" style={{ height: `${inflowHeight}%` }} title={`Received $${formatUsdc(day.inflow)}`} />
                    <div className="w-1/3 rounded-t bg-gradient-to-t from-amber-500 to-amber-200" style={{ height: `${outflowHeight}%` }} title={`Sent $${formatUsdc(day.outflow)}`} />
                  </div>
                  <span className="text-[10px] text-slate-400">
                    {day.date.toLocaleDateString(undefined, { weekday: "short" })}
                  </span>
                </div>
                );
              })}
            </div>
            <div className="mt-3 flex gap-4 text-xs text-slate-500">
              <span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-blue-500" />Received</span>
              <span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-amber-500" />Sent</span>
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
                        <TechnicalDetails txHash={invoice.txHash} explorerUrl={invoice.explorerUrl} />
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
            {activityError && <p className="mb-3 text-sm text-amber-700">{activityError}</p>}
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
                    <TechnicalDetails txHash={transaction.txHash} explorerUrl={transaction.explorerUrl} />
                    <div className="mt-2"><TransactionReceiptButton transaction={transaction} /></div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </>
      )}
      <Modal
        open={onboardingStep > 0}
        title={`Welcome — step ${onboardingStep} of 3`}
        onClose={() => {
          window.localStorage.setItem("neoremit_onboarding_done", "true");
          setOnboardingStep(0);
        }}
      >
        <p className="text-sm text-slate-600">
          {onboardingStep === 1
            ? "Add demo money to see your balance."
            : onboardingStep === 2
              ? "Send money or create a payment request."
              : "Use rules and reserves to stay in control."}
        </p>
        <Button
          className="mt-5 w-full"
          type="button"
          onClick={() => {
            if (onboardingStep >= 3) {
              window.localStorage.setItem("neoremit_onboarding_done", "true");
              setOnboardingStep(0);
            } else {
              setOnboardingStep((step) => step + 1);
            }
          }}
        >
          {onboardingStep >= 3 ? "Start using NeoRemit" : "Next"}
        </Button>
      </Modal>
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
                placeholder="e.g. Monthly family support"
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
