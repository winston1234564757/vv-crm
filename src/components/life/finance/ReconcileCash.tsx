'use client';

import {useActionState,useRef,useState} from 'react';
import {reconcileAccountBalanceAction,type FinanceActionState} from '@/app/life/(app)/finance/actions';
import {formatMinor,parseMoneyToMinor} from '@/lib/life/domain/money';
import {generateClientUuid} from '../tasks/types';
import rhythm from '../rhythm.module.css';

export function ReconcileCash({accountId,balance,review}:{accountId:string;balance:number;review:()=>void}) {
  const [actual,setActual]=useState('');
  const minor=parseMoneyToMinor(actual);
  const diff=minor==null?null:minor-balance;
  const pendingId=useRef<{id:string;quote:number;value:string}|null>(null);
  const [state,submit,pending]=useActionState(async (previous:FinanceActionState,data:FormData)=>{
    if (!pendingId.current || pendingId.current.value!==actual || pendingId.current.quote!==balance)
      pendingId.current={id:generateClientUuid(),quote:balance,value:actual};
    data.set('id',pendingId.current.id);
    try {
      const result=await reconcileAccountBalanceAction(previous,data);
      if(result.ok){setActual('');pendingId.current=null;}
      return result;
    } catch { return {error:'Звірку не підтверджено. Перевір баланс перед повтором.'}; }
  },{});
  return <details className="basis-full">
    <summary className="cursor-pointer py-3 text-sm font-medium">Звірити готівку</summary>
    <form action={submit} className="space-y-3">
      <input type="hidden" name="account_id" value={accountId}/>
      <input type="hidden" name="quoted_minor" value={balance}/>
      <label className="block">Фактично на руках, ₴
        <input required className={rhythm.field} name="actual_balance" value={actual} onChange={e=>setActual(e.target.value)} inputMode="decimal" disabled={pending}/>
      </label>
      {actual&&<p aria-live="polite">{diff==null?'Перевір суму':diff===0?'Баланс збігається':
        diff>0?'Надлишок · '+formatMinor(diff)+'. Коригування не збільшить дохід.':
          'Нестача · '+formatMinor(-diff)+'. Буде створено одну витрату «Невраховані витрати».'}</p>}
      {diff!=null&&diff!==0&&<div className="flex flex-wrap gap-2">
        <button type="button" className={rhythm.action} data-variant="quiet" disabled={pending} onClick={review}>Перевірити операції</button>
        <button type="submit" name="confirmed" value="yes" className={rhythm.action} disabled={pending}>
          {diff>0?'Підтвердити коригування':'Записати нестачу'}</button>
      </div>}
      {state.error&&<p role="alert">{state.error}</p>}
      {state.ok&&!actual&&<p role="status">{state.message}</p>}
    </form>
  </details>;
}
