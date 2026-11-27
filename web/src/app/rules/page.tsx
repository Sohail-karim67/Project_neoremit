"use client";

import { useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Toast } from "@/components/ui/toast";

type Rule = { id: string; type: "DAILY_LIMIT" | "SCHEDULED"; config: string; active: boolean };

export default function RulesPage() {
  const [rules, setRules] = useState<Rule[]>([]);
  const [limit, setLimit] = useState("100");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function load() {
    setLoading(true);
    const response = await fetch("/api/rules");
    if (response.status === 401) { window.location.href = "/login"; return; }
    const data = await response.json();
    setRules(data.rules ?? []);
    setLoading(false);
  }

  useEffect(() => { void load(); }, []);

  async function addRule(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    const response = await fetch("/api/rules", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "DAILY_LIMIT",
        config: { limit: String(Math.max(0, Number(limit) * 1000000)) },
        active: true,
      }),
    });
    const data = await response.json();
    if (!response.ok) { setError(data.error ?? "Unable to save rule"); return; }
    setMessage("Daily limit rule saved");
    setRules((current) => [...current, data.rule]);
  }

  return (
    <AppShell title="Transfer rules" description="Set simple controls for outgoing money.">
      <div className="grid gap-5 lg:grid-cols-[0.7fr_1fr]">
        <Card className="p-5 sm:p-6">
          <h2 className="font-semibold tracking-tight text-slate-900">Daily limit</h2>
          <p className="mt-1 text-sm text-slate-500">Maximum outgoing value per UTC day.</p>
          <form onSubmit={addRule} className="mt-5">
            <Input type="number" min="1" step="1" value={limit} onChange={(event) => setLimit(event.target.value)} />
            <Button className="mt-3 w-full" type="submit">Save limit</Button>
          </form>
        </Card>
        <Card className="p-5 sm:p-6">
          <h2 className="font-semibold tracking-tight text-slate-900">Active rules</h2>
          {loading ? (
            <p className="mt-5 text-sm text-slate-500">Loading rules...</p>
          ) : rules.length === 0 ? (
            <p className="mt-5 text-sm text-slate-500">No rules configured.</p>
          ) : (
            <div className="mt-4 divide-y divide-slate-100">
              {rules.map((rule) => (
                <div key={rule.id} className="flex items-center justify-between py-4">
                  <div>
                    <p className="font-medium text-slate-800">{rule.type === "DAILY_LIMIT" ? "Daily spending limit" : "Scheduled transfer rule"}</p>
                    <p className="mt-1 max-w-md truncate text-xs text-slate-400">{rule.config}</p>
                  </div>
                  <Badge tone={rule.active ? "green" : "slate"}>{rule.active ? "Active" : "Off"}</Badge>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
      <Toast message={message} onClose={() => setMessage("")} />
      <Toast message={error} tone="error" onClose={() => setError("")} />
    </AppShell>
  );
}
