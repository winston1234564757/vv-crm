'use client';

import { useState, useTransition } from 'react';
import { writeProjectPassport } from '@/app/life/(app)/plans/actions';
import { formatMinor, parseMoneyToMinor } from '@/lib/life/domain/money';
import { passportSections, projectScope, type PassportSection, type ProjectPassport } from '@/lib/life/domain/project-passport';
import rhythm from './rhythm.module.css';
import { generateClientUuid } from './tasks/types';
import {basicLayouts,layoutSchema,type PassportLayout} from '@/lib/life/domain/project-passport';

type Check = ProjectPassport['stages'][number] & { key: string };
const empty: ProjectPassport = { result: '', criteria: [], stages: [], budget_minor: null, next_action: '', pause_reason: '', metric: '' };

function Checklist({ label, items, onChange }: { label: string; items: Check[]; onChange: (items: Check[]) => void }) {
  function update(key: string, values: Partial<Omit<Check, 'key'>>) {
    onChange(items.map((item) => item.key === key ? { ...item, ...values } : item));
  }
  return (
    <fieldset className="min-w-0 space-y-2">
      <legend className="mb-2 font-semibold">{label}</legend>
      {items.map((item, index) => (
        <div key={item.key} className="flex flex-wrap items-center gap-2">
          <label className="grid h-12 w-12 shrink-0 place-items-center rounded-[var(--life-radius-control)] border border-[var(--life-separator)]">
            <input type="checkbox" checked={item.done} aria-label={`Позначити виконаним: ${item.title || index + 1}`} onChange={(event) => update(item.key, { done: event.target.checked })} className="h-5 w-5 accent-[var(--life-accent)]" />
          </label>
          <input required value={item.title} className={`${rhythm.field} !w-auto min-w-40 flex-1`} maxLength={200} aria-label={`${label}, пункт ${index + 1}`} onChange={(event) => update(item.key, { title: event.target.value })} />
          <button type="button" className={`${rhythm.action} text-sm`} data-variant="quiet" aria-label={`Прибрати: ${item.title || index + 1}`} onClick={() => onChange(items.filter((entry) => entry.key !== item.key))}>Прибрати</button>
        </div>
      ))}
      <button type="button" className={`${rhythm.action} text-sm`} data-variant="secondary" disabled={items.length >= 50} onClick={() => {
        const key = generateClientUuid();
        if (key) onChange([...items, { key, title: '', done: false }]);
      }}>Додати пункт</button>
    </fieldset>
  );
}

export function ProjectReadiness({current, tasks}: {current?: ProjectPassport | null; tasks: {status:string}[]}) {
  const criteria = current?.criteria ?? [];
  const scope = projectScope(criteria, current?.baseline);
  const open = criteria.find(c => !c.done);
  const visible = (key: PassportSection) => !current?.hidden?.includes(key);
  return <div className="my-3 space-y-1 text-sm [overflow-wrap:anywhere]">
    {current?.result && <p>{current.result}</p>}
    <div className="flex flex-wrap gap-x-4 gap-y-1 font-medium tabular-nums">
      <span>Задачі · {tasks.filter(t=>t.status==='done').length}/{tasks.length}</span>
      <span>Критерії · {criteria.length ? criteria.filter(c=>c.done).length+'/'+criteria.length : 'не задано'}</span>
      {visible('budget') && current?.budget_minor!=null && <span>Бюджет · {formatMinor(current.budget_minor)}</span>}
    </div>
    {open && <p>Ще перевірити · {open.title}</p>}
    {!!(scope.added.length || scope.removed.length) && <p>Зміни від старту · +{scope.added.length} / −{scope.removed.length}</p>}
    {current?.next_action && <p className="font-semibold text-[var(--life-accent)]">Далі · {current.next_action}</p>}
    {current?.metric && <p>Результат · {current.metric}</p>}
    {visible('fields') && current?.fields?.map((f,i)=>f.value && <p key={i}>{f.label} · {f.value}</p>)}
    {current?.pause_reason && <p>Причина паузи · {current.pause_reason}</p>}
  </div>;
}

