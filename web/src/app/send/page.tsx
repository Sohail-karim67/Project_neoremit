"use client";

import { useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Toast } from "@/components/ui/toast";
import { TechnicalDetails } from "@/components/technical-details";
import { formatPkrAmount } from "@/lib/format";

export default function SendPage() {
  const [recipient, setRecipient] = useState("");
  const [amount, setAmount] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [txHash, setTxHash] = useState<string | null>(null);
  const [feeEstimate, setFeeEstimate] = useState<{
    neoRemitCostUsd: string;
    youSaved: { low: string; high: string };
    traditionalCostRangeUsd: { low: string; high: string };
    disclaimer: string;
  } | null>(null);
  const [feeLoading, setFeeLoading] = useState(false);
  const [currency, setCurrency] = useState<"USD" | "PKR">("USD");
  const [recipientName, setRecipientName] = useState("");
  const [recipientConfirmed, setRecipientConfirmed] = useState(false);
  const [balance, setBalance] = useState<bigint | null>(null);
  const [recentRecipients, setRecentRecipients] = useState<string[]>([]);
  const [fxRate, setFxRate] = useState(280);

  useEffect(() => {
    fetch("/api/balance")
      .then(async (response) => {
        if (!response.ok) return;
        const data = await response.json();
        setBalance(BigInt(data.balance ?? "0"));
      })
      .catch(() => {});
    fetch("/api/fx-rate")
      .then(async (response) => {
        if (!response.ok) return;
        const data = await response.json();
        const rate = Number(data.fxRate);
        if (Number.isFinite(rate) && rate > 0) setFxRate(rate);
      })
      .catch(() => {});
    const saved = window.localStorage.getItem("neoremit_recent_recipients");
    if (saved) {
      try { setRecentRecipients(JSON.parse(saved) as string[]); } catch {}
    }
  }, []);

  useEffect(() => {
    const usdAmount =
      currency === "USD"
        ? amount
        : amount
          ? (Number(amount) / fxRate).toFixed(2)
          : "";
    if (!/^\d+(?:\.\d{1,2})?$/.test(usdAmount) || Number(usdAmount) <= 0) {
      setFeeEstimate(null);
      return;
    }

    const timeout = window.setTimeout(async () => {
      setFeeLoading(true);
      try {
        const response = await fetch(
          `/api/fees?amount=${encodeURIComponent(usdAmount)}`,
        );
        if (response.ok) {
          setFeeEstimate(await response.json());
        } else {
          setFeeEstimate(null);
        }
      } finally {
        setFeeLoading(false);
      }
    }, 300);
    return () => window.clearTimeout(timeout);
  }, [amount, currency, fxRate]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true); setError(""); setMessage(""); setTxHash(null);
    if (!recipientConfirmed) {
      setLoading(false);
      setError("Confirm the recipient before sending.");
      return;
    }
    const usdAmount =
      currency === "USD"
        ? amount
        : (Number(amount || 0) / fxRate).toFixed(2);
    const usdBaseUnits =
      BigInt(Math.round(Number(usdAmount) * 1000000));
    if (balance !== null && usdBaseUnits > balance) {
      setLoading(false);
      setError("You do not have enough balance.");
      return;
    }
    const response = await fetch("/api/transfer", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recipient, amount: usdAmount }),
    });
    const data = await response.json();
    setLoading(false);
    if (!response.ok) { setError(data.error ?? "Transfer failed"); return; }
    setTxHash(data.txHash);
    setMessage(`Sent ${data.amount} USD-equivalent successfully`);
    const next = [
      recipient,
      ...recentRecipients.filter((item) => item !== recipient),
    ].slice(0, 5);
    setRecentRecipients(next);
    window.localStorage.setItem(
      "neoremit_recent_recipients",
      JSON.stringify(next),
    );
  }

  return (
    <AppShell title="Send money" description="Send to a NeoRemit account.">
      <Card className="mx-auto max-w-xl p-5 sm:p-6">
        <form onSubmit={submit} className="space-y-5">
          <label className="block text-sm font-medium text-slate-700">Recipient email
            <div className="mt-1.5 flex gap-2">
              <Input
                value={recipient}
                onChange={(event) => {
                  setRecipient(event.target.value);
                  setRecipientConfirmed(false);
                  setRecipientName("");
                }}
                placeholder="friend@example.com"
                required
              />
              <Button
                type="button"
                variant="outline"
                onClick={async () => {
                  setError("");
                  setRecipientName("");
                  setRecipientConfirmed(false);
                  const response = await fetch(
                    `/api/users/lookup?email=${encodeURIComponent(recipient)}`,
                  );
                  const data = await response.json();
                  if (!response.ok) {
                    setError(data.error ?? "Recipient not found");
                    return;
                  }
                  setRecipientName(data.recipient.name);
                  setRecipientConfirmed(true);
                }}
              >
                Check
              </Button>
            </div>
          </label>
          {recipientConfirmed && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3">
              <p className="text-sm font-semibold text-emerald-800">
                Confirm recipient: {recipientName}
              </p>
              <p className="text-xs text-emerald-700">{recipient}</p>
            </div>
          )}
          {recentRecipients.length > 0 && (
            <div>
              <p className="mb-2 text-xs font-medium text-slate-500">Recent recipients</p>
              <div className="flex flex-wrap gap-2">
                {recentRecipients.map((email) => (
                  <button
                    type="button"
                    key={email}
                    onClick={() => {
                      setRecipient(email);
                      setRecipientConfirmed(false);
                    }}
                    className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-600 hover:border-blue-300 focus:outline-none focus:ring-4 focus:ring-blue-100"
                  >
                    {email}
                  </button>
                ))}
              </div>
            </div>
          )}
          <label className="block text-sm font-medium text-slate-700">Amount
            <div className="mt-1.5 flex overflow-hidden rounded-xl border border-slate-200 bg-white focus-within:border-blue-400 focus-within:ring-4 focus-within:ring-blue-100">
              <input
                className="h-12 min-w-0 flex-1 px-4 outline-none"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                inputMode="decimal"
                placeholder="0.00"
                required
              />
              <button
                type="button"
                aria-label="Switch currency"
                onClick={() => setCurrency((current) => current === "USD" ? "PKR" : "USD")}
                className="flex items-center pr-4 text-sm font-semibold text-blue-600"
              >
                {currency}
              </button>
            </div>
          </label>
          <div>
            <p className="mb-2 text-xs font-medium text-slate-500">Quick amount</p>
            <div className="flex flex-wrap gap-2">
              {[25, 50, 100, 250].map((quickAmount) => (
                <button
                  type="button"
                  key={quickAmount}
                  onClick={() => setAmount(currency === "USD" ? String(quickAmount) : String(quickAmount * fxRate))}
                  className="rounded-full border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:border-blue-300 focus:outline-none focus:ring-4 focus:ring-blue-100"
                >
                  {currency} {quickAmount}
                </button>
              ))}
            </div>
            {amount && currency === "PKR" && (
              <p className="mt-2 text-xs text-slate-500">
                ≈ USD {(Number(amount) / fxRate).toFixed(2)}
              </p>
            )}
          </div>
          {feeLoading && (
            <p className="text-sm text-slate-400">Estimating fees...</p>
          )}
          {feeEstimate && (
            <div className="rounded-2xl border border-blue-100 bg-blue-50/70 p-4">
              <p className="text-sm font-semibold text-slate-800">
                You could save ${feeEstimate.youSaved.low}–$
                {feeEstimate.youSaved.high}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Estimated NeoRemit cost: ${feeEstimate.neoRemitCostUsd}
                {" · "}
                Traditional estimate: $
                {feeEstimate.traditionalCostRangeUsd.low}–$
                {feeEstimate.traditionalCostRangeUsd.high}
              </p>
              <p className="mt-2 text-[11px] leading-4 text-slate-400">
                {feeEstimate.disclaimer}
              </p>
            </div>
          )}
          <Button className="w-full" type="submit" disabled={loading}>{loading ? "Sending..." : "Send money"}</Button>
        </form>
        {txHash && <TechnicalDetails txHash={txHash} />}
      </Card>
      <Toast message={message} onClose={() => setMessage("")} />
      <Toast message={error} tone="error" onClose={() => setError("")} />
    </AppShell>
  );
}
