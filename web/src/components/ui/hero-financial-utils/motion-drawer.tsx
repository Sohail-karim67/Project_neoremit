"use client";

import React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Menu, X } from "lucide-react";

interface MotionDrawerProps {
  direction: "left" | "right";
  width: number;
  backgroundColor: string;
  clsBtnClassName?: string;
  contentClassName?: string;
  btnClassName?: string;
  children: React.ReactNode;
}

export default function MotionDrawer({
  direction,
  width,
  backgroundColor,
  clsBtnClassName,
  contentClassName,
  btnClassName,
  children,
}: MotionDrawerProps) {
  const [open, setOpen] = React.useState(false);
  const closedX = direction === "left" ? "-100%" : "100%";

  return (
    <>
      <button
        type="button"
        aria-label="Open menu"
        className={btnClassName}
        onClick={() => setOpen(true)}
      >
        <Menu size={20} />
      </button>

      <AnimatePresence>
        {open && (
          <>
            <motion.button
              type="button"
              aria-label="Close menu"
              className="fixed inset-0 z-40 bg-black/30"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setOpen(false)}
            />
            <motion.aside
              className={`fixed top-0 z-50 h-full ${contentClassName ?? ""}`}
              style={{
                width,
                backgroundColor,
                [direction]: 0,
              }}
              initial={{ x: closedX }}
              animate={{ x: 0 }}
              exit={{ x: closedX }}
              transition={{ type: "spring", damping: 28, stiffness: 280 }}
            >
              <button
                type="button"
                aria-label="Close menu"
                className={`absolute top-4 ${direction === "left" ? "right-4" : "left-4"} p-2 ${clsBtnClassName ?? ""}`}
                onClick={() => setOpen(false)}
              >
                <X size={20} />
              </button>
              <div className="h-full p-6 pt-16">{children}</div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
