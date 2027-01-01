'use client';

import { useActionState, useState } from 'react';
import { Archive, ArchiveRestore, FolderPlus, Trash2 } from 'lucide-react';
import {
  createProjectAction,
  deleteProjectAction,
  updateProjectAction,
} from '@/app/life/(app)/tasks/actions';
import { emitLifeToast } from '@/components/life/ui/LifeToast';
import { TIER_LABELS, type ComplexityTier } from '@/lib/life/domain/hierarchy';
import type { LifeProjectRow } from '@/lib/life/domain/tasks';
import { generateClientUuid, type ActionResult } from './types';

const PROJECT_AREA_OPTIONS = [
  { key: '', label: 'Без сфери' },
  { key: 'shop', label: 'Магазин' },
  { key: 'finance', label: 'Фінанси' },
  { key: 'car', label: 'Авто' },
  { key: 'health', label: 'Здоров’я' },
  { key: 'home', label: 'Дім' },
  { key: 'people', label: 'Люди' },
  { key: 'kitchen', label: 'Кухня' },
  { key: 'growth', label: 'Розвиток' },
  { key: 'personal', label: 'Особисте' },
] as const;

const INITIAL_STATE: ActionResult = {};

const CRAFT_PROJECT_SWATCHES = [
  { hex: '#1646CB', label: 'Кобальт' },
  { hex: '#0F6E76', label: 'Бірюза' },
  { hex: '#C85A32', label: 'Теракота' },
  { hex: '#1B6B4F', label: 'Смарагд' },
  { hex: '#523E9C', label: 'Індіго' },
  { hex: '#B8781A', label: 'Вохра' },
  { hex: '#B83B68', label: 'Ягода' },
  { hex: '#141518', label: 'Обсидіан' },
] as const;

