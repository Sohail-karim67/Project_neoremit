"use client";

import { useState } from "react";

import { AppShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Toast } from "@/components/ui/toast";

export default function VerifyPage() {
  const [step, setStep] = useState(1);
  const [legalName, setLegalName] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [country, setCountry] = useState("Pakistan");
  const [idType, setIdType] = useState<"national_id" | "passport">("national_id");
  const [idConfirmed, setIdConfirmed] = useState(false);
  const [selfieConfirmed, setSelfieConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submitVerification() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/kyc", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          legalName,
          dateOfBirth,
          country,
          idType,
          idPlaceholderConfirmed: idConfirmed,
          selfiePlaceholderConfirmed: selfieConfirmed,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Verification could not be completed");
      setStep(4);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Verification could not be completed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell title="Identity verification" description="A simulated, three-step identity check for this demo.">
      <Card className="mx-auto max-w-xl p-5 sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-wide text-blue-600">{step < 4 ? `Step ${step} of 3` : "Complete"}</p>
        {step === 1 && (
          <div className="mt-4 space-y-4">
            <h2 className="text-xl font-semibold text-slate-900">Personal details</h2>
            <Input placeholder="Legal name" value={legalName} onChange={(event) => setLegalName(event.target.value)} />
            <Input type="date" value={dateOfBirth} onChange={(event) => setDateOfBirth(event.target.value)} />
            <Input placeholder="Country" value={country} onChange={(event) => setCountry(event.target.value)} />
            <Button className="w-full" disabled={legalName.trim().length < 2 || !dateOfBirth || !country.trim()} onClick={() => setStep(2)}>Continue</Button>
          </div>
        )}
        {step === 2 && (
          <div className="mt-4 space-y-4">
            <h2 className="text-xl font-semibold text-slate-900">Identity document</h2>
            <select className="h-12 w-full rounded-xl border border-slate-200 bg-white px-3" value={idType} onChange={(event) => setIdType(event.target.value as typeof idType)}>
              <option value="national_id">National ID</option><option value="passport">Passport</option>
            </select>
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-sm text-slate-500">Document upload placeholder — no real ID is collected.</div>
            <label className="flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" checked={idConfirmed} onChange={(event) => setIdConfirmed(event.target.checked)} />I understand this is a simulated ID upload.</label>
            <div className="flex gap-3"><Button variant="outline" onClick={() => setStep(1)}>Back</Button><Button className="flex-1" disabled={!idConfirmed} onClick={() => setStep(3)}>Continue</Button></div>
          </div>
        )}
        {step === 3 && (
          <div className="mt-4 space-y-4">
            <h2 className="text-xl font-semibold text-slate-900">Selfie check</h2>
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-sm text-slate-500">Selfie placeholder — camera access is not requested.</div>
            <label className="flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" checked={selfieConfirmed} onChange={(event) => setSelfieConfirmed(event.target.checked)} />I understand this is a simulated selfie check.</label>
            <div className="flex gap-3"><Button variant="outline" onClick={() => setStep(2)}>Back</Button><Button className="flex-1" disabled={!selfieConfirmed || busy} onClick={submitVerification}>{busy ? "Verifying..." : "Complete verification"}</Button></div>
          </div>
        )}
        {step === 4 && (
          <div className="mt-5 rounded-2xl bg-emerald-50 p-6 text-center">
            <h2 className="text-2xl font-semibold text-emerald-800">Verified – Tier 1</h2>
            <p className="mt-2 text-sm text-emerald-700">Your simulated verification is complete. Tier 1 limits are now active.</p>
          </div>
        )}
      </Card>
      {error && <Toast message={error} tone="error" onClose={() => setError("")} />}
    </AppShell>
  );
}
