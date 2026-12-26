"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

interface RevealSectionProps {
  children: ReactNode;
  className?: string;
}

/**
 * Progressive below-the-fold reveal that keeps content readable by default
 * and applies a subtle exponential ease-out settle on intersection.
 */
export function RevealSection({ children, className }: RevealSectionProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [settled, setSettled] = useState(true);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (
      typeof window === "undefined" ||
      typeof IntersectionObserver === "undefined" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    const rect = el.getBoundingClientRect();
    // Only stage a subtle settle for sections genuinely below the initial fold
    if (rect.top <= window.innerHeight * 0.92) {
      return;
    }

    setSettled(false);
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setSettled(true);
          observer.disconnect();
        }
      },
      { threshold: 0.06, rootMargin: "0px 0px -32px 0px" },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className={cn(
        "transition-[opacity,transform] duration-500 ease-[cubic-bezier(0.23,1,0.32,1)] will-change-[opacity,transform]",
        settled ? "translate-y-0 opacity-100" : "translate-y-2.5 opacity-85",
        className,
      )}
    >
      {children}
    </div>
  );
}
