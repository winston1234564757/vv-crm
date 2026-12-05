"use client";

import { useState, useEffect, useLayoutEffect } from "react";

export function CurrentTime() {
  const [time, setTime] = useState<string>("");

  useEffect(() => {
    // Set time on mount asynchronously to avoid synchronous setState warnings
    setTimeout(() => {
      setTime(new Date().toLocaleTimeString("uk-UA", { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
    }, 0);
    
    const interval = setInterval(() => {
      setTime(new Date().toLocaleTimeString("uk-UA", { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
    }, 1000);

    return () => clearInterval(interval);
  }, []);

  return (
    <span
      className={
        "ml-2 inline-block min-w-[82px] text-center tabular-nums text-violet font-semibold text-sm tracking-wide bg-violet/5 px-2.5 py-1 rounded-lg border border-violet/10" +
        (time ? "" : " invisible")
      }
      aria-hidden={!time}
    >
      {time || "00:00:00"}
    </span>
  );
}
