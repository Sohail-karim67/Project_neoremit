"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, ChevronLeft, ChevronRight, Clock3, UserRound } from "lucide-react";

import { AppShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Toast } from "@/components/ui/toast";
import { formatPkrAmount, formatUsdc } from "@/lib/format";

type Contact = { id: string; recipient: string; displayName: string };
type Recipient = {
  id: string | null;
  name: string;
  email: string | null;
  walletAddress: string;
  external?: boolean;
};
type Fees = {
  neoRemitFeeUsd: string;
  estimatedGasUsd: string;
  neoRemitCostUsd: string;
  traditionalCostRangeUsd: { low: string; high: string };
};
type TransferResult = {
  transactionId: string;
  txHash: string | null;
  explorerUrl: string | null;
  status: "PENDING" | "COMPLETED" | "FAILED";
};

function parseUsdCents(value: string): bigint | null {
  const normalized = value.trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) return null;
  const [whole, fraction = ""] = normalized.split(".");
  const amount = BigInt(whole) * BigInt(100) + BigInt(fraction.padEnd(2, "0"));
  return amount > BigInt(0) ? amount : null;
}

function formatCents(amount: bigint): string {
  return `${(amount / BigInt(100)).toString()}.${(amount % BigInt(100)).toString().padStart(2, "0")}`;
}

function formatCountdown(seconds: number): string {
  return `0:${seconds.toString().padStart(2, "0")}`;
}

