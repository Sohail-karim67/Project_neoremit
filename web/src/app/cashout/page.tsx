"use client";

import { useEffect, useMemo, useState } from "react";
import { Banknote, CheckCircle2, Landmark, Smartphone } from "lucide-react";

import { AppShell } from "@/components/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { TechnicalDetails } from "@/components/technical-details";
import { Toast } from "@/components/ui/toast";
import { formatPkrAmount, formatUsdAmount } from "@/lib/format";
import { TransactionReceiptButton, type ReceiptTransaction } from "@/components/transaction-receipt";

const BANKS = [
  ["HBL", "HABB"], ["UBL", "UNIL"], ["MCB", "MUCB"], ["Allied Bank", "ABPA"],
  ["Bank Alfalah", "ALFH"], ["Meezan Bank", "MEZN"], ["Faysal Bank", "FAYS"],
  ["Standard Chartered Pakistan", "SCBL"], ["Askari Bank", "ASC"], ["Bank of Punjab", "BPUN"],
  ["Habib Metropolitan", "HMB"], ["Soneri Bank", "SONE"], ["JS Bank", "JSBL"],
  ["NBP", "NBPA"], ["Samba Bank", "SAMB"],
] as const;
const METHODS = [
  { value: "BANK", label: "Bank account", detail: "Transfer to a Pakistani bank", icon: Landmark },
  { value: "JAZZCASH", label: "JazzCash", detail: "Mobile wallet payout", icon: Smartphone },
  { value: "EASYPAISA", label: "Easypaisa", detail: "Mobile wallet payout", icon: Banknote },
] as const;
type Method = (typeof METHODS)[number]["value"];
type Beneficiary = {
  id: string;
  method: Method;
  title: string;
  bankName: string;
  accountNumberMasked: string;
};

function parseUsdBaseUnits(value: string): bigint | null {
  if (!/^\d+(?:\.\d{1,6})?$/.test(value.trim())) return null;
  const [whole, fraction = ""] = value.trim().split(".");
  const base = BigInt(whole) * BigInt(1000000) + BigInt(fraction.padEnd(6, "0"));
  return base > BigInt(0) ? base : null;
}

