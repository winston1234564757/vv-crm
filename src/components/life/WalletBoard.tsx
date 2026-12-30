'use client';

import Link from 'next/link';
import { use, useActionState, useState } from 'react';
import { ArrowUpRight, WalletCards, Target } from 'lucide-react';
import { createAccountAction, createTransactionAction } from '@/app/life/(app)/finance/actions';
import type { Wallet } from '@/lib/life/domain/overview';
import { formatMinor } from '@/lib/life/domain/money';
import { generateClientUuid } from './tasks/types';

const fmt = (n:number) => formatMinor(n).replace(',00 ₴', ' ₴');
const field = 'min-h-12 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-900';
const action = 'inline-flex min-h-12 items-center justify-center rounded-2xl bg-white px-4 text-sm font-semibold text-blue-800 hover:bg-blue-50';
type Op = 'expense'|'income'|'account';

export function Entry({w,op,close}:{w:Wallet;op:Op;close:()=>void}) {
  const [id] = useState(() => generateClientUuid());
  const [newId] = useState(() => generateClientUuid());
  const [type,setType] = useState('card');
  const options = w.categories.filter(c=>c.kind===op);
  const names = op === 'expense' ? w.expenseOptions.map(item=>item.name)
    : [...new Set([...options.map(c=>c.name),'Виплата з магазину','Інші доходи'])];
  const [category,setCategory] = useState('');
  const existing = options.find(c=>c.name===category);
  const [result,save,pending] = useActionState(async (prev: {ok?:boolean;error?:string},fd:FormData)=>{
    const response = await (op==='account'?createAccountAction:createTransactionAction)(prev,fd);
    if (response.ok) close();
    return response;
  }, {});
  return <form action={save} className="col-span-full grid gap-3 rounded-3xl border border-blue-200 bg-white p-5 sm:grid-cols-2">
    <h2 className="col-span-full text-lg font-bold">{{expense:'Записати витрату',income:'Записати надходження',account:'Перший рахунок'}[op]}</h2>
    <input type="hidden" name="id" value={id}/>
    {op==='account' ? <>
      <select aria-label="Тип рахунку" name="type" className={field} value={type} onChange={e=>setType(e.target.value)}>
        <option value="card">Картка</option><option value="cash">Готівка</option>
      </select>
      <input key={type} name="name" required aria-label="Назва рахунку" maxLength={120} className={field} defaultValue={type==='card'?'Моно':'Готівка'}/>
      <input name="opening_balance" required aria-label="Початковий залишок" inputMode="decimal" className={field} placeholder="Початковий залишок, ₴"/>
    </> : <>
      <input type="hidden" name="kind" value={op}/>
      <input type="hidden" name="occurred_on" value={w.date}/>
      <input type="hidden" name="category_id" value={existing?.id ?? newId}/>
      {!existing && <input type="hidden" name="new_category" value={category}/>}
      <input name="amount" required aria-label="Сума" inputMode="decimal" className={field} placeholder="Сума, ₴"/>
      <select name="account_id" className={field} aria-label="Рахунок">{w.accounts.map(a=><option key={a.id} value={a.id}>{a.name} · {fmt(a.balance)}</option>)}</select>
      <select aria-label="Категорія" className={field} required value={category} onChange={e=>setCategory(e.target.value)}>
        <option value="">Вибери категорію</option>
        {names.map(n=><option key={n} value={n}>{n}</option>)}
      </select>
      <input name="note" aria-label="Нотатка" maxLength={500} className={field} placeholder="Нотатка · необов’язково"/>
      {category && !existing && <p className="col-span-full text-sm">Разом із записом створиться категорія «{category}».</p>}
    </>}
    {result.error && <p role="alert" className="col-span-full text-red-700">{result.error}</p>}
    <div className="col-span-full flex gap-3">
      <button disabled={pending} className="min-h-12 rounded-2xl bg-blue-700 px-5 font-semibold text-white">{pending?'Зберігаю…':'Підтвердити'}</button>
      <button disabled={pending} type="button" onClick={close}>Скасувати</button>
    </div>
  </form>;
}

