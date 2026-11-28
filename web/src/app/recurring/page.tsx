"use client";

import { useEffect, useState } from "react";

import { AppShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Toast } from "@/components/ui/toast";
import { formatUsdc } from "@/lib/format";

type Rule = { id: string; type: "DAILY_LIMIT" | "SCHEDULED"; config: string; active: boolean };
type Contact = { id: string; displayName: string; recipient: string };
type Run = { ruleId: string; status: string; message?: string };

function nextMonthlyRun(day: number): string {
  const now = new Date();
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), day, 9));
  if (next.getTime() <= now.getTime()) next.setUTCMonth(next.getUTCMonth() + 1);
  return next.toISOString();
}

export default function RecurringPage() {
  const [rules, setRules] = useState<Rule[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [runs, setRuns] = useState<Run[]>([]);
  const [recipient, setRecipient] = useState("");
  const [amount, setAmount] = useState("");
  const [day, setDay] = useState("1");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function load() {
    const [rulesResponse, contactsResponse] = await Promise.all([fetch("/api/rules"), fetch("/api/contacts")]);
    if (rulesResponse.status === 401) { window.location.replace("/login"); return; }
    const rulesData = await rulesResponse.json();
    const contactsData = contactsResponse.ok ? await contactsResponse.json() : { contacts: [] };
    if (!rulesResponse.ok) throw new Error(rulesData.error ?? "Unable to load scheduled transfers");
    setRules(rulesData.rules ?? []);
    setRuns(rulesData.scheduledRuns ?? []);
    setContacts(contactsData.contacts ?? []);
  }

  useEffect(() => {
    load().catch(() => setError("Unable to load scheduled transfers."));
  }, []);

  async function create(event: React.FormEvent) {
    event.preventDefault();
    const cents = /^\d+(?:\.\d{1,2})?$/.test(amount) ? amount : "";
    if (!cents || !recipient) { setError("Enter an amount and recipient."); return; }
    const [whole, fraction = ""] = cents.split(".");
    const baseUnits = (BigInt(whole) * BigInt(1000000) + BigInt(fraction.padEnd(2, "0"))).toString();
    const dayNumber = Number(day);
    if (!Number.isInteger(dayNumber) || dayNumber < 1 || dayNumber > 28) {
      setError("Choose a day from 1 to 28.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/rules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "SCHEDULED",
          config: {
            amount: baseUnits,
            monthlyDay: dayNumber,
            nextRunAt: nextMonthlyRun(dayNumber),
            recipientEmail: recipient.includes("@") ? recipient : undefined,
            recipientAddress: recipient.startsWith("0x") ? recipient : undefined,
          },
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Unable to create recurring transfer");
      setRecipient("");
      setAmount("");
      await load();
      setMessage("Recurring transfer created.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to create recurring transfer");
    } finally {
      setBusy(false);
    }
  }

  async function update(rule: Rule, patch: { active?: boolean } | null) {
    const response = patch
      ? await fetch(`/api/rules/${rule.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch) })
      : await fetch(`/api/rules/${rule.id}`, { method: "DELETE" });
    const data = await response.json();
    if (!response.ok) { setError(data.error ?? "Unable to update scheduled transfer"); return; }
    await load();
  }

  const recurring = rules.filter((rule) => rule.type === "SCHEDULED");
  return (
    <AppShell title="Recurring transfers" description="Create a monthly send to a saved contact.">
      <div className="grid gap-5 lg:grid-cols-[0.8fr_1.2fr]">
        <Card className="p-5 sm:p-6">
          <h2 className="font-semibold text-slate-900">New monthly transfer</h2>
          <form className="mt-4 space-y-4" onSubmit={create}>
            <label className="block text-sm font-medium text-slate-700">Contact
              <select className="mt-1.5 h-12 w-full rounded-xl border border-slate-200 bg-white px-3" value={recipient} onChange={(event) => setRecipient(event.target.value)} required>
                <option value="">Choose a contact</option>
                {contacts.map((contact) => <option key={contact.id} value={contact.recipient}>{contact.displayName} · {contact.recipient}</option>)}
              </select>
            </label>
            <label className="block text-sm font-medium text-slate-700">Amount (USD)
              <Input className="mt-1.5" inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="50.00" required />
            </label>
            <label className="block text-sm font-medium text-slate-700">Send on day
              <Input className="mt-1.5" type="number" min="1" max="28" value={day} onChange={(event) => setDay(event.target.value)} required />
            </label>
            <Button className="w-full" disabled={busy}>{busy ? "Creating..." : "Create recurring transfer"}</Button>
          </form>
          {contacts.length === 0 && <p className="mt-3 text-xs text-slate-500">Save a recipient from the Send page before creating a recurring transfer.</p>}
        </Card>
        <Card className="p-5 sm:p-6">
          <h2 className="font-semibold text-slate-900">Scheduled transfers</h2>
          {recurring.length === 0 ? <p className="mt-4 text-sm text-slate-500">No recurring transfers yet.</p> : (
            <ul className="mt-3 divide-y divide-slate-100">
              {recurring.map((rule) => {
                const config = JSON.parse(rule.config) as { amount: string; recipientEmail?: string; recipientAddress?: string; recipientBasename?: string; monthlyDay?: number; nextRunAt?: string };
                const run = runs.find((item) => item.ruleId === rule.id);
                return (
                  <li key={rule.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
                    <div><p className="font-semibold text-slate-800">${formatUsdc(config.amount)} monthly</p><p className="mt-1 text-xs text-slate-500">{config.recipientEmail ?? config.recipientAddress ?? config.recipientBasename} · day {config.monthlyDay ?? "—"}</p><p className="mt-1 text-xs text-slate-500">{config.nextRunAt ? `Next: ${new Date(config.nextRunAt).toLocaleDateString()}` : "One-time scheduled send"}</p>{run?.status === "failed" && <p className="mt-1 text-xs text-amber-700">{run.message}</p>}</div>
                    <div className="flex items-center gap-3"><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={rule.active} onChange={(event) => void update(rule, { active: event.target.checked })} />{rule.active ? "Active" : "Paused"}</label><Button size="sm" variant="outline" onClick={() => void update(rule, null)}>Delete</Button></div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>
      {error && <Toast message={error} tone="error" onClose={() => setError("")} />}
      {message && <Toast message={message} onClose={() => setMessage("")} />}
    </AppShell>
  );
}
