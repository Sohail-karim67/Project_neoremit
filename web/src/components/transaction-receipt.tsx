"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { TechnicalDetails } from "@/components/technical-details";
import { formatUsdc } from "@/lib/format";
import { downloadPdf } from "@/lib/pdf";

export type ReceiptTransaction = {
  id: string;
  type: string;
  amount: string;
  feeAmount?: string | null;
  counterpartyLabel?: string | null;
  fiatAmount?: string | null;
  fiatCurrency?: string | null;
  fxRate?: string | null;
  status: string;
  txHash?: string | null;
  explorerUrl?: string | null;
  counterparty?: { name?: string; email?: string } | null;
  createdAt: string;
};

function typeLabel(value: string): string {
  return value.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatPkrMajor(value: string): string {
  if (!/^\d+(?:\.\d{1,2})?$/.test(value)) return value;
  const [whole, fraction = ""] = value.split(".");
  const formatted = new Intl.NumberFormat("en-PK").format(BigInt(whole));
  return `${formatted}${fraction ? `.${fraction.padEnd(2, "0")}` : ""}`;
}

function pkrEquivalent(transaction: ReceiptTransaction): string {
  if (!transaction.fiatAmount || !transaction.fiatCurrency) return "Not recorded";
  if (transaction.fiatCurrency === "PKR") return `PKR ${formatPkrMajor(transaction.fiatAmount)}`;
  if (!transaction.fxRate || !/^\d+(?:\.\d{1,2})?$/.test(transaction.fiatAmount)) return "Not recorded";
  const [whole, fraction = ""] = transaction.fiatAmount.split(".");
  const cents = BigInt(whole) * BigInt(100) + BigInt(fraction.padEnd(2, "0"));
  const pkrCents = cents * BigInt(transaction.fxRate);
  return `PKR ${formatPkrMajor(`${pkrCents / BigInt(100)}.${(pkrCents % BigInt(100)).toString().padStart(2, "0")}`)}`;
}

export function TransactionReceiptButton({ transaction }: { transaction: ReceiptTransaction }) {
  const [open, setOpen] = useState(false);
  const counterparty = transaction.counterparty?.name ?? transaction.counterparty?.email ?? transaction.counterpartyLabel ?? "External wallet";
  const rows = [
    `Reference: ${transaction.id}`,
    `Type: ${typeLabel(transaction.type)}`,
    `Amount: USD ${formatUsdc(transaction.amount)}`,
    `Fee: ${transaction.feeAmount ? `USD ${formatUsdc(transaction.feeAmount)}` : "Not recorded"}`,
    `Fiat amount: ${transaction.fiatAmount ? `${transaction.fiatCurrency ?? ""} ${transaction.fiatAmount}` : "Not recorded"}`,
    `FX rate: ${transaction.fxRate ? `PKR ${transaction.fxRate} / USD` : "Not recorded"}`,
    `PKR equivalent: ${pkrEquivalent(transaction)}`,
    `Status: ${transaction.status}`,
    `Date: ${new Date(transaction.createdAt).toLocaleString()}`,
    `Counterparty: ${counterparty}`,
    `Transaction hash: ${transaction.txHash ?? "Not available"}`,
  ];

  return (
    <>
      <Button type="button" size="sm" variant="outline" onClick={() => setOpen(true)}>View receipt</Button>
      <Modal open={open} title="Transaction receipt" onClose={() => setOpen(false)}>
        <dl className="space-y-3 text-sm">
          <div className="flex justify-between gap-4"><dt className="text-slate-500">Reference</dt><dd className="max-w-[220px] truncate font-mono text-xs">{transaction.id}</dd></div>
          <div className="flex justify-between"><dt className="text-slate-500">Type</dt><dd>{typeLabel(transaction.type)}</dd></div>
          <div className="flex justify-between"><dt className="text-slate-500">Amount</dt><dd className="font-semibold">${formatUsdc(transaction.amount)}</dd></div>
          <div className="flex justify-between"><dt className="text-slate-500">Fee</dt><dd>{transaction.feeAmount ? `$${formatUsdc(transaction.feeAmount)}` : "—"}</dd></div>
          <div className="flex justify-between"><dt className="text-slate-500">Fiat amount</dt><dd>{transaction.fiatAmount ? `${transaction.fiatCurrency ?? ""} ${transaction.fiatAmount}` : "—"}</dd></div>
          <div className="flex justify-between"><dt className="text-slate-500">FX rate</dt><dd>{transaction.fxRate ? `PKR ${transaction.fxRate} / USD` : "—"}</dd></div>
          <div className="flex justify-between"><dt className="text-slate-500">PKR equivalent</dt><dd>{pkrEquivalent(transaction)}</dd></div>
          <div className="flex justify-between"><dt className="text-slate-500">Status</dt><dd>{transaction.status}</dd></div>
          <div className="flex justify-between gap-4"><dt className="text-slate-500">Date</dt><dd>{new Date(transaction.createdAt).toLocaleString()}</dd></div>
          <div className="flex justify-between gap-4"><dt className="text-slate-500">Counterparty</dt><dd className="text-right">{counterparty}</dd></div>
        </dl>
        <TechnicalDetails txHash={transaction.txHash} explorerUrl={transaction.explorerUrl} />
        <Button
          type="button"
          className="mt-4 w-full"
          variant="outline"
          onClick={() => downloadPdf(`neoremit-receipt-${transaction.id}.pdf`, "NeoRemit transaction receipt", rows)}
        >
          Download PDF receipt
        </Button>
      </Modal>
    </>
  );
}
