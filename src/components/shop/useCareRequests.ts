"use client";

import { useCallback, useMemo } from "react";
import { readSelections, type CareSelection, type CareItem } from "@/lib/care-request";
import { useShopDraft } from "./useShopDraft";

export function useCareRequests() {
  const [raw, setRaw] = useShopDraft("care", "requests", "[]");
  const rows = useMemo(() => readSelections(raw), [raw]);
  const change = useCallback((item: CareSelection, enabled: boolean) => {
    setRaw(previous => {
      const next = readSelections(previous).filter(r => r.device_id !== item.device_id || r.kind !== item.kind);
      if (enabled) next.push(item);
      return JSON.stringify(next);
    });
  }, [setRaw]);
  const forget = useCallback((items: CareItem[]) => {
    const ids = new Set(items.filter(i => i.item_type === "device").map(i => i.item_id));
    if (ids.size) setRaw(previous => JSON.stringify(readSelections(previous).filter(r => !ids.has(r.device_id))));
  }, [setRaw]);
  return { rows, change, forget };
}
