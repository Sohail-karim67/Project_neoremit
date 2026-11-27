import React from "react";

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "dark" | "outline";
  size?: "sm" | "md";
}

export function Button({
  variant = "primary",
  size = "md",
  className = "",
  ...props
}: ButtonProps) {
  const variants = {
    primary:
      "bg-linear-to-br from-blue-500 via-blue-400 to-blue-200 text-white border border-blue-300 shadow-sm",
    dark:
      "bg-neutral-900 text-white border border-neutral-900 shadow-[inset_2px_2px_5px_0px_rgba(0,0,0,0.5),inset_-2px_-2px_6px_1px_rgba(80,78,78,0.5)]",
    outline:
      "border border-slate-200 bg-white/80 text-slate-900 hover:bg-white",
  };
  const sizes = { sm: "h-9 px-3 text-sm", md: "h-11 px-4 text-base" };
  return (
    <button
      className={`inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition disabled:pointer-events-none disabled:opacity-50 ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    />
  );
}
