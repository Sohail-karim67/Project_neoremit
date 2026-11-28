"use client";

import { useState } from "react";
import { ChevronDown, ExternalLink } from "lucide-react";

export function TechnicalDetails({
  txHash,
}: {
  txHash?: string | null;
}) {
  const [open, setOpen] = useState(false);
  if (!txHash) return null;
  const explorerUrl =
    process.env.NEXT_PUBLIC_CHAIN_ID === "31337"
      ? ""
      : process.env.NEXT_PUBLIC_EXPLORER_URL?.replace(/\/+$/, "") ?? "";
  return (
    <div className="mt-3 border-t border-slate-100 pt-3">
      <button
        type="button"
        className="flex items-center gap-1 text-xs font-medium text-slate-500"
        onClick={() => setOpen((value) => !value)}
      >
        Technical details
        <ChevronDown className={`h-3.5 w-3.5 transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="mt-2 rounded-xl bg-slate-50 p-3">
          <p className="break-all font-mono text-[11px] text-slate-600">{txHash}</p>
          {explorerUrl && (
            <a
              href={`${explorerUrl}/tx/${txHash}`}
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-blue-600"
            >
              View transaction <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>
      )}
    </div>
  );
}
