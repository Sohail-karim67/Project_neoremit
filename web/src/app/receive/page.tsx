"use client";

import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";

import { AppShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Toast } from "@/components/ui/toast";

type ReceiveDetails = {
  walletAddress: string;
  bank: { accountNumber: string; routingNumber: string; bankName: string };
};

export default function ReceivePage() {
  const [details, setDetails] = useState<ReceiveDetails | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/receive")
      .then(async (response) => {
        if (response.status === 401) { window.location.replace("/login"); return; }
        const data = await response.json();
        if (!response.ok) throw new Error(data.error ?? "Unable to load receive details");
        setDetails(data);
      })
      .catch(() => setError("Unable to load receive details."));
  }, []);

  async function copy(value: string) {
    await navigator.clipboard.writeText(value);
    setMessage("Copied to clipboard.");
  }

  return (
    <AppShell title="Receive money" description="Share your wallet address or simulated US account details.">
      {details ? (
        <div className="grid gap-5 md:grid-cols-2">
          <Card className="flex flex-col items-center p-6 text-center">
            <h2 className="font-semibold text-slate-900">Your Avalanche wallet</h2>
            <p className="mt-1 text-sm text-slate-500">Scan the QR code or copy your address.</p>
            <div className="mt-5 rounded-2xl bg-white p-3 ring-1 ring-slate-200"><QRCodeSVG value={details.walletAddress} size={192} includeMargin /></div>
            <code className="mt-4 w-full break-all rounded-xl bg-slate-50 p-3 text-xs">{details.walletAddress}</code>
            <Button className="mt-4 w-full" variant="outline" onClick={() => void copy(details.walletAddress)}>Copy wallet address</Button>
          </Card>
          <Card className="p-6">
            <h2 className="font-semibold text-slate-900">Simulated US account</h2>
            <p className="mt-1 text-sm text-slate-500">Demo details only — not a real bank account.</p>
            <dl className="mt-5 space-y-4 text-sm">
              <div><dt className="text-slate-500">Bank</dt><dd className="mt-1 font-medium">{details.bank.bankName}</dd></div>
              <div><dt className="text-slate-500">Account number</dt><dd className="mt-1 font-mono font-semibold">{details.bank.accountNumber}</dd></div>
              <div><dt className="text-slate-500">Routing number</dt><dd className="mt-1 font-mono font-semibold">{details.bank.routingNumber}</dd></div>
            </dl>
            <Button className="mt-5 w-full" variant="outline" onClick={() => void copy(details.bank.accountNumber)}>Copy account number</Button>
          </Card>
        </div>
      ) : <Card className="p-5 text-sm text-slate-500">Loading receive details...</Card>}
      {error && <Toast message={error} tone="error" onClose={() => setError("")} />}
      {message && <Toast message={message} onClose={() => setMessage("")} />}
    </AppShell>
  );
}