function ProjectCreateForm() {
  const [name, setName] = useState('');
  const [selectedColor, setSelectedColor] = useState<string>(CRAFT_PROJECT_SWATCHES[0].hex);
  const [selectedTier, setSelectedTier] = useState<ComplexityTier>(2);
  const [selectedArea, setSelectedArea] = useState('');
  const [draftId, setDraftId] = useState<string>(() => generateClientUuid());

  const [state, formAction, pending] = useActionState(
    async (prev: ActionResult, formData: FormData) => {
      const res = await createProjectAction(prev, formData);
      if (res.ok) {
        setName('');
        setDraftId(generateClientUuid());
      }
      return res;
    },
    INITIAL_STATE,
  );

  const nameError = state.fieldErrors?.name ?? state.fieldErrors?.sort_order;

  return (
    <form action={formAction} className="space-y-3 rounded-[20px] bg-[var(--life-surface-subtle)] p-4">
      <input type="hidden" name="id" value={draftId} />
      <input type="hidden" name="color" value={selectedColor} />
      <input type="hidden" name="complexity_tier" value={String(selectedTier)} />
      <input type="hidden" name="area" value={selectedArea} />

      <div className="space-y-1.5">
        <label htmlFor="project-create-name" className="block text-[12px] font-medium text-[var(--life-text-muted)]">
          Новий проєкт
        </label>
        <input
          id="project-create-name"
          name="name"
          type="text"
          required
          maxLength={200}
          autoComplete="off"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Наприклад: Магазин, Ремонт авто…"
          aria-invalid={nameError ? true : undefined}
          aria-describedby={nameError ? 'project-create-name-error' : undefined}
          className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-v2)] px-3.5 text-[14px] font-medium text-[#141518] placeholder:text-[var(--life-text-subtle)] focus:outline-none focus:ring-2 focus:ring-[#1646CB]"
        />
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <div className="flex items-center gap-1">
          {([1, 2, 3] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setSelectedTier(t)}
              className={`min-h-8 flex-1 rounded-full px-2 text-[11.5px] font-semibold transition-colors ${
                selectedTier === t
                  ? 'bg-[#141518] text-white'
                  : 'bg-[var(--life-surface-v2)] text-[var(--life-text-muted)]'
              }`}
            >
              {TIER_LABELS.project[t]}
            </button>
          ))}
        </div>

        <select
          aria-label="Сфера проєкту"
          value={selectedArea}
          onChange={(e) => setSelectedArea(e.target.value)}
          className="min-h-8 rounded-full bg-[var(--life-surface-v2)] px-3 text-[12px] font-medium text-[#141518]"
        >
          {PROJECT_AREA_OPTIONS.map((a) => (
            <option key={a.key} value={a.key}>
              {a.label}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="Колір проєкту">
          {CRAFT_PROJECT_SWATCHES.map((swatch) => {
            const active = selectedColor === swatch.hex;
            return (
              <button
                key={swatch.hex}
                type="button"
                role="radio"
                aria-checked={active}
                aria-label={swatch.label}
                title={swatch.label}
                onClick={() => setSelectedColor(swatch.hex)}
                className={`h-7 w-7 rounded-full transition-transform ${
                  active ? 'scale-110 ring-2 ring-[#141518] ring-offset-2 ring-offset-[var(--life-surface-subtle)]' : 'hover:scale-105'
                }`}
                style={{ backgroundColor: swatch.hex }}
              />
            );
          })}
        </div>

        <button
          type="submit"
          disabled={pending || name.trim().length === 0}
          aria-busy={pending || undefined}
          className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full bg-[#141518] px-4 text-[13px] font-medium text-[#FCFCFA] transition-colors hover:bg-[#23252a] disabled:cursor-not-allowed disabled:opacity-45"
        >
          <FolderPlus className="h-4 w-4" aria-hidden="true" />
          {pending ? 'Створюю…' : 'Створити'}
        </button>
      </div>

      {nameError ? (
        <p id="project-create-name-error" role="alert" className="text-[12.5px] font-medium text-[var(--life-error)]">
          {nameError}
        </p>
      ) : null}
      {state.error && !nameError ? (
        <p role="alert" className="rounded-[12px] bg-[var(--life-error-tint)] px-3 py-2 text-[12.5px] font-medium text-[var(--life-error)]">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}

function ProjectRow({ project }: { project: LifeProjectRow }) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [archiveState, archiveAction, archivePending] = useActionState(updateProjectAction, INITIAL_STATE);
  const [deleteState, deleteAction, deletePending] = useActionState(
    async (prev: ActionResult, fd: FormData) => {
      const res = await deleteProjectAction(prev, fd);
      if (res.ok) emitLifeToast({ message: `Проєкт «${project.name}» видалено`, tone: 'ok' });
      return res;
    },
    INITIAL_STATE,
  );

  const archived = project.archived_at !== null;
  const error = archiveState.error ?? deleteState.error;

  return (
    <li className="rounded-[18px] bg-[var(--life-surface-subtle)]/75 px-3.5 py-3 transition-colors hover:bg-[var(--life-surface-subtle)]">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className="h-3 w-3 shrink-0 rounded-full bg-[var(--life-text-subtle)]"
            style={project.color ? { backgroundColor: project.color } : undefined}
            aria-hidden="true"
          />
          <span className={`truncate text-[14px] font-medium ${archived ? 'text-[var(--life-text-muted)] line-through' : 'text-[#141518]'}`}>
            {project.name}
          </span>
          {archived ? (
            <span className="shrink-0 rounded-full bg-[var(--life-surface-v2)] px-2 py-0.5 text-[11px] font-medium text-[var(--life-text-muted)]">
              Архів
            </span>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <form action={archiveAction}>
            <input type="hidden" name="id" value={project.id} />
            <input type="hidden" name="archived" value={archived ? 'false' : 'true'} />
            <button
              type="submit"
              disabled={archivePending}
              aria-busy={archivePending || undefined}
              className="inline-flex min-h-8 items-center gap-1.5 rounded-full bg-[var(--life-surface-v2)] px-3 text-[12px] font-medium text-[#141518] transition-colors hover:bg-[#141518] hover:text-[#FCFCFA] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {archived ? (
                <ArchiveRestore className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Archive className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {archivePending ? 'Зберігаю…' : archived ? 'Відновити' : 'В архів'}
            </button>
          </form>

          {confirmDelete ? (
            <form action={deleteAction} className="flex items-center gap-1">
              <input type="hidden" name="id" value={project.id} />
              <button
                type="submit"
                disabled={deletePending}
                aria-busy={deletePending || undefined}
                className="min-h-8 rounded-full bg-[var(--life-error)] px-2.5 text-[11.5px] font-semibold text-white"
              >
                {deletePending ? '…' : 'Видалити'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="min-h-8 rounded-full bg-[var(--life-surface-v2)] px-2.5 text-[11.5px] font-medium text-[#141518]"
              >
                Ні
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              aria-label={`Видалити проєкт ${project.name}`}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[var(--life-error-tint)] text-[var(--life-error)] transition-opacity hover:opacity-85"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {error ? (
        <p role="alert" className="mt-2 rounded-[10px] bg-[var(--life-error-tint)] px-2.5 py-1.5 text-[12px] font-medium text-[var(--life-error)]">
          {error}
        </p>
      ) : null}
    </li>
  );
}

export function ProjectManager({ projects }: { projects: LifeProjectRow[] }) {
  const archivedCount = projects.filter((project) => project.archived_at !== null).length;
  const activeCount = projects.length - archivedCount;

  return (
    <section aria-labelledby="projects-heading" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="projects-heading" className="text-[14px] font-semibold text-[#141518]">
          Список проєктів
        </h2>
        <div className="flex items-center gap-1.5 text-[12px] font-medium text-[var(--life-text-muted)] tabular-nums">
          <span className="rounded-full bg-[var(--life-surface-subtle)] px-2.5 py-1">
            Активних · {activeCount}
          </span>
          {archivedCount > 0 ? (
            <span className="rounded-full bg-[var(--life-surface-subtle)] px-2.5 py-1">
              Архів · {archivedCount}
            </span>
          ) : null}
        </div>
      </div>

      <ProjectCreateForm />

      <p className="text-[12px] text-[var(--life-text-muted)]">
        Проєкт, у якому вже є задачі, безпечніше архівувати: задачі залишаться в історії.
      </p>

      {projects.length === 0 ? (
        <div className="rounded-[20px] bg-[var(--life-surface-subtle)]/70 p-5 text-center text-[13.5px] text-[var(--life-text-muted)]">
          Проєктів ще немає. Створи перший вище, щоб групувати задачі за напрямами.
        </div>
      ) : (
        <ul className="space-y-2">
          {projects.map((project) => (
            <ProjectRow key={project.id} project={project} />
          ))}
        </ul>
      )}
    </section>
  );
}
