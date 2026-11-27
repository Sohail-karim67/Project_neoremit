import React from "react";

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
}

export function Card({ className = "", children, ...props }: CardProps) {
  return (
    <div
      className={`rounded-2xl border border-white bg-white/80 backdrop-blur-xl shadow-[0_10px_30px_rgba(15,23,42,0.06)] ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}
