'use client';
import Link from 'next/link';
import type {Plan} from '@/lib/life/domain/plan';
import r from './rhythm.module.css';

const steps=[
  ['areas','Познач пріоритетні сфери','/life/me'],
  ['hours','Налаштуй день і віджети',''],
  ['goals','Вибери ціль і наступний проєкт','/life/plans'],
  ['money','Додай рахунок і потрібні категорії','/life/finance'],
  ['work','Запиши контекст роботи й змін','/life/areas?area=shop'],
  ['events','Додай фіксовані справи й терміни','/life/tasks'],
  ['settings','Вибери потрібні нагадування','/life/settings'],
] as const;
type Step=typeof steps[number][0];
export function SetupSteps({plan,busy,save,configure}:{plan:Plan;busy:boolean;save:(p:Plan)=>void;configure:()=>void}){
  const done=plan.setup??[],skip=plan.skipped??[];
  const active=steps.find(([key])=>!done.includes(key)&&!skip.includes(key));
  function mark(key:Step,action:'done'|'skip'|'reset'){
    const setup=done.filter(k=>k!==key),skipped=skip.filter(k=>k!==key);
    if(action==='done')setup.push(key);
    if(action==='skip')skipped.push(key);
    save({...plan,setup,skipped});
  }
  return <details className="my-3 text-sm">
    <summary className="cursor-pointer py-3 font-medium">Перші кроки · {done.length} із 7{skip.length?' · пропущено '+skip.length:''}</summary>
    <fieldset disabled={busy} className={r.panel}>
      <p className={r.muted}>Повернись сюди після налаштування та познач крок. Пропущене можна відкрити пізніше.</p>
      {steps.map(([key,name,url])=><div key={key} className="flex flex-wrap items-center gap-x-3 border-b border-current/10 py-1">
        <span className="mr-auto">{active?.[0]===key?'Далі · ':done.includes(key)?'✓ ':skip.includes(key)?'Пропущено · ':''}
          {url?<Link className="inline-block py-3 underline" href={url}>{name}</Link>:<button className="py-3 underline" onClick={configure}>{name}</button>}</span>
        {done.includes(key)||skip.includes(key)?<button className="min-h-11" onClick={()=>mark(key,'reset')}>Повернути</button>:
          <><button className="min-h-11" onClick={()=>mark(key,'done')}>Готово</button><button className="min-h-11" onClick={()=>mark(key,'skip')}>Пропустити</button></>}
      </div>)}
    </fieldset>
  </details>;
}