export function WalletBoard({data}:{data:Promise<Wallet|null>}) {
  const w=use(data);
  const [op,setOp]=useState<Op|null>(null);
  if (!w) return <Link href="/life/finance">Не вдалося оновити залишки. Відкрити фінанси →</Link>;
  const max=Math.max(1,...w.week);
  const paid=w.principal?Math.floor(100*(w.principal-w.owed)/w.principal):0;
  const day=new Date(w.date+'T12:00:00Z').getUTCDay();
  return <section aria-label="Гроші й борги" className="grid gap-4 md:grid-cols-[1.2fr_1fr]">
    <div className="flex min-w-0 flex-col gap-3 rounded-3xl bg-linear-to-br from-[#102960] to-[#0759EB] p-6 text-white">
      <Link href="/life/finance" className="flex items-center gap-2 text-sm font-medium"><WalletCards size={19}/> Особисті фінанси <ArrowUpRight size={18} className="ml-auto"/></Link>
      {w.accounts.length ? <>
        <div><p className="text-sm text-blue-100">На активних рахунках</p><strong className="text-3xl tracking-tight">{fmt(w.balance)}</strong></div>
        <div className="flex items-end gap-2">{w.week.map((n,i)=>{
          const label=['Нд','Пн','Вт','Ср','Чт','Пт','Сб'][(day+i+1)%7];
          return <div key={i} className="flex flex-1 flex-col items-center gap-1 text-xs" title={label+' · '+fmt(n)}>
            <span className={'w-full rounded-md '+(!n?'bg-white/30':i===6?'bg-teal-300':'bg-sky-200')} style={{height:4+42*n/max}}/>{label}<span className="sr-only">{fmt(n)}</span>
          </div>;
        })}</div>
        <p className="text-sm">Витрати сьогодні · {fmt(w.week[6])}</p>
        <div className="mt-auto flex flex-wrap gap-2">
          <button className={action} onClick={()=>setOp('expense')}>− Витрата</button>
          <button className="min-h-12 rounded-2xl bg-white/15 px-4 font-semibold hover:bg-white/25" onClick={()=>setOp('income')}>+ Дохід</button>
        </div>
      </> : <>
        <h2 className="text-2xl font-semibold">З чого починаємо?</h2>
        <p className="mb-4 text-blue-100">Додай картку або готівку з фактичним залишком. Він не потрапить у доходи.</p>
        <button className={action+' mt-auto self-start'} onClick={()=>setOp('account')}>+ Перший рахунок</button>
      </>}
    </div>
    <Link href="/life/debts" className="flex min-w-0 flex-col gap-3 rounded-3xl bg-linear-to-br from-[#372267] to-[#7145d8] p-6 text-white">
      <span className="flex items-center gap-2 text-sm font-medium"><Target size={19}/> Мої борги <ArrowUpRight size={18} className="ml-auto"/></span>
      {w.principal ? <>
        <strong className="text-3xl tracking-tight">{fmt(w.owed)}</strong>
        <div className="h-3 overflow-hidden rounded-full bg-white/20"><div className="h-full rounded-full bg-teal-300" style={{width:paid+'%'}}/></div>
        <p>Погашено {paid}% з {fmt(w.principal)}</p>
        {w.debts.filter(d=>d.direction==='owe' && d.remaining).slice(0,3).map(d=><div key={d.id} className="flex justify-between gap-3 text-sm">
          <div className="min-w-0"><p className="truncate">{d.name}</p>
            {d.deadline && <p className="text-xs text-violet-100">
              {d.deadline.date < w.date ? 'Строк минув' : d.deadline.final ? 'До' : 'За графіком'} · {d.deadline.date.split('-').reverse().join('.')}
            </p>}
          </div><strong className="shrink-0">{fmt(d.remaining)}</strong></div>)}
      </> : <><h2 className="text-2xl font-semibold">Скільки залишилося?</h2><p className="mb-4 text-violet-100">Додай перший борг, щоб бачити залишок і прогрес погашення.</p></>}
      <span className={action+' mt-auto self-start'}>{w.principal?'До боргів →':'+ Додати борг'}</span>
    </Link>
    {op && <Entry key={op} w={w} op={op} close={()=>setOp(null)}/>}
  </section>;
}
