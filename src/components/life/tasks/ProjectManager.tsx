'use client';

import { useActionState, useEffect, useRef } from 'react';
import { Archive, ArchiveRestore, FolderPlus, Trash2 } from 'lucide-react';
import {
  createProjectAction,
  deleteProjectAction,
  updateProjectAction,
} from '@/app/life/(app)/tasks/actions';
import type { LifeProjectRow } from '@/lib/life/domain/tasks';
import { generateClientUuid, type ActionResult } from './types';

const INITIAL_STATE: ActionResult = {};

function ProjectCreateForm() {
  const [state, formAction, pending] = useActionState(createProjectAction, INITIAL_STATE);
  const formRef = useRef<HTMLFormElement>(null);
  const idRef = useRef<string | null>(null);
  const idInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!state.ok) return;
    formRef.current?.reset();
    idRef.current = generateClientUuid();
  }, [state]);

  // Generated in the browser on submit to avoid server/client markup mismatches.
  function handleSubmit() {
    if (!idRef.current) idRef.current = generateClientUuid();
    if (idInputRef.current) idInputRef.current.value = idRef.current;
  }

  const nameError = state.fieldErrors?.name ?? state.fieldErrors?.sort_order;

  return (
    <form ref={formRef} action={formAction} onSubmit={handleSubmit} className="mt-3 space-y-2">
      <input ref={idInputRef} type="hidden" name="id" />
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1">
          <label htmlFor="project-create-name" className="sr-only">
            Назва проєкту
          </label>
          <input
            id="project-create-name"
            name="name"
            type="text"
            required
            maxLength={200}
            autoComplete="off"
            placeholder="Назва проєкту"
            aria-invalid={nameError ? true : undefined}
            aria-describedby={nameError ? 'project-create-name-error' : undefined}
            className="w-full rounded-xl border border-[#DDE4F0] bg-white px-3.5 py-2.5 text-base outline-none placeholder:text-[#94A3B8] focus:border-[#1338BE] focus:ring-2 focus:ring-[#1338BE]/20"
          />
        </div>
        <div className="flex items-center gap-2">
          <label htmlFor="project-create-color" className="sr-only">
            Колір проєкту
          </label>
          <input
            id="project-create-color"
            name="color"
            type="color"
            defaultValue="#1338BE"
            title="Колір проєкту"
            className="h-10 w-12 shrink-0 cursor-pointer rounded-xl border border-[#DDE4F0] bg-white p-1"
          />
          <button
            type="submit"
            disabled={pending}
            aria-busy={pending || undefined}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1338BE] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#0B5FFF] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <FolderPlus className="h-4 w-4" aria-hidden="true" />
            {pending ? 'Створюємо…' : 'Створити проєкт'}
          </button>
        </div>
      </div>
      {nameError ? (
        <p id="project-create-name-error" role="alert" className="text-xs text-red-600">
          {nameError}
        </p>
      ) : null}
      {state.error && !nameError ? (
        <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}

function ProjectRow({ project }: { project: LifeProjectRow }) {
  const [archiveState, archiveAction, archivePending] = useActionState(updateProjectAction, INITIAL_STATE);
  const [deleteState, deleteAction, deletePending] = useActionState(deleteProjectAction, INITIAL_STATE);

  const archived = project.archived_at !== null;
  const error = archiveState.error ?? deleteState.error;

  return (
    <li className="rounded-xl border border-[#DDE4F0] bg-white px-3 py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className="h-3 w-3 shrink-0 rounded-full bg-[#94A3B8]"
            style={project.color ? { backgroundColor: project.color } : undefined}
            aria-hidden="true"
          />
          <span className={`truncate text-sm font-medium ${archived ? 'text-[#64748B]' : 'text-[#0B1220]'}`}>
            {project.name}
          </span>
          {archived ? (
            <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-[#475569]">
              Архів
            </span>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <form action={archiveAction}>
            <input type="hidden" name="id" value={project.id} />
            <input type="hidden" name="archived" value={archived ? 'false' : 'true'} />
            <button
              type="submit"
              disabled={archivePending}
              aria-busy={archivePending || undefined}
              className="inline-flex items-center gap-1 rounded-lg border border-[#DDE4F0] px-2.5 py-1.5 text-xs font-medium text-[#475569] transition-colors hover:bg-[#F6F8FC] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {archived ? (
                <ArchiveRestore className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Archive className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {archivePending ? 'Зберігаємо…' : archived ? 'Відновити' : 'Архівувати'}
            </button>
          </form>

          <form action={deleteAction}>
            <input type="hidden" name="id" value={project.id} />
            <button
              type="submit"
              disabled={deletePending}
              aria-busy={deletePending || undefined}
              onClick={(event) => {
                if (!window.confirm('Видалити проєкт?')) event.preventDefault();
              }}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-red-600 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              {deletePending ? 'Видаляємо…' : 'Видалити'}
            </button>
          </form>
        </div>
      </div>

      {error ? (
        <p role="alert" className="mt-1.5 text-xs text-red-600">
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
    <section
      aria-labelledby="projects-heading"
      className="rounded-2xl border border-[#DDE4F0] bg-white p-4 md:p-5"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="projects-heading" className="text-base font-semibold">
          Проєкти
        </h2>
        <span className="text-xs text-[#64748B]">
          Активних: {activeCount} · Архівних: {archivedCount}
        </span>
      </div>
      <p className="mt-1 text-xs text-[#64748B]">Проєкт з задачами можна лише архівувати.</p>

      <ProjectCreateForm />

      {projects.length === 0 ? (
        <p className="mt-4 rounded-xl border border-dashed border-[#DDE4F0] px-3 py-2.5 text-sm text-[#64748B]">
          Проєктів ще немає — створіть перший, щоб групувати задачі.
        </p>
      ) : (
        <ul className="mt-4 space-y-2">
          {projects.map((project) => (
            <ProjectRow key={project.id} project={project} />
          ))}
        </ul>
      )}
    </section>
  );
}
