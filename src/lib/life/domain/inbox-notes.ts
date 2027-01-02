import {
  areaSchema,
  entryNames,
  type Area,
  type Entry,
} from '@/lib/life/domain/journal';
import { areaNames } from '@/lib/life/domain/plan';

export const NOTE_SECTION_KINDS = ['note', 'diary', 'win', 'experiment'] as const;
export type NoteKind = (typeof NOTE_SECTION_KINDS)[number];
export type NotesFilterTab = 'all' | NoteKind;

export const JOURNAL_AREAS: readonly Area[] = [
  'personal',
  'shop',
  'money',
  'health',
  'home',
  'people',
  'car',
  'kitchen',
  'growth',
];

export const NOTE_KIND_META: Record<
  NoteKind | 'thought',
  { label: string; plural: string; placeholder: string; shortHint: string }
> = {
  thought: {
    label: 'Думка',
    plural: 'Думки',
    placeholder: 'Швидка думка, ідея чи щось не забути…',
    shortHint: 'Потрапить у чергу Вхідних',
  },
  note: {
    label: 'Нотатка',
    plural: 'Нотатки',
    placeholder: 'Заголовок нотатки…',
    shortHint: 'Збережена база знань',
  },
  diary: {
    label: 'Щоденник',
    plural: 'Щоденник',
    placeholder: 'Що важливого сталося сьогодні…',
    shortHint: 'Хроніка дня й рефлексія',
  },
  win: {
    label: 'Перемога',
    plural: 'Перемоги',
    placeholder: 'Чим сьогодні можна пишатися…',
    shortHint: 'Фіксація реальних досягнень',
  },
  experiment: {
    label: 'Експеримент',
    plural: 'Експерименти',
    placeholder: 'Що хочеш перевірити на практиці…',
    shortHint: 'Гіпотеза → перевірка → висновок',
  },
};

export function normalizeJournalArea(area: string | null | undefined): Area {
  if (!area) return 'personal';
  if (area === 'finance') return 'money';
  const parsed = areaSchema.safeParse(area);
  return parsed.success ? parsed.data : 'personal';
}

export function normalizeV2Area(area: Area): string {
  return area === 'money' ? 'finance' : area;
}

export function formatShortUkDate(isoDay: string): string {
  const parts = isoDay.split('-');
  if (parts.length !== 3) return isoDay;
  return `${parts[2]}.${parts[1]}.${parts[0]}`;
}

function normalizeQuery(raw: string): string {
  return raw.trim().toLocaleLowerCase('uk');
}

function entrySearchBlob(entry: Entry): string {
  return [
    entry.title,
    entry.text,
    areaNames[entry.area],
    entryNames[entry.kind],
    entry.detail?.details ?? '',
    entry.detail?.outcome ?? '',
    entry.detail?.result ?? '',
    entry.detail?.link ?? '',
    ...Object.values(entry.facts ?? {}),
  ]
    .join(' ')
    .toLocaleLowerCase('uk');
}

export function isInboxPending(
  entry: Entry,
  linkedTaskIds: ReadonlySet<string>,
): boolean {
  return (
    entry.kind === 'thought' &&
    !entry.archived &&
    !entry.completed &&
    !linkedTaskIds.has(entry.id)
  );
}

export function filterInboxEntries(
  entries: readonly Entry[],
  linkedTaskIds: ReadonlySet<string>,
  options: { query?: string; area?: Area | 'all'; archived?: boolean } = {},
): Entry[] {
  const q = normalizeQuery(options.query ?? '');
  const area = options.area ?? 'all';
  const archived = Boolean(options.archived);

  return entries
    .filter((entry) => {
      if (entry.kind !== 'thought') return false;
      if (archived) {
        if (!entry.archived) return false;
      } else if (!isInboxPending(entry, linkedTaskIds)) {
        return false;
      }
      if (area !== 'all' && entry.area !== area) return false;
      if (q && !entrySearchBlob(entry).includes(q)) return false;
      return true;
    })
    .sort((a, b) => b.day.localeCompare(a.day));
}

export function isNoteSectionEntry(
  entry: Entry,
  linkedTaskIds: ReadonlySet<string>,
): boolean {
  if ((NOTE_SECTION_KINDS as readonly string[]).includes(entry.kind)) {
    return true;
  }
  // Keep already-resolved thoughts accessible in Notes so nothing gets orphaned
  if (entry.kind === 'thought' && (Boolean(entry.completed) || linkedTaskIds.has(entry.id))) {
    return true;
  }
  return false;
}

