"use client";

import { useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Toast } from "@/components/ui/toast";
import { TechnicalDetails } from "@/components/technical-details";

export default function CashoutPage() {
  const [amount, setAmount] = useState("");
  const [bankName, setBankName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [cashoutId, setCashoutId] = useState("");
  const [status, setStatus] = useState("PENDING");
  const [txHash, setTxHash] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!cashoutId || status === "COMPLETED") return;
    const interval = window.setInterval(async () => {
      const response = await fetch(`/api/cashout/${cashoutId}`);
      if (response.ok) {
        const data = await response.json();
        setStatus(data.status);
        if (data.status === "COMPLETED") window.clearInterval(interval);
      }
    }, 3000);
    return () => window.clearInterval(interval);
  }, [cashoutId, status]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true); setError("");
    const response = await fetch("/api/cashout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ amount, bankName, accountNumber }),
    });
    const data = await response.json();
    setLoading(false);
    if (!response.ok) { setError(data.error ?? "Cashout failed"); return; }
    setCashoutId(data.id);
    setStatus(data.status);
    setTxHash(data.txHash);
  }

  const stepIndex = status === "COMPLETED" ? 2 : status === "PROCESSING" ? 1 : 0;

  return (
    <AppShell title="Cash out" description="Move funds to a Pakistani bank account.">
      <div className="grid gap-5 lg:grid-cols-[1fr_0.7fr]">
        <Card className="p-5 sm:p-6">
          <form onSubmit={submit} className="space-y-4">
            <label className="block text-sm font-medium text-slate-700">Amount
              <Input className="mt-1.5" value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="decimal" placeholder="0.00" required />
            </label>
            <label className="block text-sm font-medium text-slate-700">Bank name
              <Input className="mt-1.5" value={bankName} onChange={(event) => setBankName(event.target.value)} placeholder="HBL, Meezan, UBL..." required />
            </label>
            <label className="block text-sm font-medium text-slate-700">Pakistani IBAN
              <Input className="mt-1.5" value={accountNumber} onChange={(event) => setAccountNumber(event.target.value.toUpperCase())} placeholder="PK36..." required />
            </label>
            <Button className="w-full" type="submit" disabled={loading}>{loading ? "Submitting..." : "Request cashout"}</Button>
          </form>
        </Card>
        <Card className="p-5 sm:p-6">
          <div className="mb-5 flex items-center justify-between">
            <h2 className="font-semibold tracking-tight text-slate-900">Status</h2>
            {cashoutId && <Badge tone={status === "COMPLETED" ? "green" : "amber"}>{status.toLowerCase()}</Badge>}
          </div>
          {!cashoutId ? (
            <p className="text-sm text-slate-500">Submit a cashout request to track it here.</p>
          ) : (
            <ol className="space-y-5">
              {["Requested", "Processing", "Completed"].map((step, index) => (
                <li key={step} className="flex items-center gap-3">
                  <span className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-semibold ${index <= stepIndex ? "bg-blue-500 text-white" : "bg-slate-100 text-slate-400"}`}>{index + 1}</span>
                  <span className={index <= stepIndex ? "font-medium text-slate-800" : "text-slate-400"}>{step}</span>
                </li>
              ))}
            </ol>
          )}
          <TechnicalDetails txHash={txHash} />
        </Card>
      </div>
      <Toast message={error} tone="error" onClose={() => setError("")} />
    </AppShell>
  );
}
