"use client";

import { useEffect, useState } from "react";
import { findReferences, modelKey, suggestModel, type RepairEntry, type PartKey } from "@/lib/repair-supplement";
import { saveRepairEntry, changeCarePrice, estimateCare, loadCareHistory, loadCareWorkspace } from "@/lib/actions/care365";
import {
  parts, tiers, priceSchema, type CareDevice, type CareEstimate, type CareOffer,
  type CarePart, type CareTier, type CareWorkspace,
} from "@/lib/care365";

const field = "mt-1 block w-full rounded-xl border border-border-subtle bg-transparent p-3";
const button = "rounded-xl border border-border-subtle px-4 py-3 font-semibold disabled:opacity-50";
const money = (value: number) => value.toLocaleString("uk-UA") + " грн";
const kinds = Object.keys(parts) as CarePart[];

export function Care365Tab() {
  const [workspace, setWorkspace] = useState<CareWorkspace>();
  const [deviceQuery, setDeviceQuery] = useState("");
  const [deviceId, setDeviceId] = useState("");
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let live = true;
    loadCareWorkspace().then(data => {
      if (live) setWorkspace(data);
    }).catch(() => {
      if (live) setMessage("Не вдалося завантажити ціни. Перевірте доступ.");
    });
    return () => { live = false; };
  }, [version]);

  function refresh(note: string) {
    setWorkspace(undefined);
    setMessage(note);
    setVersion(v => v + 1);
  }

  const device = workspace?.devices.find(d => d.id === deviceId);
  const term = modelKey(deviceQuery);
  const matches = workspace?.devices.filter(d =>
    !term || modelKey([d.brand, d.model, d.storage, d.color, d.id].join(" ")).includes(term)
  ) ?? [];
  return <section className="card space-y-5 p-5 text-sm">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-xl font-bold">Care 365+ · Ціни на вітрині</h2>
      <button className={button} disabled={busy} onClick={() => refresh("")}>Оновити</button>
    </div>
    <p role="status">{message || (!workspace ? "Завантажуємо ціни…" : "")}</p>
    {workspace && (!workspace.ready ? <p>Дані недоступні. Оновіть сторінку перед змінами.</p>
      : !workspace.devices.length ? <p>На вітрині немає доступних пристроїв.</p>
      : <>
        <label className="block">Знайти пристрій на вітрині
          <input className={field} type="search" value={deviceQuery} disabled={busy}
            placeholder="Модель, пам’ять, колір або код" onChange={e => setDeviceQuery(e.target.value)} />
        </label>
        {term && !matches.length && <p role="status">Збігів немає. Спробуйте коротшу назву.</p>}
        {matches.length > 0 && matches.length <= 6 && <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {matches.map(d => {
            const listed = workspace.offers.filter(r => r.device_id === d.id && r.current && r.active);
            return <button type="button" className={button+" text-left aria-pressed:ring-2 aria-pressed:ring-blue-600"}
              key={d.id} disabled={busy} aria-pressed={deviceId === d.id} onClick={() => {setDeviceId(d.id);setMessage("");}}>
              <strong>{[d.brand,d.model,d.storage,d.color].filter(Boolean).join(" ")}</strong>
              <span className="block text-xs font-normal">{money(d.price)} · #{d.id.slice(0,8)}</span>
              <span className="mt-1 block text-xs">{listed.map(r => parts[r.kind]+" "+money(r.price)).join(" · ") || "Немає активних цін"}</span>
            </button>;
          })}
        </div>}
        <label className="block">Пристрій на вітрині
          <select className={field} value={device?.id ?? ""} disabled={busy} onChange={e => {
            setDeviceId(e.target.value);
            setMessage("");
          }}>
            <option value="">Оберіть пристрій</option>
            {workspace.devices.filter(d => d.id === deviceId || matches.includes(d)).map(d => <option key={d.id} value={d.id}>
              {[d.brand, d.model, d.storage, d.color, money(d.price), "#" + d.id.slice(0, 8)].filter(Boolean).join(" · ")}
            </option>)}
          </select>
        </label>
        {!workspace.owner && <p>Ціни публікує та знімає з вітрини власник.</p>}
        {device && <Editor key={device.id} {...{device, workspace, refresh, busy, setBusy, setMessage}}
          onModelSaved={entry => setWorkspace(previous => previous && ({...previous, models:[
            {id:entry.id!,label:entry.label,category:entry.category,brand:entry.brand,entry},
            ...previous.models.filter(m=>m.id!==entry.id),
          ]}))} />}
      </>)}
  </section>;
}

