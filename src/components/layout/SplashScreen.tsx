"use client";

import { useEffect, useId, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";

const DISPLAY_DURATION_MS = 1150;

/**
 * Фірмова анімована заставка при кожному завантаженні / оновленні сторінки
 * та при кожному вході в CRM (монтуванні AdminLayout).
 * Використовує емблему MM як на /shop.
 */
export function SplashScreen() {
  const [visible, setVisible] = useState(true);
  const gradId = useId();
  const prefersReduced = useReducedMotion();

  useEffect(() => {
    const timeout = window.setTimeout(
      () => setVisible(false),
      prefersReduced ? 350 : DISPLAY_DURATION_MS,
    );
    return () => window.clearTimeout(timeout);
  }, [prefersReduced]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="vv-splash"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, scale: prefersReduced ? 1 : 1.03 }}
          transition={{ duration: prefersReduced ? 0.15 : 0.35, ease: [0.22, 1, 0.36, 1] }}
          className="fixed inset-0 z-[9999] flex flex-col items-center justify-center overflow-hidden bg-[#070B14] text-white select-none"
          aria-hidden="true"
        >
          {/* М'яке радіальне підсвічування у фірмових кольорах #93C901 та #1338BE */}
          <motion.div
            initial={{ opacity: 0, scale: 0.85 }}
            animate={{ opacity: 0.5, scale: 1 }}
            transition={{ duration: 0.8, ease: "easeOut" }}
            className="pointer-events-none absolute h-[65vmin] w-[65vmin] max-h-[520px] max-w-[520px] rounded-full blur-[110px]"
            style={{
              background:
                "radial-gradient(circle at 35% 40%, rgba(147, 201, 1, 0.48), rgba(19, 56, 190, 0.55) 60%, transparent 80%)",
            }}
          />

          <div className="relative flex w-[60vw] max-w-[380px] min-w-[230px] flex-col items-center">
            {/* Анімована емблема MM (як на /shop), ~60% ширини */}
            <motion.div
              initial={prefersReduced ? { opacity: 1 } : { opacity: 0, scale: 0.78, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ duration: 0.52, ease: [0.22, 1, 0.36, 1] }}
              className="relative w-full"
            >
              <svg
                viewBox="0 0 64 44"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                className="h-auto w-full drop-shadow-[0_18px_48px_rgba(19,56,190,0.5)]"
              >
                <defs>
                  <linearGradient
                    id={gradId}
                    x1="0"
                    y1="22"
                    x2="64"
                    y2="22"
                    gradientUnits="userSpaceOnUse"
                  >
                    <stop offset="0%" stopColor="#93C901" />
                    <stop offset="100%" stopColor="#1338BE" />
                  </linearGradient>
                </defs>

                <motion.rect
                  x="1.5"
                  y="1.5"
                  width="61"
                  height="41"
                  rx="10"
                  fill="#FFFFFF"
                  stroke={`url(#${gradId})`}
                  strokeWidth="2.5"
                  initial={prefersReduced ? undefined : { pathLength: 0.2, opacity: 0.6 }}
                  animate={{ pathLength: 1, opacity: 1 }}
                  transition={{ duration: 0.55, ease: "easeOut" }}
                />

                {/* Ліва M — Electric Lime (#93C901) */}
                <motion.path
                  d="M11 32V12H16.2L21.5 22.8L26.8 12H32V32H27.4V19.7L23 28.4H20L15.6 19.7V32H11Z"
                  fill="#93C901"
                  initial={prefersReduced ? undefined : { opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.16, duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
                />

                {/* Права M — Cobalt Blue (#1338BE) */}
                <motion.path
                  d="M32 32V12H37.2L42.5 22.8L47.8 12H53V32H48.4V19.7L44 28.4H41L36.6 19.7V32H32Z"
                  fill="#1338BE"
                  initial={prefersReduced ? undefined : { opacity: 0, x: 6 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.24, duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
                />
              </svg>
            </motion.div>

            {/* Назва та дескриптор */}
            <motion.div
              initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.28, duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
              className="mt-6 flex flex-col items-center text-center"
            >
              <span className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
                МобіМаркет
              </span>
              <span className="mt-1.5 text-xs sm:text-sm font-medium tracking-wide text-white/65">
                техніка <span className="text-[#93C901]">•</span> аксесуари{" "}
                <span className="text-[#93C901]">•</span> ремонт
              </span>
            </motion.div>

            {/* Тонкий градієнтний індикатор завантаження */}
            <div className="mt-7 h-1 w-full max-w-[260px] overflow-hidden rounded-full bg-white/10">
              <motion.div
                initial={{ x: "-100%" }}
                animate={{ x: "0%" }}
                transition={{ duration: prefersReduced ? 0.2 : 0.9, ease: [0.22, 1, 0.36, 1] }}
                className="h-full w-full rounded-full"
                style={{
                  background: "linear-gradient(90deg, #93C901 0%, #1338BE 100%)",
                }}
              />
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
