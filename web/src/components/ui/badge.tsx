import React from "react";

interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: "blue" | "green" | "amber" | "slate";
}

export function Badge({
  tone = "blue",
  className = "",
  ...props
}: BadgeProps) {
  const tones = {
    blue: "bg-blue-100 text-blue-700",
    green: "bg-emerald-100 text-emerald-700",
    amber: "bg-amber-100 text-amber-700",
    slate: "bg-slate-100 text-slate-600",
  };
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${tones[tone]} ${className}`}
      {...props}
    />
  );
}