function Editor({device, workspace, refresh, busy, setBusy, setMessage, onModelSaved}: {
  onModelSaved: (entry: RepairEntry) => void;
  device: CareDevice;
  workspace: CareWorkspace;
  refresh: (note: string) => void;
  busy: boolean;
  setBusy: (value: boolean) => void;
  setMessage: (note: string) => void;
}) {
  const [kind, setKind] = useState<CarePart>(device.type==="laptop" ? "battery" : "display");
  const [tier, setTier] = useState<CareTier>("optimal");
  const models = workspace.models.filter(m => m.category === device.type);
  const suggested = suggestModel(device,models);
  const [model,setModel] = useState(suggested);
  const [query,setQuery] = useState(()=>suggested ? "" : device.model?.trim()??"");
  const [editing,setEditing] = useState<RepairEntry | null>(null);
  const [revision,reevaluate] = useState(0);
  const selected = models.find(m=>m.id===model);
  const filtered = findReferences(query,models);
  const initialLabel = [device.brand && !modelKey(device.model??"").startsWith(modelKey(device.brand)) ? device.brand : "",device.model].filter(Boolean).join(" ");
  const [history, setHistory] = useState<CareOffer[] | null>();
  const [estimate, setEstimate] = useState<CareEstimate | null>();
  const [price, setPrice] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const offer = (k: CarePart) => workspace.offers.find(r => r.device_id === device.id && r.kind === k);
  const current = offer(kind);
  const valid = !!estimate && priceSchema.safeParse(Number(price)).success && confirmed;

  useEffect(() => {
    let live = true;
    loadCareHistory(device.id).then(rows => { if (live) setHistory(rows); })
      .catch(() => { if (live) setHistory(null); });
    return () => { live = false; };
  }, [device.id]);

  useEffect(() => {
    let live = true;
    if (model) estimateCare({category: device.type, model, kind, tier})
      .then(result => { if (live) setEstimate(result); })
      .catch(() => { if (live) setEstimate(null); });
    return () => { live = false; };
  }, [device.type, kind, model, tier, revision]);

  function reset() {
    setConfirmed(false);
    setPrice("");
    setEstimate(undefined);
    setMessage("");
  }

  async function save(withdraw: boolean) {
    if (busy || !workspace.owner || (!withdraw && !valid)) return;
    if (withdraw && !window.confirm("Зняти з вітрини ціну на " + parts[kind].toLowerCase() + "?")) return;
    setBusy(true);
    try {
      const {error} = await changeCarePrice({
        device, kind, revision: current?.revision ?? 0,
        approval: withdraw ? null : {category: device.type, model, kind, tier, price: Number(price), confirmed: true},
      });
      if (error) setMessage(error);
      else refresh(withdraw ? "Ціну знято з вітрини." : "Ціну опубліковано.");
    } catch {
      setMessage("Оновіть дані й перевірте історію перед повторною спробою.");
    } finally {
      setBusy(false);
    }
  }

  return <>
    <fieldset disabled={busy} className="space-y-4">
      <legend className="mb-2 font-semibold">Деталь для захисту</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        {kinds.filter(k=>device.type!=="laptop" || k==="battery").map(k => {
          const row = offer(k);
          return <button key={k} aria-pressed={kind === k} className={button + " text-left aria-pressed:ring-2 aria-pressed:ring-blue-600"}
            onClick={() => { if (kind !== k) { reset(); setKind(k); } }}>
            {parts[k]}
            <span className="mt-1 block font-normal">{!row ? "Без ціни" :
              [row.active ? row.current ? "На вітрині" : "Картку змінено" : "Знято", money(row.price), tiers[row.tier], "№" + row.revision].join(" · ")}
            </span>
          </button>;
        })}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="min-w-0">
          <label className="block">Пошук у прайсі ремонту
            <input type="search" className={field} placeholder="Назва або код, наприклад SM-A546"
              value={query} onChange={e=>{ setQuery(e.target.value); setModel(""); reset(); setEditing(null); }} />
          </label>
          <label className="mt-3 block">Модель у прайсі ремонту
            <select className={field} value={model} onChange={e=>{ reset(); setModel(e.target.value); setEditing(null); }}>
              <option value="">{filtered.length ? "Знайдено моделей · "+filtered.length : "Збігів немає"}</option>
              {filtered.map(m=><option key={m.id} value={m.id}>{m.label}</option>)}
            </select>
          </label>
          {query && !model && !editing && <div className="mt-1 grid divide-y divide-border-subtle">
            {filtered.slice(0,5).map(m=><button type="button" key={m.id} className="py-3 text-left font-medium hover:underline"
              onClick={()=>{reset(); setEditing(null); setModel(m.id);}}>{m.label}</button>)}
          </div>}
          {model && model===suggested && <p className="mt-2 text-muted">Модель підібрано з картки. Звірте модифікацію.</p>}
          {workspace.owner && !editing && <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className={button} onClick={()=>{reset(); setEditing({
              id:null, revision:0, category:device.type as RepairEntry["category"], brand:device.brand??"",
              label:initialLabel, costs:{},
            });}}>+ Додати модель у прайс</button>
            {selected?.entry && <button type="button" className={button} onClick={()=>{reset(); setEditing(selected.entry!);}}>Редагувати ціни деталей</button>}
          </div>}
        </div>
        <label>Клас деталі
          <select className={field} value={tier} onChange={e => { reset(); setTier(e.target.value as CareTier); }}>
            {Object.entries(tiers).map(([key,label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
      </div>
      {editing && workspace.owner && <PriceEntry initial={editing} busy={busy} setBusy={setBusy}
        cancel={()=>{setEditing(null); reevaluate(v=>v+1);}}
        done={entry=>{
          reset();
          setQuery("");
          onModelSaved(entry);
          reevaluate(v=>v+1);
          setModel(entry.id!);
          if(!entry.costs[`${kind}_${tier}`]) {
            const [nextKind,nextTier]=Object.keys(entry.costs)[0].split("_");
            setKind(nextKind as CarePart); setTier(nextTier as CareTier);
          }
          setEditing(null);
          setMessage("Прайс ремонту збережено. Ціну Care 365+ затвердьте окремо.");
        }} />}
      {model && !editing && <div role="status">{estimate === undefined ? "Розраховуємо…" : !estimate ?
        "Немає точного розрахунку. Перевірте прайс і клас деталі." :
        <p>Деталь {money(estimate.part)} · Робота {money(estimate.work)} · Рекомендовано <strong>{money(estimate.recommended)}</strong></p>}
      </div>}
      {workspace.owner && !editing && estimate && <>
        <label className="block">Кінцева ціна, грн
          <input type="number" inputMode="numeric" min={1} step={1} className={field}
            value={price} onChange={e => { setPrice(e.target.value); setConfirmed(false); }} />
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />
          Модель і клас перевірено. Підтверджую ціну для покупця.
        </label>
        <button className={button + " bg-blue-700 text-white"} disabled={!valid} onClick={() => save(false)}>Опублікувати ціну</button>
      </>}
      {workspace.owner && current?.active && <button className={button} onClick={() => save(true)}>Зняти ціну</button>}
    </fieldset>
    <details>
      <summary className="cursor-pointer font-semibold">Історія цін</summary>
      {!history ? history === null ? "Історія недоступна" : "Завантажуємо…" : !history.length ? "Змін ще немає" :
        history.map(row => <p key={row.kind + row.revision} className="border-b border-border-subtle py-2">
          {[new Date(row.changed_at).toLocaleString("uk-UA", {timeZone: "Europe/Kyiv"}), parts[row.kind], row.model_label, tiers[row.tier], money(row.price), row.active ? "Публікація" : "Зняття", "№" + row.revision].join(" · ")}
        </p>)}
    </details>
  </>;
}

function PriceEntry({initial,busy,setBusy,done,cancel}:{
  initial:RepairEntry;busy:boolean;setBusy:(state:boolean)=>void;done:(entry:RepairEntry)=>void;cancel:()=>void;
}) {
  const [brand,setBrand]=useState(initial.brand);
  const [label,setLabel]=useState(initial.label);
  const [costs,setCosts]=useState(initial.costs);
  const [error,setError]=useState("");
  async function save() {
    if(busy)return;
    setBusy(true);
    try {
      const entry={...initial,brand:brand.trim(),label:label.trim(),costs};
      const result=await saveRepairEntry(entry);
      if(!result.id) return setError(result.error??"Не вдалося записати ціни.");
      done({...entry,id:result.id,revision:entry.revision+1});
    } catch {setError("Перевірте з’єднання та оновіть прайс перед повторенням.");}
    finally {setBusy(false);}
  }
  return <section className="space-y-4 rounded-2xl border border-border p-4">
    <h3 className="font-semibold">{initial.id?"Ціни деталей":"Нова модель"} · Спільний прайс ремонту</h3>
    <p className="text-muted">Вкажіть закупівельну ціну у гривнях без доставки й роботи. Невідомі ціни залиште порожніми. Покупці побачать лише орієнтовну вартість ремонту.</p>
    <div className="grid gap-3 sm:grid-cols-2">
      <label>Бренд<input className={field} maxLength={50} value={brand} readOnly={!!initial.id} onChange={e=>setBrand(e.target.value)}/></label>
      <label>Повна назва з брендом<input className={field} maxLength={120} value={label} readOnly={!!initial.id} onChange={e=>setLabel(e.target.value)}/></label>
    </div>
    {kinds.filter(k=>initial.category!=="laptop" || k==="battery").map(k=><fieldset key={k}>
      <legend className="mb-2 font-semibold">{parts[k]} · грн</legend>
      <div className="grid gap-3 sm:grid-cols-3">{Object.entries(tiers).map(([tier,title])=>{
        const key=(k+"_"+tier) as PartKey;
        return <label key={key}>{title}<input type="number" min={1} max={9999999} step={1} inputMode="numeric" className={field}
          value={costs[key]??""} placeholder="—" onChange={e=>{
            const next={...costs};
            if(e.target.value)next[key]=Number(e.target.value); else delete next[key];
            setCosts(next);
          }}/></label>;
      })}</div>
    </fieldset>)}
    {error && <p role="alert" className="text-danger">{error}</p>}
    <div className="flex flex-wrap gap-2">
      <button type="button" className={button+" bg-accent text-on-accent"} disabled={busy} onClick={save}>Зберегти в прайс ремонту</button>
      <button className={button} type="button" onClick={cancel}>Скасувати</button>
    </div>
  </section>;
}
