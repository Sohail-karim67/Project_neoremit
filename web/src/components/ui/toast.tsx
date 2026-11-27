"use client";

import React from "react";
import { CheckCircle2, XCircle, X } from "lucide-react";

export function Toast({
  message,
  tone = "success",
  onClose,
}: {
  message: string;
  tone?: "success" | "error";
  onClose: () => void;
}) {
  if (!message) return null;
  return (
    <div className="fixed bottom-20 left-4 right-4 z-[60] mx-auto flex max-w-md items-center gap-3 rounded-xl border border-white bg-white/95 px-4 py-3 text-sm shadow-xl backdrop-blur-xl sm:bottom-6 sm:left-auto sm:right-6 sm:w-auto" role="status">
      {tone === "success" ? <CheckCircle2 className="h-5 w-5 text-emerald-600" /> : <XCircle className="h-5 w-5 text-red-600" />}
      <span className="flex-1 text-slate-700">{message}</span>
      <button type="button" aria-label="Dismiss" onClick={onClose}><X className="h-4 w-4 text-slate-400" /></button>
    </div>
  );
}
