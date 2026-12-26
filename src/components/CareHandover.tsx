"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { careEnd } from "@/lib/care-sale";
import { confirmCareDelivery } from "@/lib/actions/care365";

function display(day:string) { return day.split("-").reverse().join("."); }

export function CareHandover({saleId,issued,createdAt}:{saleId:string;issued?:string|null;createdAt:string}) {
  const [date,setDate]=useState("");
  const [saved,setSaved]=useState("");
  const [error,setError]=useState("");
  const [pending,setPending]=useState(false);
  const router=useRouter();
  const day=issued||saved;
  if (day) return <p className="rounded-xl bg-[#eef3ff] p-3 text-sm text-[#0b1d6b]">
    Care 365+ · з {display(day)} до {display(careEnd(day))} включно
  </p>;
  const format=new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Kyiv"});
  async function save() {
    if (pending || !date || !window.confirm("Покупець отримав пристрій "+display(date)+"? Ця дата запустить 365 днів захисту. Змінити її в чеку буде неможливо.")) return;
    setPending(true);
    try {
      const result=await confirmCareDelivery(saleId,date);
      if (result.error) setError(result.error);
      else {setSaved(date);router.refresh();}
    } catch { setError("Не вдалося перевірити результат. Оновіть чек."); }
    finally {setPending(false);}
  }
  return <div className="space-y-3 rounded-xl bg-[#eef3ff] p-4 text-sm text-[#0b1d6b]">
    <p className="font-bold">Care 365+ · Очікуємо отримання</p>
    <label className="block">Коли покупець отримав пристрій?
      <input type="date" disabled={pending} min={format.format(new Date(createdAt))} max={format.format(new Date())}
        className="mt-1 block max-w-full rounded-lg border border-border bg-white px-3 py-2" value={date}
        onChange={e=>{setDate(e.target.value);setError("");}} />
    </label>
    <button type="button" disabled={pending||!date} onClick={save}
      className="rounded-xl bg-accent px-4 py-3 font-bold text-white disabled:opacity-50">Підтвердити отримання</button>
    {error && <p role="alert">{error}</p>}
  </div>;
}
