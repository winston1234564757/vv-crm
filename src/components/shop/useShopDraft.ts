"use client";

import { useCallback, useMemo, useState, useSyncExternalStore, type Dispatch, type SetStateAction } from "react";

const PREFIX = "mm_shop_draft_v1:";
const listeners = new Set<() => void>();
const memory = new Map<string, string>();

function read(key: string): string {
  if (typeof window === "undefined") return "";
  try { return memory.get(key) ?? window.sessionStorage.getItem(key) ?? ""; }
  catch { return memory.get(key) ?? ""; }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function emit() { listeners.forEach((listener) => listener()); }

function decodeDraft<T>(raw: string, fallback: T): T {
  try {
    if (!raw) return fallback;
    const parsed: unknown = JSON.parse(raw);
    if (fallback === null) return (parsed === null || typeof parsed === "object") ? parsed as T : fallback;
    if (Array.isArray(fallback)) {
      return Array.isArray(parsed) && parsed.every((item) => typeof item === "string") ? parsed as T : fallback;
    }
    return typeof parsed === typeof fallback ? parsed as T : fallback;
  } catch { return fallback; }
}

/** Private form drafts stay in the current tab, never in a URL or long-lived storage. */
export function useShopDraft<T>(scope: string, field: string, initial: T | (() => T)): [T, Dispatch<SetStateAction<T>>] {
  const key = `${PREFIX}${scope}:${field}`;
  const raw = useSyncExternalStore(subscribe, () => read(key), () => "");
  const [initialValue] = useState<T>(initial);
  const value = useMemo(() => decodeDraft(raw, initialValue), [raw, initialValue]);
  const setValue: Dispatch<SetStateAction<T>> = useCallback((next) => {
    const current = decodeDraft(read(key), initialValue);
    const serialized = JSON.stringify(typeof next === "function" ? (next as (previous: T) => T)(current) : next);
    memory.set(key, serialized);
    try { window.sessionStorage.setItem(key, serialized); } catch { /* Session-only memory fallback. */ }
    emit();
  }, [key, initialValue]);
  return [value, setValue];
}

export function clearShopDraft(scope: string) {
  const prefix = `${PREFIX}${scope}:`;
  for (const key of memory.keys()) if (key.startsWith(prefix)) memory.delete(key);
  try {
    for (let index = window.sessionStorage.length - 1; index >= 0; index--) {
      const key = window.sessionStorage.key(index);
      if (key?.startsWith(prefix)) window.sessionStorage.removeItem(key);
    }
  } catch { /* Storage may be unavailable. */ }
  emit();
}
