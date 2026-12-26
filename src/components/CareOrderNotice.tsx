import { parts, tiers } from "@/lib/care365";
import type { RequestedCare } from "@/lib/care-request";
import { uah } from "@/lib/utils/money";

export function CareOrderNotice({requests, closed}: {
  requests?: RequestedCare[] | null;
  closed?: boolean;
}) {
  if (!requests?.length) return null;
  return <section className="mb-4 rounded-2xl border border-[#bfd0fa] bg-[#eef3ff] p-4 text-sm text-[#0b1d6b]">
    <h3 className="font-bold">Запит Care 365+ · {uah(requests.reduce((n,r) => n+r.price,0))}</h3>
    <ul className="my-2 divide-y divide-[#cbd9f5]">
      {requests.map(r => <li key={r.device_id + r.kind} className="flex flex-wrap justify-between gap-1 py-2">
        <span className="break-words">{r.model} · {parts[r.kind]} · {tiers[r.tier]}</span>
        <strong>{uah(r.price)}</strong>
      </li>)}
    </ul>
    <p>Запит не підтверджує оплату або активацію.</p>
    {!closed && <p className="mt-1 font-semibold">До видачі звірте пристрій, клас і ціну з покупцем. Оберіть у касі лише погоджені деталі.</p>}
  </section>;
}
