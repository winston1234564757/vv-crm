import type { SaleWithDetails } from "@/lib/data-sales";
import { reconcileSale } from "@/lib/sale-reconciliation";

const amount = (n:number)=>n.toLocaleString("uk-UA")+" ₴";

export function SaleReconciliation({sale}:{sale:SaleWithDetails}) {
  const result = reconcileSale(sale);
  if(result.error !== null) return <p role="alert" className="text-danger">{result.error}</p>;
  return <details className="card p-5 md:col-span-2" open={result.balance!==0}>
    <summary className="cursor-pointer font-semibold text-sm">Звірка чека й обміну {result.balance!==0 && <span className="text-danger"> · Розбіжність {amount(Math.abs(result.balance))}</span>}</summary>
    <dl className="mt-4 grid grid-cols-[1fr_auto] gap-2 tabular-nums">
      <dt>Внесено до видачі</dt><dd>{amount(result.prepaid)}</dd>
      <dt>Оплачено при видачі</dt><dd>{amount(result.received)}</dd>
      <dt>Комісія при видачі</dt><dd>{amount(result.commission)}</dd>
      <dt>Зараховано при видачі</dt><dd>{amount(result.net)}</dd>
      {result.care>0 && <><dt>Care 365+ окремо</dt><dd>{amount(result.care)}</dd></>}
      {sale.shop_local_fee!=null && <><dt>Доставка по Березівці</dt><dd>{amount(result.fee)}</dd></>}
      {result.balance!==0 && <><dt>{result.balance>0?"Бракує в оплатах":"Надлишок в оплатах"}</dt><dd>{amount(Math.abs(result.balance))}</dd></>}
    </dl>
    <div className="border-t border-warm-border mt-4 pt-3 space-y-2">
      <p className="font-semibold">Обмін усіх справних товарів протягом 14 днів</p>
      {result.exchange==null ? <p>{result.explain}</p> : <>
        <p className="text-base font-bold">Вартість товарів після знижок · {amount(result.exchange)}</p>
        <p>Перевірте дату видачі й стан товарів. {result.fee>0 && "Якщо кур’єр уже виконав доставку, її вартість не зараховуємо в обмін. " }Внесок уже враховано в сумі покупки.</p>
      </>}
      {result.care>0 && <p>Перенесення невикористаного захисту та різницю в ціні погодьте окремо.</p>}
      <p className="text-text-secondary">Це розрахунок для звірки. Каса й залишки товарів не змінюються.</p>
    </div>
  </details>
}
