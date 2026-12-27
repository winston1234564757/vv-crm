'use client';

import { useActionState, useEffect, useRef } from 'react';
import { Plus } from 'lucide-react';
import { createQuickTaskAction } from '@/app/life/(app)/tasks/actions';
import { generateClientUuid, type ActionResult } from './types';

const INITIAL_STATE: ActionResult = {};

export function QuickAddTaskForm() {
  const [state, formAction, pending] = useActionState(createQuickTaskAction, INITIAL_STATE);
  const formRef = useRef<HTMLFormElement>(null);
  const idRef = useRef<string | null>(null);
  const idInputRef = useRef<HTMLInputElement>(null);

  // After a successful add: clear the form (DOM only) and prepare a fresh idempotency id for the next task.
  useEffect(() => {
    if (!state.ok) return;
    formRef.current?.reset();
    idRef.current = generateClientUuid();
  }, [state]);

  // The id is generated in the browser on submit, so the server HTML and the first client render match.
  function handleSubmit() {
    if (!idRef.current) idRef.current = generateClientUuid();
    if (idInputRef.current) idInputRef.current.value = idRef.current;
  }

  const titleError = state.fieldErrors?.title;

  return (
    <form ref={formRef} action={formAction} onSubmit={handleSubmit} className="space-y-2">
      <input ref={idInputRef} type="hidden" name="id" />
      <div className="mb-3 flex flex-wrap gap-2">
        {[
          ['5 хв · OLX','Оновити ціну в одному оголошенні OLX'],
          ['10 хв · Фото','Сфотографувати один товар для сайту'],
          ['15 хв · Допис','Написати короткий допис про новинки магазину'],
          ['30 хв · Сайт','Оновити картку товару на сайті'],
        ].map(([label, idea]) => <button type="button" key={label} disabled={pending}
          className="min-h-10 rounded-xl bg-blue-50 px-3 text-sm font-medium text-blue-800 hover:bg-blue-100"
          onClick={() => {
            const el = formRef.current?.querySelector<HTMLInputElement>('#quick-add-title');
            if (el) { el.value = idea; el.focus(); }
          }}>{label}</button>)}
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="min-w-0 flex-1">
          <label htmlFor="quick-add-title" className="sr-only">
            Нова задача на сьогодні
          </label>
          <input
            id="quick-add-title"
            name="title"
            type="text"
            required
            maxLength={500}
            autoComplete="off"
            placeholder="Що зробити сьогодні?"
            aria-invalid={titleError ? true : undefined}
            aria-describedby={titleError ? 'quick-add-title-error' : undefined}
            className="w-full rounded-xl border border-[#DDE4F0] bg-white px-3.5 py-2.5 text-base outline-none placeholder:text-[#94A3B8] focus:border-[#1338BE] focus:ring-2 focus:ring-[#1338BE]/20"
          />
        </div>
        <button
          type="submit"
          disabled={pending}
          aria-busy={pending || undefined}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1338BE] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#0B5FFF] disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          {pending ? 'Додаємо…' : 'Додати'}
        </button>
      </div>
      {titleError ? (
        <p id="quick-add-title-error" role="alert" className="text-xs text-red-600">
          {titleError}
        </p>
      ) : null}
      {state.error && !titleError ? (
        <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}
