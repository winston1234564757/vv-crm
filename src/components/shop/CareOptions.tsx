"use client";

import { useEffect, useState } from "react";
import { cover, parts, tiers, policy, type CarePrice } from "@/lib/care365";
import { uah } from "@/lib/utils/money";
import { MarketIcon } from "./MarketIcon";
import { useCareRequests } from "./useCareRequests";

type Props = { id: string; title?: string; prices: CarePrice[]; disabled?: boolean };

export function CareOptions({id, title, prices, disabled}: Props) {
  const {rows, change} = useCareRequests();
  const selected = rows.filter(r => r.device_id === id);
  const stale = selected.filter(r => !prices.some(p => p.kind === r.kind && p.price === r.price && p.tier === r.tier));
  if (!prices.length && !selected.length) return null;
  return (
    <fieldset disabled={disabled} className="my-4 min-w-0 overflow-hidden rounded-2xl border border-[#dce4f1] bg-white text-sm text-[#0b1220]">
      <legend className="sr-only">Care 365+ {title}</legend>
      <div className="flex items-center gap-3 bg-[#0b1d6b] px-4 py-3 text-white">
        <span className="rounded-xl bg-[#b6ef18] p-2 text-[#0b1d6b]"><MarketIcon name="care" size={22}/></span>
        <div className="min-w-0">
          <h3 className="text-base font-extrabold">Care 365+</h3>
          <p className="break-words text-xs text-[#dce4ff]">{title || "Захист на рік від дня видачі"}</p>
        </div>
      </div>
      <div className="space-y-2 p-4">
        <p className="leading-5">Одна заміна кожної обраної деталі за рік без доплати за той самий клас.</p>
        {stale.map(r => <div key={r.kind} className="rounded-xl bg-amber-50 p-3" role="status">
          {parts[r.kind]} · Попередня пропозиція змінилася. Звірте ціну або зніміть запит.
          <button type="button" className="block min-h-11 font-bold underline" onClick={() => change(r,false)}>Зняти запит</button>
        </div>)}
        {prices.map(p => {
          const checked = selected.some(r => r.kind === p.kind && r.price === p.price && r.tier === p.tier);
          return <label key={p.kind} className={"block cursor-pointer rounded-xl border p-3 " +
            (checked ? "border-[#1338be] bg-[#f2f5ff]" : "border-[#dce4f1]")}>
            <span className="flex flex-wrap items-center gap-2">
              <input type="checkbox" checked={checked} className="size-5 shrink-0 accent-[#1338be]"
                onChange={e => change({...p,device_id:id},e.target.checked)} />
              <span className="font-bold">{parts[p.kind]}</span>
              <span className="ml-auto font-bold tabular-nums text-[#1338be]">{uah(p.price)}</span>
            </span>
            <span className="mt-1 block text-xs leading-5 text-[#475569]">{tiers[p.tier]} · {cover[p.kind]}</span>
          </label>;
        })}
        <details>
          <summary className="cursor-pointer py-2 font-semibold text-[#1338be]">Умови заміни й обміну</summary>
          <p className="leading-5 text-[#475569]">{policy} При обміні пристрою перенесення невикористаного захисту й різницю в ціні узгоджуємо окремо.</p>
        </details>
        <p role="status" className="border-t border-[#dce4f1] pt-2 text-xs leading-5 text-[#475569]">
          {selected.length > 0 && stale.length === 0 && <strong className="block text-sm text-[#0b1d6b]">До вартості пристрою + {uah(selected.reduce((n,r) => n+r.price,0))}</strong>}
          Додайте захист разом із пристроєм. Він діє 365 днів від отримання.
        </p>
      </div>
    </fieldset>
  );
}

export function CartCareNote({id}: {id:string}) {
  const {rows} = useCareRequests();
  const requested = rows.filter(r => r.device_id === id);
  if (!requested.length) return null;
  return <div className="mt-2 rounded-xl bg-[#eef3ff] p-3 text-xs leading-5 text-[#0b1d6b]">
    <strong>Care 365+ · {uah(requested.reduce((n,r) => n+r.price,0))}</strong>
    <p>{requested.map(r => parts[r.kind]).join(" + ")}. Вибір можна змінити при оформленні.</p>
  </div>;
}

export function CheckoutCare({id, title, disabled}: Omit<Props, "prices">) {
  const [prices, setPrices] = useState<CarePrice[] | null>();
  const [retry, setRetry] = useState(0);
  const {rows, change} = useCareRequests();
  const selected = rows.filter(r => r.device_id === id);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/shop/care-prices?device=" + encodeURIComponent(id), {
      signal: controller.signal, cache: "no-store",
    }).then(async response => {
      if (!response.ok) throw new Error();
      const result = await response.json();
      if (!controller.signal.aborted) setPrices(result);
    }).catch(() => { if (!controller.signal.aborted) setPrices(null); });
    return () => controller.abort();
  }, [id, retry]);
  if (prices) return <CareOptions {...{id,title,disabled,prices}} />;
  if (!selected.length) return null;
  return <div className="rounded-xl bg-white p-4 text-sm" role="status">
    <p className="font-bold">Care 365+ · {title}</p>
    <p>{prices === null ? "Не вдалося звірити запит. Перевіримо ціну при підтвердженні замовлення." : "Звіряємо запит на захист…"}</p>
    {selected.map(r => <button key={r.kind} type="button" disabled={disabled} onClick={() => change(r,false)}
      className="block min-h-11 underline">{parts[r.kind]} · {uah(r.price)} · Зняти запит</button>)}
    {prices === null && <button type="button" disabled={disabled} className="min-h-11 font-bold text-[#1338be]"
      onClick={() => setRetry(n => n+1)}>Перевірити ще раз</button>}
  </div>;
}