export function filterNoteEntries(
  entries: readonly Entry[],
  linkedTaskIds: ReadonlySet<string>,
  options: {
    tab?: NotesFilterTab;
    area?: Area | 'all';
    query?: string;
    archived?: boolean;
  } = {},
): Entry[] {
  const tab = options.tab ?? 'all';
  const area = options.area ?? 'all';
  const q = normalizeQuery(options.query ?? '');
  const archived = Boolean(options.archived);

  return entries
    .filter((entry) => {
      if (entry.archived !== archived) return false;
      if (tab === 'all') {
        if (!isNoteSectionEntry(entry, linkedTaskIds)) return false;
      } else if (entry.kind !== tab) {
        return false;
      }
      if (area !== 'all' && entry.area !== area) return false;
      if (q && !entrySearchBlob(entry).includes(q)) return false;
      return true;
    })
    .sort((a, b) => b.day.localeCompare(a.day));
}

export function countNotesByKind(
  entries: readonly Entry[],
  linkedTaskIds: ReadonlySet<string>,
): Record<NotesFilterTab | 'archived', number> {
  const counts: Record<NotesFilterTab | 'archived', number> = {
    all: 0,
    note: 0,
    diary: 0,
    win: 0,
    experiment: 0,
    archived: 0,
  };

  for (const entry of entries) {
    if (!isNoteSectionEntry(entry, linkedTaskIds)) continue;
    if (entry.archived) {
      counts.archived += 1;
      continue;
    }
    counts.all += 1;
    if (entry.kind === 'note') counts.note += 1;
    else if (entry.kind === 'diary') counts.diary += 1;
    else if (entry.kind === 'win') counts.win += 1;
    else if (entry.kind === 'experiment') counts.experiment += 1;
  }

  return counts;
}

export function findOnThisDayMemories(
  entries: readonly Entry[],
  today: string,
): Entry[] {
  const monthDay = today.slice(5);
  return entries
    .filter((e) => !e.archived && e.day < today && e.day.slice(5) === monthDay)
    .sort((a, b) => b.day.localeCompare(a.day));
}

export type GlobalSearchCategory =
  | 'all'
  | 'tasks'
  | 'notes'
  | 'plans'
  | 'habits'
  | 'areas';

export type GlobalSearchHit = {
  id: string;
  category: Exclude<GlobalSearchCategory, 'all'>;
  kindLabel: string;
  title: string;
  subtitle: string;
  href: string;
  area: string | null;
  day?: string | null;
  done?: boolean;
  score: number;
};

export type GlobalSearchInput = {
  tasks: readonly {
    id: string;
    title: string;
    notes?: string | null;
    status: string;
    area?: string | null;
    due_date?: string | null;
  }[];
  aims: readonly {
    id: string;
    kind: string;
    title: string;
    description?: string | null;
    area?: string | null;
    done_at?: string | null;
    archived_at?: string | null;
    deleted_at?: string | null;
  }[];
  projects: readonly {
    id: string;
    name: string;
    area?: string | null;
    archived_at?: string | null;
  }[];
  habits: readonly {
    id: string;
    title: string;
    area?: string | null;
    archived_at?: string | null;
  }[];
  entities: readonly {
    id: string;
    area: string;
    kind: string;
    title: string;
    notes?: string | null;
  }[];
  events: readonly {
    id: string;
    area: string;
    kind: string;
    title: string;
    body?: string | null;
    occurred_on: string;
    completed_at?: string | null;
  }[];
  journal: readonly Entry[];
  linkedTaskIds: ReadonlySet<string>;
};

const ENTITY_KIND_LABELS: Record<string, string> = {
  person: 'Людина',
  vehicle: 'Авто',
  household: 'Дім',
  recipe: 'Рецепт',
  skill: 'Навичка',
};

function scoreMatch(title: string, extra: string, q: string): number {
  if (!q) return 1;
  const normTitle = title.toLocaleLowerCase('uk');
  if (normTitle === q) return 100;
  if (normTitle.startsWith(q)) return 80;
  if (normTitle.includes(q)) return 60;
  if (extra.toLocaleLowerCase('uk').includes(q)) return 30;
  return 0;
}