export default function CashoutPage() {
  const [method, setMethod] = useState<Method>("BANK");
  const [amount, setAmount] = useState("");
  const [bankName, setBankName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [accountTitle, setAccountTitle] = useState("");
  const [beneficiaries, setBeneficiaries] = useState<Beneficiary[]>([]);
  const [selectedBeneficiary, setSelectedBeneficiary] = useState<Beneficiary | null>(null);
  const [saveBeneficiary, setSaveBeneficiary] = useState(false);
  const [fxRate, setFxRate] = useState("280");
  const [reviewOpen, setReviewOpen] = useState(false);
  const [cashoutId, setCashoutId] = useState("");
  const [status, setStatus] = useState("PENDING");
  const [txHash, setTxHash] = useState<string | null>(null);
  const [explorerUrl, setExplorerUrl] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<ReceiptTransaction | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const bankCode = BANKS.find(([name]) => name === bankName)?.[1] ?? "";
  const normalizedIban = accountNumber.replace(/\s/g, "").toUpperCase();
  const ibanValid = /^PK\d{2}[A-Z]{4}\d{16}$/.test(normalizedIban);
  const bankMismatch = method === "BANK" && bankCode && normalizedIban.length >= 8 && normalizedIban.slice(4, 8) !== bankCode;
  const mobileValid = /^\+?92\d{10}$/.test(accountNumber.replace(/[\s-]/g, ""));
  const amountBaseUnits = parseUsdBaseUnits(amount);
  const payoutPkr = useMemo(() => {
    if (amountBaseUnits === null) return "0";
    return (amountBaseUnits * BigInt(fxRate) / BigInt(1000000)).toString();
  }, [amountBaseUnits, fxRate]);
  const maskedAccount = selectedBeneficiary?.accountNumberMasked ??
    (accountNumber ? `****${accountNumber.slice(-4)}` : "");

  async function loadBeneficiaries() {
    const response = await fetch("/api/beneficiaries");
    if (response.ok) {
      const data = await response.json();
      setBeneficiaries(data.beneficiaries ?? []);
    }
  }

  useEffect(() => {
    void loadBeneficiaries();
    fetch("/api/fx-rate")
      .then(async (response) => {
        if (!response.ok) return;
        const data = await response.json();
        if (/^\d+$/.test(String(data.fxRate)) && BigInt(data.fxRate) > BigInt(0)) setFxRate(String(data.fxRate));
      })
      .catch(() => setError("Exchange rate is temporarily unavailable."));
  }, []);

  useEffect(() => {
    if (!cashoutId || status === "COMPLETED" || status === "PAID") return;
    const interval = window.setInterval(async () => {
      try {
        const response = await fetch(`/api/cashout/${cashoutId}`);
        if (!response.ok) return;
        const data = await response.json();
        setStatus(data.status);
        if (data.completionTxHash) {
          setTxHash(data.completionTxHash);
        }
        if (data.explorerUrl) setExplorerUrl(data.explorerUrl);
        if (data.status === "COMPLETED" || data.status === "PAID") {
          window.clearInterval(interval);
          const transactionResponse = await fetch("/api/transactions");
          if (transactionResponse.ok) {
            const transactionData = await transactionResponse.json();
            const latestReceipt = (transactionData.transactions ?? []).find((item: ReceiptTransaction) => item.id === receipt?.id);
            if (latestReceipt) setReceipt(latestReceipt);
          }
        }
      } catch {
        setError("Cashout status could not be refreshed.");
      }
    }, 3000);
    return () => window.clearInterval(interval);
  }, [cashoutId, status, receipt?.id]);

  function chooseMethod(nextMethod: Method) {
    setMethod(nextMethod);
    setSelectedBeneficiary(null);
    setAccountNumber("");
    setBankName("");
    setAccountTitle("");
  }

  function selectBeneficiary(beneficiary: Beneficiary) {
    setMethod(beneficiary.method);
    setSelectedBeneficiary(beneficiary);
    setBankName(beneficiary.bankName);
    setAccountTitle(beneficiary.title);
    setAccountNumber("");
  }

  function openReview(event: React.FormEvent) {
    event.preventDefault();
    if (amountBaseUnits === null) {
      setError("Enter a valid amount greater than zero.");
      return;
    }
    if (!selectedBeneficiary) {
      if (method === "BANK" && (!ibanValid || bankMismatch)) {
        setError(bankMismatch ? "The IBAN bank code does not match the selected bank." : "Enter a valid Pakistani IBAN.");
        return;
      }
      if (method !== "BANK" && !mobileValid) {
        setError("Enter a valid +92 mobile number.");
        return;
      }
      if (!accountTitle.trim() || !bankName) {
        setError("Complete the payout details.");
        return;
      }
    }
    setError("");
    setReviewOpen(true);
  }

  async function submitCashout() {
    if (amountBaseUnits === null) return;
    setBusy(true);
    setError("");
    try {
      let beneficiaryId = selectedBeneficiary?.id;
      if (!beneficiaryId && saveBeneficiary) {
        const saved = await fetch("/api/beneficiaries", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            method,
            title: accountTitle,
            bankName,
            accountNumber,
          }),
        });
        const savedData = await saved.json();
        if (!saved.ok) throw new Error(savedData.error ?? "Unable to save beneficiary");
        beneficiaryId = savedData.beneficiary.id;
        await loadBeneficiaries();
      }
      const response = await fetch("/api/cashout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount,
          method,
          bankName,
          bankCode,
          accountNumber,
          accountTitle,
          beneficiaryId,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Cashout failed");
      setCashoutId(data.id);
      setStatus(data.status);
      setTxHash(data.txHash);
      setExplorerUrl(data.explorerUrl);
      setReceipt({
        id: data.transactionId,
        type: "CASHOUT",
        amount: amountBaseUnits.toString(),
        feeAmount: "1000000",
        fiatAmount: payoutPkr,
        fiatCurrency: "PKR",
        fxRate,
        status: "PENDING",
        txHash: data.txHash,
        counterpartyLabel: accountTitle || selectedBeneficiary?.title,
        createdAt: new Date().toISOString(),
      });
      setReviewOpen(false);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Cashout failed");
    } finally {
      setBusy(false);
    }
  }

  const complete = status === "COMPLETED" || status === "PAID";
  const stage = status === "SENT_ON_FUJI" ? 2 : status === "PROCESSING" ? 1 : complete ? 3 : 0;
  const methodLabel = METHODS.find((item) => item.value === method)?.label ?? method;
  const timeline = ["Requested", "Processing", "Sent on Avalanche", "Paid to bank"];

  return (
    <AppShell title="Cash out" description="Choose a payout method for your PKR transfer.">
      <div className="grid gap-5 lg:grid-cols-[1fr_0.75fr]">
        <Card className="p-5 sm:p-6">
          <div>
            <h2 className="font-semibold text-slate-900">Choose payout method</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              {METHODS.map(({ value, label, detail, icon: Icon }) => (
                <button key={value} type="button" onClick={() => chooseMethod(value)} className={`rounded-2xl border p-4 text-left ${method === value ? "border-blue-400 bg-blue-50 ring-2 ring-blue-100" : "border-slate-200 bg-white hover:border-blue-200"}`}>
                  <Icon className="h-5 w-5 text-blue-600" />
                  <span className="mt-3 block text-sm font-semibold text-slate-800">{label}</span>
                  <span className="mt-1 block text-xs text-slate-500">{detail}</span>
                </button>
              ))}
            </div>
          </div>

          {beneficiaries.filter((beneficiary) => beneficiary.method === method).length > 0 && (
            <div className="mt-6">
              <p className="mb-2 text-sm font-medium text-slate-700">Saved beneficiaries</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {beneficiaries.filter((beneficiary) => beneficiary.method === method).map((beneficiary) => (
                  <button key={beneficiary.id} type="button" onClick={() => selectBeneficiary(beneficiary)} className={`rounded-xl border p-3 text-left ${selectedBeneficiary?.id === beneficiary.id ? "border-blue-400 bg-blue-50" : "border-slate-200 hover:border-blue-300"}`}>
                    <span className="font-semibold text-slate-800">{beneficiary.title}</span>
                    <span className="mt-1 block text-xs text-slate-500">{beneficiary.bankName} · {beneficiary.accountNumberMasked}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <form onSubmit={openReview} className="mt-6 space-y-4">
            <label className="block text-sm font-medium text-slate-700">Amount (USD)
              <Input className="mt-1.5" value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="decimal" placeholder="0.00" required />
            </label>
            <div className="rounded-xl bg-blue-50 p-4">
              <p className="text-sm text-slate-500">Estimated payout</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">PKR {formatPkrAmount(payoutPkr)}</p>
              <p className="mt-1 text-xs text-slate-500">Live estimate at PKR {fxRate} per USD</p>
            </div>
            {!selectedBeneficiary && method === "BANK" && (
              <>
                <label className="block text-sm font-medium text-slate-700">Bank
                  <select className="mt-1.5 h-12 w-full rounded-xl border border-slate-200 bg-white px-3" value={bankName} onChange={(event) => setBankName(event.target.value)} required>
                    <option value="">Select a bank</option>
                    {BANKS.map(([name, code]) => <option value={name} key={code}>{name}</option>)}
                  </select>
                </label>
                <label className="block text-sm font-medium text-slate-700">Account title
                  <Input className="mt-1.5" value={accountTitle} onChange={(event) => setAccountTitle(event.target.value)} placeholder="Full account name" required />
                </label>
                <label className="block text-sm font-medium text-slate-700">IBAN (24 characters)
                  <Input className="mt-1.5 font-mono uppercase" maxLength={24} value={accountNumber} onChange={(event) => setAccountNumber(event.target.value.replace(/\s/g, "").toUpperCase().slice(0, 24))} placeholder="PK36HABB0000000000000001" required />
                </label>
                {bankMismatch && <p className="text-xs text-amber-700">The IBAN bank code does not match {bankName}.</p>}
              </>
            )}
            {!selectedBeneficiary && method !== "BANK" && (
              <>
                <label className="block text-sm font-medium text-slate-700">Account title
                  <Input className="mt-1.5" value={accountTitle} onChange={(event) => setAccountTitle(event.target.value)} placeholder="Wallet holder name" required />
                </label>
                <label className="block text-sm font-medium text-slate-700">Mobile number
                  <Input className="mt-1.5" value={accountNumber} onChange={(event) => setAccountNumber(event.target.value.replace(/[^\d+]/g, "").slice(0, 13))} inputMode="tel" placeholder="+923001234567" required />
                </label>
              </>
            )}
            <label className="flex items-center gap-2 text-sm text-slate-600">
              <input type="checkbox" checked={saveBeneficiary} onChange={(event) => setSaveBeneficiary(event.target.checked)} />
              Save this beneficiary securely
            </label>
            <Button className="w-full" type="submit" disabled={!amountBaseUnits || (!selectedBeneficiary && method === "BANK" && (!ibanValid || Boolean(bankMismatch)))} >Review cashout</Button>
          </form>
        </Card>

        <Card className="p-5 sm:p-6">
          <div className="mb-5 flex items-center justify-between">
            <h2 className="font-semibold tracking-tight text-slate-900">Cashout status</h2>
            {cashoutId && <Badge tone={complete ? "green" : "amber"}>{status.toLowerCase().replaceAll("_", " ")}</Badge>}
          </div>
          {!cashoutId ? (
            <p className="text-sm text-slate-500">Your payout timeline appears after you submit a request.</p>
          ) : (
            <ol className="space-y-5">
              {timeline.map((label, index) => (
                <li key={label} className="flex items-center gap-3">
                  <span className={`flex h-8 w-8 items-center justify-center rounded-full ${index <= stage ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-400"}`}>
                    {index < stage ? <CheckCircle2 className="h-5 w-5" /> : index + 1}
                  </span>
                  <span className={index <= stage ? "font-medium text-slate-800" : "text-slate-400"}>{label}</span>
                </li>
              ))}
            </ol>
          )}
          {txHash && <TechnicalDetails txHash={txHash} explorerUrl={explorerUrl} />}
          {receipt && <div className="mt-4"><TransactionReceiptButton transaction={{ ...receipt, status: complete ? "COMPLETED" : receipt.status }} /></div>}
          {cashoutId && <p className="mt-4 break-all text-xs text-slate-400">Reference: {cashoutId}</p>}
        </Card>
      </div>

      <Modal open={reviewOpen} title="Review cashout" onClose={() => setReviewOpen(false)}>
        <div className="space-y-3 text-sm">
          <div className="flex justify-between"><span className="text-slate-500">Amount</span><span className="font-semibold">{formatUsdAmount(amountBaseUnits ?? "0")}</span></div>
          <div className="flex justify-between"><span className="text-slate-500">Fee</span><span>$1.00</span></div>
          <div className="flex justify-between"><span className="text-slate-500">Payout</span><span className="font-semibold">PKR {formatPkrAmount(payoutPkr)}</span></div>
          <div className="flex justify-between"><span className="text-slate-500">Exchange rate</span><span>PKR {fxRate} / USD</span></div>
          <div className="flex justify-between"><span className="text-slate-500">Method</span><span>{methodLabel}</span></div>
          <div className="flex justify-between gap-4"><span className="text-slate-500">Recipient</span><span className="text-right">{accountTitle || selectedBeneficiary?.title} · {maskedAccount}</span></div>
          <Button className="mt-3 w-full" type="button" onClick={submitCashout} disabled={busy}>{busy ? "Submitting..." : "Confirm cashout"}</Button>
        </div>
      </Modal>
      {error && <Toast message={error} tone="error" onClose={() => setError("")} />}
    </AppShell>
  );
}
