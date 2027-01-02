import { AREA_DEFINITIONS, type AreaKey } from './areas';
import { dateInTimeZone } from './dates';
import { isHabitLogCompleted } from './habits-elastic';
import { addDaysIso } from './recurrence';

export type ProfilePortrait = {
  displayName: string;
  tagline: string;
  values: string[];
  strengths: string[];
  growthEdges: string[];
  energySources: string[];
  energyDrains: string[];
};

export type ProfilePrinciple = {
  id: string;
  title: string;
  detail: string;
};

export type ProfileObservation = {
  id: string;
  text: string;
  status: 'pending' | 'confirmed' | 'dismissed';
  createdAt: string;
};

export type ProfileVision = {
  area: AreaKey;
  priority: boolean;
  horizon1y: string;
  horizon3y: string;
};

export type LifeProfileData = {
  portrait: ProfilePortrait;
  principles: ProfilePrinciple[];
  observations: ProfileObservation[];
  visions: ProfileVision[];
  priorityAreas: AreaKey[];
  updatedAt: string | null;
};

function asObj(v: unknown): Record<string, unknown> {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

function asStringArray(v: unknown, max = 20): string[] {
  if (!Array.isArray(v)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of v) {
    if (typeof item !== 'string') continue;
    const clean = item.trim();
    if (!clean) continue;
    const key = clean.toLocaleLowerCase('uk');
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= max) break;
  }
  return out;
}

function normalizeAreaKey(raw: unknown): AreaKey {
  const s = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (s === 'money' || s === 'finance') return 'finance';
  const found = AREA_DEFINITIONS.find((a) => a.key === s);
  return found ? found.key : 'personal';
}

export function normalizeLifeProfile(raw?: {
  portrait?: unknown;
  principles?: unknown;
  observations?: unknown;
  visions?: unknown;
  updated_at?: unknown;
  updatedAt?: unknown;
} | null): LifeProfileData {
  const p = asObj(raw?.portrait);
  const portrait: ProfilePortrait = {
    displayName: typeof p.displayName === 'string' ? p.displayName.trim().slice(0, 80) : '',
    tagline: typeof p.tagline === 'string' ? p.tagline.trim().slice(0, 180) : '',
    values: asStringArray(p.values, 12),
    strengths: asStringArray(p.strengths, 12),
    growthEdges: asStringArray(p.growthEdges, 12),
    energySources: asStringArray(p.energySources, 12),
    energyDrains: asStringArray(p.energyDrains, 12),
  };

  const principles: ProfilePrinciple[] = Array.isArray(raw?.principles)
    ? raw.principles
        .map((item) => {
          const obj = asObj(item);
          const title = typeof obj.title === 'string' ? obj.title.trim() : '';
          if (!title) return null;
          return {
            id: typeof obj.id === 'string' && obj.id ? obj.id : crypto.randomUUID(),
            title: title.slice(0, 140),
            detail: typeof obj.detail === 'string' ? obj.detail.trim().slice(0, 400) : '',
          };
        })
        .filter((x): x is ProfilePrinciple => x !== null)
        .slice(0, 30)
    : [];

  const observations: ProfileObservation[] = Array.isArray(raw?.observations)
    ? raw.observations
        .map((item) => {
          const obj = asObj(item);
          const text = typeof obj.text === 'string' ? obj.text.trim() : '';
          if (!text) return null;
          const st = obj.status;
          const status: ProfileObservation['status'] =
            st === 'confirmed' || st === 'dismissed' ? st : 'pending';
          return {
            id: typeof obj.id === 'string' && obj.id ? obj.id : crypto.randomUUID(),
            text: text.slice(0, 300),
            status,
            createdAt: typeof obj.createdAt === 'string' ? obj.createdAt : '',
          };
        })
        .filter((x): x is ProfileObservation => x !== null)
        .slice(0, 40)
    : [];

  const visionsByArea = new Map<AreaKey, ProfileVision>();
  if (Array.isArray(raw?.visions)) {
    for (const item of raw.visions) {
      const obj = asObj(item);
      const area = normalizeAreaKey(obj.area);
      if (visionsByArea.has(area)) continue;
      visionsByArea.set(area, {
        area,
        priority: Boolean(obj.priority),
        horizon1y: typeof obj.horizon1y === 'string' ? obj.horizon1y.trim().slice(0, 240) : '',
        horizon3y: typeof obj.horizon3y === 'string' ? obj.horizon3y.trim().slice(0, 240) : '',
      });
      if (visionsByArea.size >= 12) break;
    }
  }
  const visions = [...visionsByArea.values()];

  const priorityAreas = Array.from(
    new Set(visions.filter((v) => v.priority).map((v) => v.area)),
  ).slice(0, 3);

  const updatedAtRaw = raw?.updated_at ?? raw?.updatedAt;
  const updatedAt = typeof updatedAtRaw === 'string' && updatedAtRaw ? updatedAtRaw : null;

  return {
    portrait,
    principles,
    observations,
    visions,
    priorityAreas,
    updatedAt,
  };
}

export type PriorityMirrorRow = {
  area: AreaKey;
  label: string;
  surface: string;
  inkMuted: string;
  tasksDone: number;
  habitsDone: number;
  eventsDone: number;
  totalActions: number;
  aligned: boolean;
};

/** Honest 14-day mirror comparing declared priority areas against actual completed actions. */
export function computePriorityMirror(input: {
  priorityAreas: readonly AreaKey[];
  today: string;
  timezone: string;
  tasks: readonly { status: string; area?: string | null; completed_at?: string | null; deleted_at?: string | null }[];
  habits: readonly { id: string; area?: string | null }[];
  habitLogs: readonly { habit_id: string; logged_on: string; tier_level?: number | null; value?: number | null }[];
  areaEvents: readonly { area: string; completed_at?: string | null; occurred_on: string; deleted_at?: string | null }[];
}): PriorityMirrorRow[] {
  const { priorityAreas, today, timezone, tasks, habits, habitLogs, areaEvents } = input;
  const fromDay = addDaysIso(today, -13);
  const habitAreaMap = new Map(habits.map((h) => [h.id, normalizeAreaKey(h.area)]));

  return priorityAreas.map((area) => {
    const def = AREA_DEFINITIONS.find((a) => a.key === area) ?? AREA_DEFINITIONS[0];
    let tasksDone = 0;
    for (const t of tasks) {
      if (t.deleted_at || t.status !== 'done' || !t.completed_at) continue;
      if (normalizeAreaKey(t.area) !== area) continue;
      const parsed = new Date(t.completed_at);
      if (Number.isNaN(parsed.getTime())) continue;
      const d = dateInTimeZone(timezone, parsed);
      if (d >= fromDay && d <= today) tasksDone += 1;
    }

    let habitsDone = 0;
    for (const log of habitLogs) {
      if (!isHabitLogCompleted(log)) continue;
      if (log.logged_on < fromDay || log.logged_on > today) continue;
      if (habitAreaMap.get(log.habit_id) === area) habitsDone += 1;
    }

    let eventsDone = 0;
    for (const ev of areaEvents) {
      if (ev.deleted_at || !ev.completed_at) continue;
      if (normalizeAreaKey(ev.area) !== area) continue;
      if (ev.occurred_on >= fromDay && ev.occurred_on <= today) eventsDone += 1;
    }

    const totalActions = tasksDone + habitsDone + eventsDone;
    return {
      area,
      label: def.label,
      surface: def.surface,
      inkMuted: def.inkMuted,
      tasksDone,
      habitsDone,
      eventsDone,
      totalActions,
      aligned: totalActions > 0,
    };
  });
}