export function buildGlobalSearchResults(
  input: GlobalSearchInput,
  rawQuery: string,
  category: GlobalSearchCategory = 'all',
): GlobalSearchHit[] {
  const q = normalizeQuery(rawQuery);
  const hits: GlobalSearchHit[] = [];

  if (category === 'all' || category === 'tasks') {
    for (const task of input.tasks) {
      const score = scoreMatch(task.title, task.notes ?? '', q);
      if (score <= 0) continue;
      hits.push({
        id: `task:${task.id}`,
        category: 'tasks',
        kindLabel: task.status === 'done' ? 'Задача · Виконано' : 'Задача',
        title: task.title,
        subtitle: [
          task.due_date ? `До ${formatShortUkDate(task.due_date)}` : null,
          task.notes ? task.notes.slice(0, 90) : null,
        ]
          .filter(Boolean)
          .join(' · '),
        href: `/life/tasks/${task.id}`,
        area: task.area ?? null,
        day: task.due_date ?? null,
        done: task.status === 'done',
        score: score + (task.status === 'todo' ? 5 : 0),
      });
    }
  }

  if (category === 'all' || category === 'notes') {
    for (const entry of input.journal) {
      if (entry.archived) continue;
      const score = scoreMatch(entry.title, entrySearchBlob(entry), q);
      if (score <= 0) continue;
      const pending = isInboxPending(entry, input.linkedTaskIds);
      const href = pending
        ? `/life/inbox?entry=${entry.id}`
        : `/life/notes?entry=${entry.id}`;
      hits.push({
        id: `journal:${entry.id}`,
        category: 'notes',
        kindLabel: pending ? 'Вхідні · Думка' : entryNames[entry.kind],
        title: entry.title,
        subtitle: [
          areaNames[entry.area],
          formatShortUkDate(entry.day),
          entry.text ? entry.text.slice(0, 90) : null,
        ]
          .filter(Boolean)
          .join(' · '),
        href,
        area: normalizeV2Area(entry.area),
        day: entry.day,
        done: Boolean(entry.completed),
        score,
      });
    }
  }

  if (category === 'all' || category === 'plans') {
    for (const aim of input.aims) {
      if (aim.deleted_at || aim.archived_at) continue;
      const score = scoreMatch(aim.title, aim.description ?? '', q);
      if (score <= 0) continue;
      hits.push({
        id: `aim:${aim.id}`,
        category: 'plans',
        kindLabel: aim.kind === 'dream' ? 'Мрія' : 'Ціль',
        title: aim.title,
        subtitle: (aim.description ?? '').slice(0, 100),
        href: '/life/plans',
        area: aim.area ?? null,
        done: Boolean(aim.done_at),
        score: score + 4,
      });
    }

    for (const project of input.projects) {
      if (project.archived_at) continue;
      const score = scoreMatch(project.name, '', q);
      if (score <= 0) continue;
      hits.push({
        id: `project:${project.id}`,
        category: 'plans',
        kindLabel: 'Проєкт',
        title: project.name,
        subtitle: project.area ? `Сфера: ${areaNames[normalizeJournalArea(project.area)]}` : 'Проєкт',
        href: `/life/plans#project-${project.id}`,
        area: project.area ?? null,
        score: score + 3,
      });
    }
  }

  if (category === 'all' || category === 'habits') {
    for (const habit of input.habits) {
      if (habit.archived_at) continue;
      const score = scoreMatch(habit.title, '', q);
      if (score <= 0) continue;
      hits.push({
        id: `habit:${habit.id}`,
        category: 'habits',
        kindLabel: 'Звичка',
        title: habit.title,
        subtitle: habit.area
          ? areaNames[normalizeJournalArea(habit.area)]
          : 'Щоденний ритм',
        href: '/life/habits',
        area: habit.area ?? null,
        score: score + 2,
      });
    }
  }

  if (category === 'all' || category === 'areas') {
    for (const entity of input.entities) {
      const score = scoreMatch(entity.title, entity.notes ?? '', q);
      if (score <= 0) continue;
      hits.push({
        id: `entity:${entity.id}`,
        category: 'areas',
        kindLabel: ENTITY_KIND_LABELS[entity.kind] ?? 'Картка сфери',
        title: entity.title,
        subtitle: [
          areaNames[normalizeJournalArea(entity.area)],
          entity.notes ? entity.notes.slice(0, 90) : null,
        ]
          .filter(Boolean)
          .join(' · '),
        href: `/life/areas?area=${entity.area}`,
        area: entity.area,
        score: score + 2,
      });
    }

    for (const ev of input.events) {
      const score = scoreMatch(ev.title, ev.body ?? '', q);
      if (score <= 0) continue;
      hits.push({
        id: `event:${ev.id}`,
        category: 'areas',
        kindLabel: `Подія · ${areaNames[normalizeJournalArea(ev.area)]}`,
        title: ev.title,
        subtitle: [formatShortUkDate(ev.occurred_on), ev.body ? ev.body.slice(0, 80) : null]
          .filter(Boolean)
          .join(' · '),
        href: `/life/areas?area=${ev.area}`,
        area: ev.area,
        day: ev.occurred_on,
        done: Boolean(ev.completed_at),
        score,
      });
    }

    if (q) {
      for (const area of JOURNAL_AREAS) {
        const label = areaNames[area];
        const score = scoreMatch(label, area, q);
        if (score <= 0) continue;
        hits.push({
          id: `area:${area}`,
          category: 'areas',
          kindLabel: 'Сфера життя',
          title: label,
          subtitle: 'Відкрити модуль сфери',
          href: `/life/areas?area=${normalizeV2Area(area)}`,
          area: normalizeV2Area(area),
          score: score + 1,
        });
      }
    }
  }

  return hits.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return (b.day ?? '').localeCompare(a.day ?? '');
  });
}