export function ProjectPassportForm({ id, current,layouts=[],saveLayouts,busy=false }: {
  id:string;current?:ProjectPassport|null;layouts?:PassportLayout[];busy?:boolean;
  saveLayouts?:(list:PassportLayout[],done:()=>void)=>void;
}) {
  const [name,setName]=useState('');
  const [removing,remove]=useState('');
  const initial = current ?? empty;
  const [draft, setDraft] = useState(initial);
  const [stages, setStages] = useState<Check[]>(() => initial.stages.map((item, index) => ({ ...item, key: `stage-${index}` })));
  const [criteria, setCriteria] = useState<Check[]>(() => initial.criteria.map((item, index) => ({ ...item, key: `criterion-${index}` })));
  const [budget, setBudget] = useState(initial.budget_minor === null ? '' : formatMinor(initial.budget_minor).replace(/\s*₴$/, ''));
  const [pending, start] = useTransition();
  const [later, setLater] = useState<Check[]>(() => (initial.later ?? []).map((item,i)=>({...item,key:'later-'+i})));
  const hidden = draft.hidden ?? [];
  const fields = draft.fields ?? [];
  const scope = projectScope(criteria, draft.baseline);
  function move(row:Check, defer:boolean) {
    if (defer) {
      setLater([...later,row]);
      setCriteria(criteria.filter(c=>c.key!==row.key));
    } else {
      setCriteria([...criteria,row]);
      setLater(later.filter(c=>c.key!==row.key));
    }
  }
  const [feedback, setFeedback] = useState<{ tone: 'error' | 'positive'; message: string }>();
  function storeLayout(){
    const result=layoutSchema.safeParse({id:crypto.randomUUID(),name,hidden,
      fields:fields.map(f=>f.label),criteria:criteria.map(c=>c.title),stages:stages.map(s=>s.title)});
    if(!result.success)return setFeedback({tone:'error',message:'Заповни назву шаблону та назви всіх полів і пунктів.'});
    saveLayouts?.([...layouts,result.data],()=>{setName('');setFeedback({tone:'positive',message:'Шаблон збережено'})});
  }
  function applyLayout(row:PassportLayout){
    const extra=(values:string[],existing:string[])=>[...new Set(values)].filter(v=>!existing.some(old=>old.trim()===v));
    const more=(values:string[],old:Check[])=>[...old,...extra(values,old.map(c=>c.title)).map(title=>({title,done:false,key:crypto.randomUUID()}))];
    const c=more(row.criteria,criteria),s=more(row.stages,stages);
    const f=[...fields,...extra(row.fields,fields.map(x=>x.label)).map(label=>({label,value:''}))];
    if(c.length>50||s.length>50||f.length>12)return setFeedback({tone:'error',message:'Забагато полів або пунктів. Паспорт не змінено.'});
    setDraft({...draft,fields:f,hidden:row.hidden});setCriteria(c);setStages(s);
    setFeedback({tone:'positive',message:'Шаблон додано до чернетки. Переглянь і збережи паспорт.'});
  }

  function save() {
    const amount = budget.trim() ? parseMoneyToMinor(budget) : null;
    if (budget.trim() && amount === null) {
      setFeedback({ tone: 'error', message: 'Вкажи бюджет з точністю до копійок.' });
      return;
    }
    setFeedback(undefined);
    start(async () => {
      try {
        const result = await writeProjectPassport(id, {
          ...draft,
          budget_minor: amount,
          later: later.map(({title,done})=>({title,done})),
          stages: stages.map(({ title, done }) => ({ title, done })),
          criteria: criteria.map(({ title, done }) => ({ title, done })),
        });
        setFeedback(result.error ? { tone: 'error', message: result.error } : { tone: 'positive', message: 'Паспорт збережено' });
      } catch {
        setFeedback({ tone: 'error', message: 'Не вдалося підтвердити збереження. Повтори спробу.' });
      }
    });
  }

  return (
    <details className="border-t border-[var(--life-separator)] pt-2">
      <summary className="min-h-[var(--life-touch-min)] cursor-pointer py-2 font-semibold">Паспорт проєкту</summary>
      <form className="mt-3" aria-busy={pending} onSubmit={(event) => { event.preventDefault(); save(); }}>
        <fieldset disabled={pending||busy} className="min-w-0 space-y-3">
          <details>
            <summary className="cursor-pointer py-3 font-semibold">Шаблони паспорта</summary>
            <p className={rhythm.muted}>Шаблон задає видимі блоки й додає відсутні поля, етапи та критерії. Поточні значення й позначки збережуться.</p>
            {[...basicLayouts,...layouts].map(row=><div key={row.id} className="flex flex-wrap items-center gap-2 py-1">
              <button type="button" className={rhythm.action} data-variant="quiet" onClick={()=>applyLayout(row)}>+ {row.name}</button>
              {saveLayouts&&layouts.includes(row)&&<button type="button" onClick={()=>removing===row.id?
                saveLayouts(layouts.filter(x=>x.id!==row.id),()=>remove('')):remove(row.id)}>
                {removing===row.id?'Підтвердити видалення шаблону':'Прибрати'}</button>}
              {removing===row.id&&<button type="button" onClick={()=>remove('')}>Скасувати</button>}
            </div>)}
            {saveLayouts&&layouts.length<20&&<>
              <label>Назва шаблону<input className={rhythm.field} value={name} onChange={e=>setName(e.target.value)} maxLength={60}/></label>
              <button type="button" className={rhythm.action} data-variant="quiet" disabled={!name.trim()} onClick={storeLayout}>Зберегти структуру без значень</button>
            </>}
          </details>
          <details>
            <summary className="cursor-pointer py-3 text-sm font-semibold">Видимі блоки</summary>
            <p className={rhythm.muted}>Приховані значення залишаться в паспорті.</p>
            <div className="flex flex-wrap gap-x-4">
              {(Object.keys(passportSections) as PassportSection[]).map(key=>
                <label className="flex min-h-12 items-center gap-2 text-sm" key={key}>
                  <input type="checkbox" checked={!hidden.includes(key)}
                    onChange={e=>setDraft({...draft,hidden:e.target.checked?hidden.filter(k=>k!==key):[...hidden,key]})}/>
                  {passportSections[key]}
                </label>)}
            </div>
          </details>
          {!hidden.includes('description') && <label><span className="block text-sm">Опис проєкту</span><textarea className={rhythm.field} rows={3} maxLength={1500} value={draft.description ?? ''} onChange={(event) => setDraft({ ...draft, description: event.target.value })} /></label>}
          <label><span className="block text-sm">Очікуваний результат</span><textarea className={rhythm.field} rows={3} maxLength={1500} value={draft.result} onChange={(event) => setDraft({ ...draft, result: event.target.value })} /></label>
          <label><span className="block text-sm">Кінцева дата</span><input className={rhythm.field} type="date" value={draft.deadline ?? ''} onChange={(event) => setDraft({ ...draft, deadline: event.target.value })} /></label>
          <label><span className="block text-sm">Наступна дія</span><input className={rhythm.field} maxLength={500} value={draft.next_action} onChange={(event) => setDraft({ ...draft, next_action: event.target.value })} /></label>
          {!hidden.includes('budget') && <label><span className="block text-sm">Бюджет, ₴</span><input className={rhythm.field} inputMode="decimal" value={budget} onChange={(event) => setBudget(event.target.value)} /></label>}
          <label><span className="block text-sm">Показник результату</span><input className={rhythm.field} maxLength={500} value={draft.metric} onChange={(event) => setDraft({ ...draft, metric: event.target.value })} /></label>
          <label><span className="block text-sm">Причина паузи</span><input className={rhythm.field} maxLength={500} value={draft.pause_reason} onChange={(event) => setDraft({ ...draft, pause_reason: event.target.value })} /></label>
          {!hidden.includes('resources') && <label><span className="block text-sm">Ресурси й матеріали</span><textarea className={rhythm.field} rows={2} maxLength={1500} value={draft.resources ?? ''} onChange={(event) => setDraft({ ...draft, resources: event.target.value })} /></label>}
          {!hidden.includes('risks') && <label><span className="block text-sm">Ризики</span><textarea className={rhythm.field} rows={2} maxLength={1500} value={draft.risks ?? ''} onChange={(event) => setDraft({ ...draft, risks: event.target.value })} /></label>}
          {!hidden.includes('notes') && <label><span className="block text-sm">Рішення й нотатки</span><textarea className={rhythm.field} rows={2} maxLength={1500} value={draft.notes ?? ''} onChange={(event) => setDraft({ ...draft, notes: event.target.value })} /></label>}
          {!hidden.includes('stages') && <Checklist label="Етапи" items={stages} onChange={setStages} />}
          <Checklist label="Критерії завершення" items={criteria} onChange={setCriteria} />
          {!draft.baseline?.length && criteria.length>0 && <button type="button" className={rhythm.action}
            data-variant="secondary" disabled={criteria.some(c=>!c.title.trim())}
            onClick={()=>setDraft({...draft,baseline:criteria.map(c=>c.title.trim())})}>Зафіксувати початкові критерії</button>}
          {!!draft.baseline?.length && <section className="border-l-2 border-[var(--life-accent)] pl-3 text-sm [overflow-wrap:anywhere]">
            <details>
              <summary className="cursor-pointer py-3 font-semibold">На старті · {draft.baseline.length} / зараз · {criteria.length}</summary>
              <ol className="list-inside list-decimal">{draft.baseline.map((text,i)=><li key={i}>{text}</li>)}</ol>
            </details>
            {scope.removed.map((text,i)=><p key={i}>Вилучено або змінено · {text}</p>)}
            {scope.added.map(i=><div key={criteria[i].key} className="flex flex-wrap items-center justify-between gap-1">
              <span>Додано · {criteria[i].title}</span>
              <button className={rhythm.action} data-variant="quiet" type="button" disabled={later.length>=50}
                onClick={()=>move(criteria[i],true)}>На наступний етап</button>
            </div>)}
          </section>}
          {later.length>0 && <div className="space-y-1 text-sm [overflow-wrap:anywhere]">
            <strong>Наступний етап · {later.length}</strong>
            {later.map(row=><div key={row.key} className="flex flex-wrap items-center justify-between">
              <span>{row.title}</span><button type="button" disabled={criteria.length>=50} className={rhythm.action}
                data-variant="quiet" onClick={()=>move(row,false)}>Повернути</button>
            </div>)}
          </div>}
          {!hidden.includes('fields') && <div className="space-y-2">
            {fields.map((f,i)=><div className="flex flex-wrap gap-2" key={i}>
              <input className={rhythm.field} required maxLength={60} placeholder="Назва поля" aria-label={'Назва поля '+(i+1)} value={f.label}
                onChange={e=>setDraft({...draft,fields:fields.map((item,j)=>j===i?{...item,label:e.target.value}:item)})}/>
              <input className={rhythm.field} maxLength={500} placeholder="Значення" aria-label={'Значення поля '+(i+1)} value={f.value}
                onChange={e=>setDraft({...draft,fields:fields.map((item,j)=>j===i?{...item,value:e.target.value}:item)})}/>
              <button type="button" className={rhythm.action} data-variant="quiet"
                onClick={()=>setDraft({...draft,fields:fields.filter((_,j)=>j!==i)})}>Прибрати поле</button>
            </div>)}
            <button type="button" className={rhythm.action} data-variant="secondary" disabled={fields.length>=12}
              onClick={()=>setDraft({...draft,fields:[...fields,{label:'',value:''}]})}>Додати власне поле</button>
          </div>}
          <button type="submit" className={rhythm.action}>{pending ? 'Зберігаємо…' : 'Зберегти паспорт'}</button>
        </fieldset>
        {feedback && <p role={feedback.tone === 'error' ? 'alert' : 'status'} className={`${rhythm.notice} mt-2`} data-tone={feedback.tone}>{feedback.message}</p>}
      </form>
    </details>
  );
}