export default function SendPage() {
  const [step, setStep] = useState(1);
  const [recipientInput, setRecipientInput] = useState("");
  const [recipient, setRecipient] = useState<Recipient | null>(null);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [saveContact, setSaveContact] = useState(true);
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState<"USD" | "PKR">("USD");
  const [fxRate, setFxRate] = useState("280");
  const [balance, setBalance] = useState("0");
  const [fees, setFees] = useState<Fees | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(30);
  const [lockExpiresAt, setLockExpiresAt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<TransferResult | null>(null);

  const usdCents = useMemo(() => {
    if (currency === "USD") return parseUsdCents(amount);
    if (!/^\d+(?:\.\d{1,2})?$/.test(amount)) return null;
    const [whole, fraction = ""] = amount.split(".");
    const pkrMinor = BigInt(whole) * BigInt(100) + BigInt(fraction.padEnd(2, "0"));
    const rate = BigInt(fxRate);
    if (!rate) return null;
    const cents = pkrMinor / rate;
    return cents > BigInt(0) ? cents : null;
  }, [amount, currency, fxRate]);
  const amountUsd = usdCents === null ? "" : formatCents(usdCents);
  const receivePkr = usdCents === null
    ? "0"
    : ((usdCents * BigInt(fxRate)) / BigInt(100)).toString();

  useEffect(() => {
    Promise.all([
      fetch("/api/contacts").then((response) => response.ok ? response.json() : { contacts: [] }),
      fetch("/api/balance").then((response) => response.ok ? response.json() : { balance: "0" }),
      fetch("/api/fx-rate").then((response) => response.ok ? response.json() : { fxRate: "280" }),
    ]).then(([contactData, balanceData, fxData]) => {
      setContacts(contactData.contacts ?? []);
      setBalance(String(balanceData.balance ?? "0"));
      setFxRate(String(fxData.fxRate ?? "280"));
    }).catch(() => setError("Some account details could not be loaded."));
  }, []);

  useEffect(() => {
    if (usdCents === null) {
      setFees(null);
      setLockExpiresAt(0);
      return;
    }
    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      try {
        const response = await fetch(`/api/fees?amount=${encodeURIComponent(amountUsd)}`, {
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("Unable to quote fees");
        setFees(await response.json());
        const expires = Date.now() + 30_000;
        setLockExpiresAt(expires);
        setSecondsLeft(30);
      } catch {
        if (!controller.signal.aborted) setFees(null);
      }
    }, 250);
    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [amountUsd, usdCents]);

  useEffect(() => {
    if (!lockExpiresAt) return;
    const update = () => setSecondsLeft(Math.max(0, Math.ceil((lockExpiresAt - Date.now()) / 1000)));
    update();
    const interval = window.setInterval(update, 1000);
    return () => window.clearInterval(interval);
  }, [lockExpiresAt]);

  useEffect(() => {
    if (!result || result.status !== "PENDING") return;
    const interval = window.setInterval(async () => {
      try {
        const response = await fetch(`/api/transactions/${result.transactionId}`);
        if (!response.ok) return;
        const data = await response.json();
        if (data.status === "COMPLETED" || data.status === "FAILED") {
          setResult((current) => current ? { ...current, ...data } : current);
        }
      } catch {
        setError("Transaction status is temporarily unavailable.");
      }
    }, 2000);
    return () => window.clearInterval(interval);
  }, [result]);

  function chooseContact(contact: Contact) {
    setRecipientInput(contact.recipient);
    setRecipient(null);
  }

  async function checkRecipient() {
    setError("");
    setBusy(true);
    try {
      const response = await fetch(`/api/users/lookup?recipient=${encodeURIComponent(recipientInput.trim())}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Recipient not found");
      setRecipient(data.recipient);
    } catch (reason) {
      setRecipient(null);
      setError(reason instanceof Error ? reason.message : "Unable to check recipient");
    } finally {
      setBusy(false);
    }
  }

  function nextFromRecipient() {
    if (!recipient) {
      setError("Check and confirm the recipient first.");
      return;
    }
    setError("");
    setStep(2);
  }

  function nextFromAmount() {
    if (usdCents === null) {
      setError("Enter a valid amount greater than zero.");
      return;
    }
    if (usdCents * BigInt(10000) > BigInt(balance)) {
      setError("You do not have enough balance.");
      return;
    }
    if (!fees || secondsLeft === 0) {
      setError("The quote expired. Update the amount to refresh it.");
      return;
    }
    setError("");
    setStep(3);
  }

  async function confirmTransfer() {
    if (!recipient || usdCents === null) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/transfer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recipient: recipient.walletAddress, amount: amountUsd }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Transfer failed");
      if (saveContact) {
        const contactResponse = await fetch("/api/contacts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            recipient: recipientInput.trim(),
            displayName: recipient.name,
          }),
        });
        if (contactResponse.ok) {
          const contactData = await contactResponse.json();
          setContacts((current) => [
            contactData.contact,
            ...current.filter((item) => item.recipient !== contactData.contact.recipient),
          ]);
        }
      }
      setResult(data);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Transfer failed");
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setStep(1);
    setRecipientInput("");
    setRecipient(null);
    setAmount("");
    setFees(null);
    setResult(null);
    setError("");
  }

  return (
    <AppShell title="Send money" description="Send to a NeoRemit account or wallet address.">
      {result ? (
        <Card className="mx-auto max-w-xl p-8 text-center">
          <div className={`mx-auto flex h-16 w-16 items-center justify-center rounded-full ${result.status === "FAILED" ? "bg-red-100 text-red-600" : "bg-emerald-100 text-emerald-600"} ${result.status === "PENDING" ? "animate-pulse" : ""}`}>
            {result.status === "COMPLETED" ? <Check className="h-9 w-9" /> : <span className="text-sm font-bold">{result.status === "PENDING" ? "…" : "!"}</span>}
          </div>
          <h2 className="mt-5 text-2xl font-semibold text-slate-900">{result.status === "COMPLETED" ? "Transfer sent" : result.status === "FAILED" ? "Transfer failed" : "Transfer pending"}</h2>
          <p className="mt-2 text-sm text-slate-500">{result.status === "PENDING" ? "Waiting for the network to confirm your transaction." : result.status === "FAILED" ? "The transaction did not complete." : "Your transfer is confirmed."}</p>
          <p className="mt-2 text-sm text-slate-500">Your transaction reference is</p>
          <code className="mt-2 block break-all rounded-lg bg-slate-50 p-3 text-xs">{result.transactionId}</code>
          {result.explorerUrl && (
            <a className="mt-4 inline-block font-semibold text-blue-600" href={result.explorerUrl} target="_blank" rel="noreferrer">
              View transaction
            </a>
          )}
          {result.status !== "PENDING" && <Button className="mt-6 w-full" onClick={reset}>Send again</Button>}
        </Card>
      ) : (
        <Card className="mx-auto max-w-2xl p-5 sm:p-8">
          <ol className="mb-8 grid grid-cols-3 gap-2" aria-label="Transfer steps">
            {["Recipient", "Amount", "Review"].map((label, index) => {
              const number = index + 1;
              return (
                <li key={label} className={`rounded-xl px-2 py-3 text-center text-xs font-semibold sm:text-sm ${step === number ? "bg-blue-600 text-white" : step > number ? "bg-blue-50 text-blue-700" : "bg-slate-50 text-slate-400"}`}>
                  <span className="mr-1">{number}.</span>{label}
                </li>
              );
            })}
          </ol>

          {step === 1 && (
            <section className="space-y-5">
              <div>
                <h2 className="text-xl font-semibold text-slate-900">Who are you sending to?</h2>
                <p className="mt-1 text-sm text-slate-500">Enter an email or wallet address.</p>
              </div>
              {contacts.length > 0 && (
                <div>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Saved contacts</p>
                  <div className="flex flex-wrap gap-3">
                    {contacts.map((contact) => (
                      <button key={contact.id} type="button" onClick={() => chooseContact(contact)} className="flex max-w-full items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-2 text-sm hover:border-blue-300">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-600"><UserRound className="h-4 w-4" /></span>
                        <span className="max-w-36 truncate">{contact.displayName}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div className="flex gap-2">
                <Input value={recipientInput} onChange={(event) => { setRecipientInput(event.target.value); setRecipient(null); }} placeholder="email or 0x wallet address" />
                <Button type="button" variant="outline" disabled={!recipientInput.trim() || busy} onClick={checkRecipient}>{busy ? "Checking..." : "Check"}</Button>
              </div>
              {recipient && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                  <p className="font-semibold text-emerald-800">Sending to {recipient.name}</p>
                  <p className="mt-1 break-all text-xs text-emerald-700">{recipient.email ?? recipient.walletAddress}</p>
                </div>
              )}
              <Button className="w-full" disabled={!recipient} onClick={nextFromRecipient}>Continue <ChevronRight className="ml-1 h-4 w-4" /></Button>
            </section>
          )}

          {step === 2 && (
            <section className="space-y-5">
              <div>
                <h2 className="text-xl font-semibold text-slate-900">How much?</h2>
                <p className="mt-1 text-sm text-slate-500">Available balance: ${formatUsdc(balance)}</p>
              </div>
              <div className="flex overflow-hidden rounded-xl border border-slate-200 focus-within:ring-4 focus-within:ring-blue-100">
                <Input className="h-16 border-0 text-3xl shadow-none focus-visible:ring-0" value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="decimal" placeholder="0.00" />
                <button type="button" onClick={() => { setCurrency((current) => current === "USD" ? "PKR" : "USD"); setAmount(""); }} className="px-5 font-semibold text-blue-600">{currency}</button>
              </div>
              <div className="rounded-2xl bg-blue-50 p-5">
                <p className="text-sm text-slate-500">They receive</p>
                <p className="mt-1 text-2xl font-semibold text-slate-900">PKR {formatPkrAmount(receivePkr)}</p>
                <p className="mt-1 text-xs text-slate-500">Rate: PKR {fxRate} per USD</p>
              </div>
              {fees && (
                <div className="space-y-2 rounded-xl border border-slate-200 p-4 text-sm">
                  <div className="flex justify-between"><span className="text-slate-500">NeoRemit fee</span><span>${fees.neoRemitFeeUsd}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">Estimated network cost</span><span>${fees.estimatedGasUsd}</span></div>
                  <div className="flex justify-between font-semibold"><span>Total estimated fees</span><span>${fees.neoRemitCostUsd}</span></div>
                </div>
              )}
              <div className="flex items-center gap-2 text-xs text-slate-500"><Clock3 className="h-4 w-4" /> Rate lock expires in {formatCountdown(secondsLeft)}</div>
              <div className="flex gap-3">
                <Button variant="outline" className="flex-1" onClick={() => setStep(1)}><ChevronLeft className="mr-1 h-4 w-4" /> Back</Button>
                <Button className="flex-1" onClick={nextFromAmount}>Review transfer <ChevronRight className="ml-1 h-4 w-4" /></Button>
              </div>
            </section>
          )}

          {step === 3 && recipient && fees && (
            <section className="space-y-5">
              <div>
                <h2 className="text-xl font-semibold text-slate-900">Review transfer</h2>
                <p className="mt-1 text-sm text-slate-500">Check the details before confirming.</p>
              </div>
              <dl className="space-y-3 rounded-2xl border border-slate-200 p-5 text-sm">
                <div className="flex justify-between gap-4"><dt className="text-slate-500">Recipient</dt><dd className="text-right font-medium">{recipient.name}</dd></div>
                <div className="flex justify-between gap-4"><dt className="text-slate-500">You send</dt><dd className="font-semibold">${amountUsd}</dd></div>
                <div className="flex justify-between gap-4"><dt className="text-slate-500">Estimated fee</dt><dd>${fees.neoRemitCostUsd}</dd></div>
                <div className="flex justify-between gap-4"><dt className="text-slate-500">Exchange rate</dt><dd>PKR {fxRate} / USD</dd></div>
                <div className="flex justify-between gap-4"><dt className="text-slate-500">They receive</dt><dd className="font-semibold">PKR {formatPkrAmount(receivePkr)}</dd></div>
                <div className="flex justify-between gap-4"><dt className="text-slate-500">Estimated arrival</dt><dd>Within minutes</dd></div>
              </dl>
              <label className="flex items-center gap-2 text-sm text-slate-600">
                <input type="checkbox" checked={saveContact} onChange={(event) => setSaveContact(event.target.checked)} />
                Save this recipient to my contacts
              </label>
              <div className="flex gap-3">
                <Button variant="outline" className="flex-1" onClick={() => setStep(2)}><ChevronLeft className="mr-1 h-4 w-4" /> Back</Button>
                <Button className="flex-1" disabled={busy || secondsLeft === 0} onClick={confirmTransfer}>{busy ? "Sending..." : "Confirm send"}</Button>
              </div>
            </section>
          )}
        </Card>
      )}
      {error && <Toast message={error} tone="error" onClose={() => setError("")} />}
    </AppShell>
  );
}
