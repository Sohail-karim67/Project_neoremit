"use client";

import { useState } from "react";
import { ChevronDown, ExternalLink } from "lucide-react";
import deployments from "@/contracts/deployments.json";

export function TechnicalDetails({
  txHash,
  explorerUrl: providedExplorerUrl,
}: {
  txHash?: string | null;
  explorerUrl?: string | null;
}) {
  const [open, setOpen] = useState(false);
  if (!txHash) return null;
  const isFuji = process.env.NEXT_PUBLIC_CHAIN_ID === "43113";
  const explorerBase = isFuji
    ? process.env.NEXT_PUBLIC_EXPLORER_URL?.trim().replace(/\/+$/, "") ||
      "https://testnet.snowtrace.io"
    : "";
  const transactionUrl = providedExplorerUrl !== undefined
    ? providedExplorerUrl
    : explorerBase
      ? `${explorerBase}/tx/${txHash}`
      : null;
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
          {transactionUrl && (
            <a
              href={transactionUrl}
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-blue-600"
            >
              View transaction <ExternalLink className="h-3 w-3" />
            </a>
          )}
          {isFuji && (
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs">
              <a
                href={`${explorerBase}/address/${deployments.MockUSDC.address}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-blue-600"
              >
                Mock USDC contract <ExternalLink className="h-3 w-3" />
              </a>
              <a
                href={`${explorerBase}/address/${deployments.CashoutVault.address}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-blue-600"
              >
                Cashout Vault contract <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
