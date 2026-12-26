"use client";

import { useState } from "react";
import Image from "next/image";
import { ArrowDown, ArrowUp, Check, Plus, Trash2 } from "lucide-react";
import {
  conditionParts, conditionStates, isConditionPhoto, readDeviceFindings, type DeviceFinding,
} from "@/lib/device-condition";

const inputClass = "min-h-11 w-full rounded-xl border border-warm-border bg-warm-surface px-3 py-2 text-sm text-text-primary focus:border-violet/60";
const controlClass = "flex h-10 w-10 items-center justify-center rounded-xl text-text-secondary hover:bg-warm-sidebar disabled:opacity-30";

export function DeviceInspection({ initial, photos }: { initial: unknown; photos: string[] }) {
  const [entries, setEntries] = useState(() => readDeviceFindings(initial, photos));
  const [dirty, setDirty] = useState(false);
  const gallery = photos.filter(isConditionPhoto);
  const rows = entries.map(row => ({ ...row, photos: row.photos.filter(url => gallery.includes(url)) }));
  const removed = rows.some((row, i) => row.photos.length !== entries[i].photos.length);

  function replace(next: DeviceFinding[]) {
    setDirty(true);
    setEntries(next);
  }

  function patch(index: number, changes: Partial<DeviceFinding>) {
    replace(rows.map((row, i) => i === index ? { ...row, ...changes } : row));
  }

  function move(index: number, offset: number) {
    const ordered = [...rows];
    const [item] = ordered.splice(index, 1);
    ordered.splice(index + offset, 0, item);
    replace(ordered);
  }

  return (
    <section className="mt-4 space-y-3 rounded-2xl border border-warm-border bg-warm-sidebar/40 p-4">
      <div>
        <h4 className="font-semibold text-text-primary">Що варто знати покупцю</h4>
        <p className="mt-1 text-xs leading-relaxed text-text-secondary">
          Ці записи й фото побачать у магазині. Додавайте лише оглянуті вузли.
          Для кожного недоліку можна додати окремий запис. Залиште особисті дані та службові нотатки поза цим блоком.
        </p>
      </div>
      {(dirty || removed) && <input type="hidden" name="public_condition" value={JSON.stringify(rows)} />}
      {removed && <p role="status" className="text-sm text-text-secondary">Видалені з галереї фото прибрано з опису.</p>}
      {rows.map((row, i) => (
        <fieldset key={i} className="min-w-0 space-y-3 border-t border-warm-border pt-3">
          <legend className="sr-only">Запис {i + 1}</legend>
          <div className="flex items-center gap-1">
            <strong className="mr-auto text-sm text-text-primary">{i + 1}. {conditionParts[row.part]}</strong>
            <button type="button" className={controlClass} aria-label={"Підняти запис " + (i + 1)}
              disabled={!i} onClick={() => move(i, -1)}><ArrowUp size={16} /></button>
            <button type="button" className={controlClass} aria-label={"Опустити запис " + (i + 1)}
              disabled={i === rows.length - 1} onClick={() => move(i, 1)}><ArrowDown size={16} /></button>
            <button type="button" className={controlClass} aria-label={"Видалити запис " + (i + 1)}
              onClick={() => replace(rows.filter((_, idx) => idx !== i))}><Trash2 size={16} /></button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs text-text-secondary">Вузол
              <select className={inputClass} value={row.part}
                onChange={e => patch(i, { part: e.target.value as DeviceFinding["part"] })}>
                {Object.entries(conditionParts).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
              </select>
            </label>
            <label className="text-xs text-text-secondary">Стан
              <select className={inputClass} value={row.state}
                onChange={e => patch(i, { state: e.target.value as DeviceFinding["state"] })}>
                {Object.entries(conditionStates).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
              </select>
            </label>
          </div>
          <label className="block text-xs text-text-secondary">Опис для покупця {row.state !== "intact" && "· обов’язково"}
            <textarea className={inputClass} rows={2} required={row.state !== "intact"} maxLength={300}
              placeholder="Наприклад, тонка подряпина біля нижнього краю. Помітна під кутом."
              value={row.note} onChange={e => patch(i, { note: e.target.value })} />
          </label>
          {gallery.length ? (
            <div className="space-y-2">
              <p className="text-xs text-text-secondary">Виберіть фото з галереї · {row.photos.length} з 8</p>
              <div className="flex gap-2 overflow-x-auto p-1">
                {gallery.map((url, idx) => {
                  const chosen = row.photos.includes(url);
                  return (
                    <button key={url + idx} type="button" aria-pressed={chosen} aria-label={"Фото " + (idx + 1)}
                      disabled={!chosen && row.photos.length >= 8}
                      className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-warm-border aria-pressed:ring-2 aria-pressed:ring-violet disabled:opacity-40"
                      onClick={() => patch(i, { photos: chosen ? row.photos.filter(item => item !== url) : [...row.photos, url] })}>
                      <Image unoptimized fill src={url} alt="" className="object-cover" />
                      {chosen && <Check size={20} className="absolute right-1 bottom-1 rounded-full bg-violet p-1 text-white" />}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : <p className="text-xs text-text-secondary">Завантажте фото пристрою вище, щоб додати його до запису.</p>}
        </fieldset>
      ))}
      {rows.length < 12 && <button type="button" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-violet"
        onClick={() => replace([...rows, { part: "screen", state: "wear", note: "", photos: [] }])}>
        <Plus size={16} /> Додати запис про стан
      </button>}
    </section>
  );
}
