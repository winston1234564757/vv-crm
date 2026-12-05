"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  PC_SESSION_COOKIE,
  clearDesktopSessionCookie,
  getCookieValue,
  getKyivDateKey,
  isDesktopUserAgent,
  isShiftExpired,
  msUntilKyiv2359,
  setDesktopSessionCookie,
} from "@/lib/utils/desktop-session";

/**
 * Клієнтський контролер робочої зміни для ПК:
 * рівно о 23:59 за Києвом (або при зміні календарного дня) анулює сесію
 * та перенаправляє на екран вибору профілю. На мобільних пристроях не активується.
 */
export function DesktopSessionGuard() {
  const router = useRouter();
  const loggingOutRef = useRef(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!isDesktopUserAgent(navigator.userAgent)) return;

    const supabase = createClient();

    async function endShift() {
      if (loggingOutRef.current) return;
      loggingOutRef.current = true;
      clearDesktopSessionCookie();
      try {
        await supabase.auth.signOut();
      } catch {
        // Навіть якщо мережа недоступна, переводимо на /login
      }
      router.replace("/login?reason=shift_ended");
      router.refresh();
    }

    function checkSession(): boolean {
      const existingDay = getCookieValue(PC_SESSION_COOKIE);
      if (!existingDay) {
        // Перший вхід після оновлення або відкриття — фіксуємо поточний день,
        // якщо вже 23:59+ — одразу завершуємо зміну.
        const todayKey = getKyivDateKey();
        if (isShiftExpired(todayKey)) {
          void endShift();
          return true;
        }
        setDesktopSessionCookie(todayKey);
        return false;
      }

      if (isShiftExpired(existingDay)) {
        void endShift();
        return true;
      }

      return false;
    }

    if (checkSession()) return;

    const msLeft = msUntilKyiv2359();
    const timerId = window.setTimeout(() => {
      void endShift();
    }, msLeft + 500);

    // Fallback-перевірка кожну хвилину та при поверненні у вкладку (якщо ПК засинав)
    const intervalId = window.setInterval(() => {
      checkSession();
    }, 60_000);

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === "visible") {
        checkSession();
      }
    };

    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);

    return () => {
      window.clearTimeout(timerId);
      window.clearInterval(intervalId);
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
    };
  }, [router]);

  return null;
}
