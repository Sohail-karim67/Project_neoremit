"use client";

import { useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Toast } from "@/components/ui/toast";
import { TechnicalDetails } from "@/components/technical-details";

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

  useEffect(() => {
    if (!/^\d+(?:\.\d{1,2})?$/.test(amount) || Number(amount) <= 0) {
      setFeeEstimate(null);
      return;
    }

    const timeout = window.setTimeout(async () => {
      setFeeLoading(true);
      try {
        const response = await fetch(
          `/api/fees?amount=${encodeURIComponent(amount)}`,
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
  }, [amount]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true); setError(""); setMessage(""); setTxHash(null);
    const response = await fetch("/api/transfer", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recipient, amount }),
    });
    const data = await response.json();
    setLoading(false);
    if (!response.ok) { setError(data.error ?? "Transfer failed"); return; }
    setTxHash(data.txHash);
    setMessage(`Sent ${data.amount} USD-equivalent successfully`);
  }

  return (
    <AppShell title="Send money" description="Send to a NeoRemit account or wallet.">
      <Card className="mx-auto max-w-xl p-5 sm:p-6">
        <form onSubmit={submit} className="space-y-5">
          <label className="block text-sm font-medium text-slate-700">Recipient email or wallet
            <Input className="mt-1.5" value={recipient} onChange={(event) => setRecipient(event.target.value)} placeholder="friend@example.com" required />
          </label>
          <label className="block text-sm font-medium text-slate-700">Amount
            <div className="mt-1.5 flex overflow-hidden rounded-xl border border-slate-200 bg-white focus-within:border-blue-400 focus-within:ring-4 focus-within:ring-blue-100">
              <input className="h-12 min-w-0 flex-1 px-4 outline-none" value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="decimal" placeholder="0.00" required />
              <span className="flex items-center pr-4 text-sm font-semibold text-slate-500">USD</span>
            </div>
          </label>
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
