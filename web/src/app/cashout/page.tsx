"use client";

import { useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Toast } from "@/components/ui/toast";
import { TechnicalDetails } from "@/components/technical-details";
import { Modal } from "@/components/ui/modal";
import { formatPkrAmount, formatUsdAmount } from "@/lib/format";

const BANKS = [
  ["HBL", "HABB"], ["UBL", "UNIL"], ["MCB", "MUCB"], ["Allied Bank", "ABPA"],
  ["Bank Alfalah", "ALFH"], ["Meezan Bank", "MEZN"], ["Faysal Bank", "FAYS"],
  ["Standard Chartered Pakistan", "SCBL"], ["Askari Bank", "ASC"], ["Bank of Punjab", "BPUN"],
  ["Habib Metropolitan", "HMB"], ["Soneri Bank", "SONE"], ["JS Bank", "JSBL"],
  ["Silk Bank", "SAUD"], ["NBP", "NBPA"], ["Samba Bank", "SAMB"],
  ["Easypaisa", "EASY"], ["JazzCash", "JAZZ"],
] as const;

type Beneficiary = { title: string; bank: string; iban: string };

export default function CashoutPage() {
  const [amount, setAmount] = useState("");
  const [bankName, setBankName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [cashoutId, setCashoutId] = useState("");
  const [status, setStatus] = useState("PENDING");
  const [txHash, setTxHash] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [accountTitle, setAccountTitle] = useState("");
  const [saveBeneficiary, setSaveBeneficiary] = useState(false);
  const [beneficiaries, setBeneficiaries] = useState<Beneficiary[]>([]);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [fxRate, setFxRate] = useState(280);
  const selectedBankCode =
    BANKS.find(([name]) => name === bankName)?.[1] ?? "";
  const ibanCode = accountNumber.length >= 8
    ? accountNumber.slice(4, 8)
    : "";
  const bankMismatch =
    selectedBankCode !== "" &&
    ibanCode.length === 4 &&
    ibanCode !== selectedBankCode;
  const ibanValid = /^PK\d{2}[A-Z]{4}\d{16}$/.test(accountNumber);

  function formatIban(value: string) {
    const compact = value.replace(/\s/g, "").toUpperCase();
    setAccountNumber(compact.slice(0, 24));
  }

  useEffect(() => {
    const saved = window.localStorage.getItem("neoremit_beneficiaries");
    if (saved) {
      try { setBeneficiaries(JSON.parse(saved) as Beneficiary[]); } catch {}
    }
  }, []);

  useEffect(() => {
    fetch("/api/fx-rate")
      .then(async (response) => {
        if (!response.ok) return;
        const data = await response.json();
        const rate = Number(data.fxRate);
        if (Number.isFinite(rate) && rate > 0) setFxRate(rate);
      })
      .catch(() => {});
  }, []);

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

  async function submit() {
    setLoading(true); setError("");
    const response = await fetch("/api/cashout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ amount, bankName, accountNumber, accountTitle }),
    });
    const data = await response.json();
    setLoading(false);
    if (!response.ok) { setError(data.error ?? "Cashout failed"); return; }
    setCashoutId(data.id);
    setStatus(data.status);
    setTxHash(data.txHash);
    setReviewOpen(false);
    if (saveBeneficiary) {
      const next = [
        { title: accountTitle, bank: bankName, iban: accountNumber },
        ...beneficiaries,
      ].slice(0, 6);
      setBeneficiaries(next);
      window.localStorage.setItem(
        "neoremit_beneficiaries",
        JSON.stringify(next),
      );
    }
  }

  const stepIndex = status === "COMPLETED" ? 2 : status === "PROCESSING" ? 1 : 0;

  return (
    <AppShell title="Cash out" description="Move funds to a Pakistani bank account.">
      <div className="grid gap-5 lg:grid-cols-[1fr_0.7fr]">
        <Card className="p-5 sm:p-6">
          {beneficiaries.length > 0 && (
            <div className="mb-5">
              <p className="mb-2 text-sm font-medium text-slate-700">Saved beneficiaries</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {beneficiaries.map((beneficiary) => (
                  <button
                    type="button"
                    key={`${beneficiary.title}-${beneficiary.iban}`}
                    onClick={() => {
                      setAccountTitle(beneficiary.title);
                      setBankName(beneficiary.bank);
                      setAccountNumber(beneficiary.iban);
                    }}
                    className="rounded-xl border border-slate-200 bg-white p-3 text-left hover:border-blue-300 focus:outline-none focus:ring-4 focus:ring-blue-100"
                  >
                    <span className="font-semibold text-slate-800">{beneficiary.title}</span>
                    <span className="mt-1 block text-xs text-slate-500">{beneficiary.bank} · ****{beneficiary.iban.slice(-4)}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (!ibanValid) {
                setError("Enter a valid Pakistani IBAN");
                return;
              }
              if (bankMismatch) {
                setError("The IBAN bank code does not match the selected bank");
                return;
              }
              if (!accountTitle.trim()) {
                setError("Enter an account title");
                return;
              }
              setReviewOpen(true);
            }}
            className="space-y-4"
          >
            <label className="block text-sm font-medium text-slate-700">Amount
              <Input className="mt-1.5" value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="decimal" placeholder="0.00" required />
            </label>
            <label className="block text-sm font-medium text-slate-700">Account title
              <Input className="mt-1.5" value={accountTitle} onChange={(event) => setAccountTitle(event.target.value)} placeholder="Full account name" required />
            </label>
            <label className="block text-sm font-medium text-slate-700">Bank or wallet
              <select
                className="mt-1.5 h-12 w-full rounded-xl border border-slate-200 bg-white px-3 text-slate-800 focus:border-blue-400 focus:outline-none focus:ring-4 focus:ring-blue-100"
                value={bankName}
                onChange={(event) => setBankName(event.target.value)}
                required
              >
                <option value="">Search or select a bank</option>
                {BANKS.map(([name, code]) => (
                  <option value={name} key={code}>{name}</option>
                ))}
              </select>
            </label>
            {bankName && (
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-blue-100 font-bold text-blue-700">
                  {bankName.split(" ").map((word) => word[0]).join("").slice(0, 2)}
                </span>
                {bankName}
              </div>
            )}
            <label className="block text-sm font-medium text-slate-700">Pakistani IBAN
              <Input className="mt-1.5 font-mono" value={accountNumber} onChange={(event) => formatIban(event.target.value)} placeholder="PK36HABB0000000000000001" required />
            </label>
            {accountNumber && !ibanValid && (
              <p className="text-xs text-red-600">Use PK + 2 digits + 4-letter bank code + 16 digits.</p>
            )}
            {bankMismatch && (
              <p className="text-xs text-amber-700">The IBAN bank code does not match the selected bank.</p>
            )}
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={saveBeneficiary} onChange={(event) => setSaveBeneficiary(event.target.checked)} />
              Save this beneficiary
            </label>
            <Button className="w-full" type="submit" disabled={loading || !ibanValid || bankMismatch || !accountTitle.trim()}>{loading ? "Submitting..." : "Review cashout"}</Button>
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
      <Modal
        open={reviewOpen}
        title="Review cashout"
        onClose={() => setReviewOpen(false)}
      >
        <div className="space-y-3 text-sm">
          <div className="flex justify-between"><span className="text-slate-500">Amount</span><span className="font-semibold">{formatUsdAmount((Number(amount || 0) * 1000000).toString())}</span></div>
          <div className="flex justify-between"><span className="text-slate-500">In PKR</span><span className="font-semibold">PKR {formatPkrAmount((Number(amount || 0) * fxRate).toFixed(0))}</span></div>
          <div className="flex justify-between"><span className="text-slate-500">Fee</span><span>$1.00</span></div>
          <div className="flex justify-between"><span className="text-slate-500">Exchange rate</span><span>PKR {fxRate} / USD</span></div>
          <div className="flex justify-between"><span className="text-slate-500">Estimated arrival</span><span>Within minutes</span></div>
          <div className="flex justify-between"><span className="text-slate-500">Bank</span><span className="font-medium">{bankName}</span></div>
          <div className="flex justify-between"><span className="text-slate-500">Account</span><span className="font-mono">****{accountNumber.slice(-4)}</span></div>
          <Button className="mt-3 w-full" type="button" onClick={submit} disabled={loading}>
            {loading ? "Submitting..." : "Confirm cashout"}
          </Button>
        </div>
      </Modal>
      <Toast message={error} tone="error" onClose={() => setError("")} />
    </AppShell>
  );
}
