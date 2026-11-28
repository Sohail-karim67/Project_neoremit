"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { ArrowLeftRight, CreditCard, Landmark } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Toast } from "@/components/ui/toast";
import { TechnicalDetails } from "@/components/technical-details";

type PublicInvoice = {
  id: string;
  amount: string;
  description: string;
  status: "PENDING" | "PAID";
  ownerName: string;
  paidAt: string | null;
  txHash: string | null;
  explorerUrl: string | null;
};

function formatBaseUnits(amount: string): string {
  const baseUnits = BigInt(amount);
  const usdMinor = baseUnits / BigInt(10000);
  const whole = usdMinor / BigInt(100);
  const cents = (usdMinor % BigInt(100)).toString().padStart(2, "0");
  return `${new Intl.NumberFormat("en-US").format(whole)}.${cents}`;
}

export default function PayInvoicePage() {
  const params = useParams<{ id: string }>();
  const [invoice, setInvoice] = useState<PublicInvoice | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<"simulated_card" | "simulated_bank">("simulated_card");
  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState("");
  const [txHash, setTxHash] = useState<string | null>(null);
  const [explorerUrl, setExplorerUrl] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/invoices/public/${params.id}`)
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error ?? "Invoice not found");
        setInvoice(data.invoice);
        setTxHash(data.invoice.txHash);
        setExplorerUrl(data.invoice.explorerUrl);
      })
      .catch((reason: unknown) =>
        setError(reason instanceof Error ? reason.message : "Invoice not found"),
      )
      .finally(() => setLoading(false));
  }, [params.id]);

  async function pay() {
    if (!invoice) return;
    setPaying(true);
    setError("");
    try {
      const response = await fetch(`/api/invoices/public/${invoice.id}/pay`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paymentMethod }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(
          typeof data.error === "string" && response.status < 500
            ? data.error
            : "Payment could not be completed. Please try again later.",
        );
        return;
      }
      setTxHash(data.invoice.txHash);
      setExplorerUrl(data.explorerUrl);
      setInvoice((current) =>
        current ? { ...current, status: "PAID", paidAt: new Date().toISOString() } : current,
      );
    } catch {
      setError("Payment could not be completed. Please try again later.");
    } finally {
      setPaying(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#f7f9fc] px-4 py-10 text-[#1e293b]">
      <div className="mx-auto max-w-md">
        <div className="mb-6 flex items-center gap-2 font-bold tracking-tight">
          <ArrowLeftRight className="h-7 w-7 text-blue-500" />
          NeoRemit
        </div>
        {loading ? (
          <Card className="p-6 text-sm text-slate-500">Loading invoice...</Card>
        ) : !invoice ? (
          <Card className="p-6 text-sm text-red-600">{error || "Invoice not found"}</Card>
        ) : (
          <Card className="p-5 sm:p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm text-slate-500">Payment request from</p>
                <h1 className="mt-1 text-xl font-semibold tracking-tight">{invoice.ownerName}</h1>
              </div>
              <Badge tone={invoice.status === "PAID" ? "green" : "amber"}>
                {invoice.status === "PAID" ? "Paid" : "Pending"}
              </Badge>
            </div>
            <p className="mt-6 text-sm text-slate-500">Description</p>
            <p className="mt-1 font-medium text-slate-800">{invoice.description}</p>
            <p className="mt-6 text-4xl font-medium tracking-tight">
              ${formatBaseUnits(invoice.amount)}
            </p>
            {invoice.status === "PENDING" ? (
              <>
                <div className="mt-6 grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod("simulated_card")}
                    className={`flex h-20 flex-col items-center justify-center rounded-xl border ${paymentMethod === "simulated_card" ? "border-blue-400 bg-blue-50 text-blue-700" : "border-slate-200 bg-white text-slate-600"}`}
                  >
                    <CreditCard className="mb-1 h-5 w-5" />
                    <span className="text-xs font-semibold">Simulated card</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod("simulated_bank")}
                    className={`flex h-20 flex-col items-center justify-center rounded-xl border ${paymentMethod === "simulated_bank" ? "border-blue-400 bg-blue-50 text-blue-700" : "border-slate-200 bg-white text-slate-600"}`}
                  >
                    <Landmark className="mb-1 h-5 w-5" />
                    <span className="text-xs font-semibold">Simulated bank</span>
                  </button>
                </div>
                <Button className="mt-4 w-full" onClick={pay} disabled={paying}>
                  {paying ? "Processing payment..." : "Pay securely"}
                </Button>
              </>
            ) : (
              <div className="mt-6 rounded-xl bg-emerald-50 p-4 text-sm font-medium text-emerald-700">
                This invoice is paid.
              </div>
            )}
            <TechnicalDetails txHash={txHash} explorerUrl={explorerUrl} />
          </Card>
        )}
      </div>
      <Toast message={error} tone="error" onClose={() => setError("")} />
    </main>
  );
}
