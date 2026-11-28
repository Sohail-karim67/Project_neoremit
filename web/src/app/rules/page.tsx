"use client";

import { useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Toast } from "@/components/ui/toast";
import { formatUsdc } from "@/lib/format";

type Rule = { id: string; type: "DAILY_LIMIT" | "SCHEDULED"; config: string; active: boolean };
type ScheduledRun = { ruleId: string; status: "not_due" | "completed" | "failed"; message?: string };

export default function RulesPage() {
  const [rules, setRules] = useState<Rule[]>([]);
  const [limit, setLimit] = useState("100");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [scheduledRuns, setScheduledRuns] = useState<ScheduledRun[]>([]);

  async function load() {
    setLoading(true);
    try {
      const response = await fetch("/api/rules");
      if (response.status === 401) { window.location.href = "/login"; return; }
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Unable to load rules");
      setRules(data.rules ?? []);
      setScheduledRuns(data.scheduledRuns ?? []);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to load rules");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  async function saveRule(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    const response = await fetch(editingId ? `/api/rules/${editingId}` : "/api/rules", {
      method: editingId ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "DAILY_LIMIT",
        config: { limit: (BigInt(limit) * BigInt(1000000)).toString() },
        active: true,
      }),
    });
    const data = await response.json();
    if (!response.ok) { setError(data.error ?? "Unable to save rule"); return; }
    setMessage("Daily limit rule saved");
    setEditingId(null);
    await load();
  }

  async function updateRule(rule: Rule, update: { active?: boolean; config?: { limit: string } }) {
    setError("");
    const response = await fetch(`/api/rules/${rule.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(update),
    });
    const data = await response.json();
    if (!response.ok) { setError(data.error ?? "Unable to update rule"); return; }
    setRules((current) => current.map((item) => item.id === rule.id ? data.rule : item));
  }

  async function deleteRule(rule: Rule) {
    setError("");
    const response = await fetch(`/api/rules/${rule.id}`, { method: "DELETE" });
    const data = await response.json();
    if (!response.ok) { setError(data.error ?? "Unable to delete rule"); return; }
    setRules((current) => current.filter((item) => item.id !== rule.id));
    if (editingId === rule.id) setEditingId(null);
  }

  return (
    <AppShell title="Transfer rules" description="Set simple controls for outgoing money.">
      <div className="grid gap-5 lg:grid-cols-[0.7fr_1fr]">
        <Card className="p-5 sm:p-6">
          <h2 className="font-semibold tracking-tight text-slate-900">{editingId ? "Edit daily limit" : "Daily limit"}</h2>
          <p className="mt-1 text-sm text-slate-500">Maximum outgoing value per UTC day.</p>
          <form onSubmit={saveRule} className="mt-5">
            <Input type="number" min="1" step="1" value={limit} onChange={(event) => setLimit(event.target.value)} required />
            <Button className="mt-3 w-full" type="submit">{editingId ? "Update limit" : "Save limit"}</Button>
            {editingId && <Button className="mt-2 w-full" type="button" variant="outline" onClick={() => setEditingId(null)}>Cancel edit</Button>}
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
                <div key={rule.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
                  <div>
                    <p className="font-medium text-slate-800">
                      {rule.type === "DAILY_LIMIT"
                        ? `Daily limit · $${formatUsdc(JSON.parse(rule.config).limit ?? "0")}`
                        : "Scheduled transfer"}
                    </p>
                    {rule.type === "SCHEDULED" && scheduledRuns.find((run) => run.ruleId === rule.id)?.status === "failed" && (
                      <p className="mt-1 text-xs text-amber-700">{scheduledRuns.find((run) => run.ruleId === rule.id)?.message ?? "Scheduled send failed"}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    <label className="flex items-center gap-2 text-sm text-slate-600">
                      <input type="checkbox" checked={rule.active} onChange={(event) => void updateRule(rule, { active: event.target.checked })} />
                      {rule.active ? "Active" : "Off"}
                    </label>
                    {rule.type === "DAILY_LIMIT" && (
                      <Button type="button" size="sm" variant="outline" onClick={() => {
                        const config = JSON.parse(rule.config) as { limit: string };
                        setLimit((BigInt(config.limit) / BigInt(1000000)).toString());
                        setEditingId(rule.id);
                      }}>Edit</Button>
                    )}
                    <Button type="button" size="sm" variant="outline" onClick={() => void deleteRule(rule)}>Delete</Button>
                  </div>
                </div>
              ))}
            </div>
          )}
          {scheduledRuns.length > 0 && (
            <div className="mt-5 border-t border-slate-100 pt-4">
              <h3 className="text-sm font-semibold text-slate-800">Scheduled sends</h3>
              <ul className="mt-2 space-y-2 text-sm text-slate-600">
                {scheduledRuns.map((run) => (
                  <li key={run.ruleId} className="flex justify-between gap-3">
                    <span>Rule {run.ruleId.slice(0, 8)}</span>
                    <span className={run.status === "failed" ? "text-amber-700" : ""}>
                      {run.status === "not_due" ? "Upcoming" : run.status === "completed" ? "Sent" : run.message ?? "Failed"}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>
      </div>
      <Toast message={message} onClose={() => setMessage("")} />
      <Toast message={error} tone="error" onClose={() => setError("")} />
    </AppShell>
  );
}
