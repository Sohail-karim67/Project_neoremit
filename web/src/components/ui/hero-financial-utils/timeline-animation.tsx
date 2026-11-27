"use client";

import React from "react";
import { motion, useInView } from "framer-motion";

type TimelineElement = "div" | "img" | "button" | "h1" | "p";

interface TimelineAnimationProps {
  as?: TimelineElement;
  animationNum: number;
  timelineRef: React.RefObject<HTMLDivElement | null>;
  className?: string;
  children?: React.ReactNode;
  src?: string;
  alt?: string;
}

export function TimelineAnimation({
  as = "div",
  animationNum,
  timelineRef,
  className,
  children,
  src,
  alt,
}: TimelineAnimationProps) {
  const localRef = React.useRef<HTMLElement>(null);
  const isInView = useInView(localRef, {
    root: timelineRef,
    once: true,
    amount: 0.15,
  });

  const motionProps = {
    className,
    initial: { opacity: 0, y: 24 },
    animate: isInView ? { opacity: 1, y: 0 } : { opacity: 0, y: 24 },
    transition: {
      duration: 0.55,
      delay: animationNum * 0.1,
      ease: "easeOut" as const,
    },
  };

  if (as === "img") {
    return (
      <motion.img
        {...motionProps}
        ref={localRef as React.Ref<HTMLImageElement>}
        src={src}
        alt={alt ?? ""}
      />
    );
  }
  if (as === "button") {
    return (
      <motion.button
        {...motionProps}
        ref={localRef as React.Ref<HTMLButtonElement>}
      >
        {children}
      </motion.button>
    );
  }
  if (as === "h1") {
    return (
      <motion.h1
        {...motionProps}
        ref={localRef as React.Ref<HTMLHeadingElement>}
      >
        {children}
      </motion.h1>
    );
  }
  if (as === "p") {
    return (
      <motion.p
        {...motionProps}
        ref={localRef as React.Ref<HTMLParagraphElement>}
      >
        {children}
      </motion.p>
    );
  }
  return (
    <motion.div
      {...motionProps}
      ref={localRef as React.Ref<HTMLDivElement>}
    >
      {children}
    </motion.div>
  );
}
