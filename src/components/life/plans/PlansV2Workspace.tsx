'use client';

import { useEffect, useId, useMemo, useState, useTransition, type CSSProperties, type KeyboardEvent } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  Car,
  Check,
  CheckCircle2,
  Circle,
  Clock,
  Flame,
  FolderKanban,
  GitBranch,
  HeartPulse,
  Home,
  LayoutGrid,
  Link2,
  Plus,
  Sparkles,
  Store,
  Target,
  Trash2,
  Users,
  Utensils,
  Wallet,
  Zap,
} from 'lucide-react';
import {
  DREAM_GRADIENT_PRESETS,
  buildYearTree,
  computeAimProgressMap,
  getAreaBentoTheme,
  getDreamGradientPreset,
  inferAreaFromTitle,
  type AimHabitBadge,
  type AimProjectLink,
  type AreaBentoTheme,
  type LifeAimRow,
} from '@/lib/life/domain/aims';
import {
  TIER_HINTS,
  TIER_LABELS,
  type ComplexityTier,
} from '@/lib/life/domain/hierarchy';
import { formatMinor, parseOptionalMoneyInput } from '@/lib/life/domain/money';
import type { DayPlan } from '@/lib/life/services/plan';
import type { LifeProjectRow, LifeTaskRow } from '@/lib/life/domain/tasks';
import {
  deleteAimV2Action,
  quickCreateProjectAction,
  quickCreateTaskV2Action,
  saveAimV2Action,
  toggleTaskStatusV2Action,
  updateProjectMetaAction,
  writePlan,
} from '@/app/life/(app)/plans/actions';
import { ProjectIncubator } from '@/components/life/ProjectIncubator';
import { ProjectHistory } from '@/components/life/ProjectHistory';
import { ProjectPassportForm, ProjectReadiness } from '@/components/life/ProjectPassportForm';
import { TaskDetailDrawer } from '@/components/life/tasks/TaskDetailDrawer';
import { BentoCard } from '@/components/life/ui/BentoCard';
import { Chip } from '@/components/life/ui/Chip';
import { DrawerSheet } from '@/components/life/ui/DrawerSheet';
import { EmptyState } from '@/components/life/ui/EmptyState';
import { emitLifeToast } from '@/components/life/ui/LifeToast';
import { SegmentedControl } from '@/components/life/ui/SegmentedControl';
import rhythm from '@/components/life/rhythm.module.css';
import ui from '@/components/life/ui/ui.module.css';

type ViewMode = 'overview' | 'tree' | 'dreams' | 'tools';
type HorizonFilter = 'all' | '1' | '3' | '5' | '10';

const AREA_OPTIONS: { key: string; label: string }[] = [
  { key: 'finance', label: 'Фінанси' },
  { key: 'shop', label: 'Магазин' },
  { key: 'health', label: 'Здоров’я' },
  { key: 'car', label: 'Авто' },
  { key: 'personal', label: 'Особисте' },
  { key: 'people', label: 'Люди' },
  { key: 'home', label: 'Дім' },
  { key: 'kitchen', label: 'Кухня' },
  { key: 'growth', label: 'Розвиток' },
];

const PROJECT_COLORS = ['#1646cb', '#b86214', '#0e7459', '#2b667d', '#5c43b8', '#9b2763'];

function AreaIcon({ area, className = 'h-4 w-4' }: { area: string; className?: string }) {
  switch (area) {
    case 'finance':
      return <Wallet className={className} aria-hidden="true" />;
    case 'shop':
      return <Store className={className} aria-hidden="true" />;
    case 'health':
      return <HeartPulse className={className} aria-hidden="true" />;
    case 'car':
      return <Car className={className} aria-hidden="true" />;
    case 'home':
      return <Home className={className} aria-hidden="true" />;
    case 'people':
      return <Users className={className} aria-hidden="true" />;
    case 'kitchen':
      return <Utensils className={className} aria-hidden="true" />;
    case 'growth':
      return <Target className={className} aria-hidden="true" />;
    default:
      return <Sparkles className={className} aria-hidden="true" />;
  }
}

function formatShortUkDate(iso: string | null): string | null {
  if (!iso) return null;
  const parts = iso.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return iso;
  const months = ['січ', 'лют', 'бер', 'квіт', 'трав', 'черв', 'лип', 'серп', 'вер', 'жовт', 'лист', 'груд'];
  const monthLabel = months[(parts[1] - 1) % 12];
  return `до ${parts[2]} ${monthLabel}. ${parts[0]}`;
}

/* Tally-inspired 12-dot progress rail (03-tally.png Savings goal) */
function DotProgress({ percent, activeColor, trackColor }: { percent: number; activeColor: string; trackColor: string }) {
  const filled = Math.round((Math.min(100, Math.max(0, percent)) / 100) * 12);
  return (
    <div className="flex items-center gap-1 sm:gap-1.5" aria-hidden="true">
      {Array.from({ length: 12 }, (_, idx) => (
        <span
          key={idx}
          className="h-[5px] w-[5px] rounded-full transition-colors duration-300 sm:h-[6px] sm:w-[6px]"
          style={{ backgroundColor: idx < filled ? activeColor : trackColor }}
        />
      ))}
    </div>
  );
}

function tileVars(theme: AreaBentoTheme): CSSProperties {
  return {
    '--tile-bg': theme.surface,
    '--tile-border': theme.border,
    '--tile-ink': theme.ink,
    '--tile-ink-muted': theme.inkMuted,
    '--tile-accent': theme.accent,
  } as CSSProperties;
}

type Props = {
  day: DayPlan;
  aims: LifeAimRow[];
  links: AimProjectLink[];
  projects: LifeProjectRow[];
  tasks: LifeTaskRow[];
  aimsSource: 'v2' | 'legacy_fallback';
  initialView?: ViewMode;
  habitBadgesByAim?: Record<string, AimHabitBadge[]>;
};

type SprintFilter = 'all' | '4' | '12' | '52';

type AimDraft = {
  id?: string;
  isNew: boolean;
  kind: 'dream' | 'goal';
  parent_id: string | null;
  title: string;
  description: string;
  motivation: string;
  area: string;
  horizon_years: 1 | 3 | 5 | 10 | null;
  complexity_tier: ComplexityTier;
  sprint_weeks: 4 | 12 | 52 | null;
  obstacle: string;
  if_then_plan: string;
  estimated_cost_uah: string;
  cover_preset: string;
  target_date: string;
  target_value: string;
  current_value: string;
  unit: string;
  projectIds: string[];
  done: boolean;
};

function createEmptyDraft(kind: 'dream' | 'goal', parentId: string | null = null): AimDraft {
  const defaultArea = kind === 'dream' ? 'finance' : 'shop';
  return {
    isNew: true,
    kind,
    parent_id: parentId,
    title: '',
    description: '',
    motivation: '',
    area: defaultArea,
    horizon_years: kind === 'dream' ? 3 : 1,
    complexity_tier: 2,
    sprint_weeks: kind === 'goal' ? 12 : null,
    obstacle: '',
    if_then_plan: '',
    estimated_cost_uah: '',
    cover_preset: getDreamGradientPreset(null, defaultArea).id,
    target_date: '',
    target_value: '',
    current_value: '0',
    unit: '',
    projectIds: [],
    done: false,
  };
}

function draftFromAim(aim: LifeAimRow, linkedProjectIds: string[]): AimDraft {
  const horizon =
    aim.horizon_years === 1 ||
    aim.horizon_years === 3 ||
    aim.horizon_years === 5 ||
    aim.horizon_years === 10
      ? aim.horizon_years
      : null;
  const tier: ComplexityTier =
    aim.complexity_tier === 1 || aim.complexity_tier === 2 || aim.complexity_tier === 3
      ? aim.complexity_tier
      : 2;
  const sprint: 4 | 12 | 52 | null =
    aim.sprint_weeks === 4 || aim.sprint_weeks === 12 || aim.sprint_weeks === 52
      ? aim.sprint_weeks
      : aim.kind === 'goal'
        ? tier === 1
          ? 4
          : tier === 3
            ? 52
            : 12
        : null;
  return {
    id: aim.id,
    isNew: false,
    kind: aim.kind,
    parent_id: aim.parent_id,
    title: aim.title,
    description: aim.description,
    motivation: aim.motivation,
    area: aim.area,
    horizon_years: horizon,
    complexity_tier: tier,
    sprint_weeks: sprint,
    obstacle: aim.obstacle ?? '',
    if_then_plan: aim.if_then_plan ?? '',
    estimated_cost_uah:
      aim.estimated_cost_minor && aim.estimated_cost_minor > 0
        ? String(aim.estimated_cost_minor / 100)
        : '',
    cover_preset: aim.cover_preset,
    target_date: aim.target_date ?? '',
    target_value: aim.target_value !== null ? String(aim.target_value) : '',
    current_value: String(aim.current_value ?? 0),
    unit: aim.unit ?? '',
    projectIds: linkedProjectIds,
    done: Boolean(aim.done_at),
  };
}

export function PlansV2Workspace({
  day,
  aims,
  links,
  projects,
  tasks,
  initialView = 'overview',
  habitBadgesByAim = {},
}: Props) {
  const [view, setView] = useState<ViewMode>(initialView);
  const [horizonFilter, setHorizonFilter] = useState<HorizonFilter>('all');
  const [sprintFilter, setSprintFilter] = useState<SprintFilter>('all');
  const [drawerAim, setDrawerAim] = useState<AimDraft | null>(null);
  const [directGoalTaskTitle, setDirectGoalTaskTitle] = useState('');
  const [showMiniPassport, setShowMiniPassport] = useState(false);
  const [confirmDeleteAim, setConfirmDeleteAim] = useState(false);
  const [drawerProjectId, setDrawerProjectId] = useState<string | null>(null);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [createMenuOpen, setCreateMenuOpen] = useState(false);
  const [attachingDreamId, setAttachingDreamId] = useState<string | null>(null);

  const drawerProject = useMemo(
    () => (drawerProjectId ? projects.find((p) => p.id === drawerProjectId) ?? null : null),
    [drawerProjectId, projects],
  );
  const selectedTask = useMemo(
    () => (selectedTaskId ? tasks.find((t) => t.id === selectedTaskId) ?? null : null),
    [selectedTaskId, tasks],
  );

  useEffect(() => {
    function syncFromHash() {
      if (window.location.hash === '#new-aim') {
        setDrawerAim(createEmptyDraft('dream'));
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
    }
    syncFromHash();
    window.addEventListener('hashchange', syncFromHash);
    return () => window.removeEventListener('hashchange', syncFromHash);
  }, []);

  // Quiet inline 1-field composers
  const [quickGoalTitle, setQuickGoalTitle] = useState('');
  const [quickProjectName, setQuickProjectName] = useState('');
  const [activeTaskComposerProjectId, setActiveTaskComposerProjectId] = useState<string | null>(null);
  const [quickTaskTitle, setQuickTaskTitle] = useState('');
  const [quickTaskMinutes, setQuickTaskMinutes] = useState<number | null>(10);
  const [quickTaskInterruptible, setQuickTaskInterruptible] = useState(true);

  // Interactive Year Tree inline node composer
  const [treeDraft, setTreeDraft] = useState<{
    kind: 'dream' | 'goal' | 'project' | 'task';
    parentId: string | null;
    title: string;
  } | null>(null);

  const [feedback, setFeedback] = useState<{ tone: 'error' | 'positive'; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  const activeAims = useMemo(() => aims.filter((a) => !a.deleted_at && !a.archived_at), [aims]);
  const dreams = useMemo(() => activeAims.filter((a) => a.kind === 'dream'), [activeAims]);
  const goals = useMemo(() => activeAims.filter((a) => a.kind === 'goal'), [activeAims]);
  const activeProjects = useMemo(
    () => projects.filter((p) => !p.deleted_at && !p.archived_at),
    [projects],
  );
  const rootTasks = useMemo(
    () => tasks.filter((t) => !t.deleted_at && !t.parent_task_id && t.status !== 'cancelled'),
    [tasks],
  );

  const progressMap = useMemo(
    () => computeAimProgressMap(activeAims, links, rootTasks),
    [activeAims, links, rootTasks],
  );

  const yearTree = useMemo(
    () => buildYearTree(activeAims, links, activeProjects),
    [activeAims, links, activeProjects],
  );

  const projectTasksMap = useMemo(() => {
    const map = new Map<string, LifeTaskRow[]>();
    for (const task of rootTasks) {
      if (!task.project_id) continue;
      const list = map.get(task.project_id) ?? [];
      list.push(task);
      map.set(task.project_id, list);
    }
    return map;
  }, [rootTasks]);

  const linksByAim = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const l of links) {
      const list = map.get(l.aim_id) ?? [];
      list.push(l.project_id);
      map.set(l.aim_id, list);
    }
    return map;
  }, [links]);

  const doneRootTasks = useMemo(
    () => rootTasks.filter((t) => t.status === 'done').length,
    [rootTasks],
  );

  const filteredDreams = useMemo(() => {
    if (horizonFilter === 'all') return dreams;
    const target = Number(horizonFilter);
    return dreams.filter((d) => (d.horizon_years ?? 3) === target);
  }, [dreams, horizonFilter]);

  const aimCostErrorId = useId();
  const [aimCostError, setAimCostError] = useState<string | null>(null);

  function openAimDrawer(aim: LifeAimRow) {
    setFeedback(null);
    setAimCostError(null);
    setDrawerAim(draftFromAim(aim, linksByAim.get(aim.id) ?? []));
  }

  function handleSaveDrawerAim() {
    if (!drawerAim) return;
    setFeedback(null);
    const parsedCost = parseOptionalMoneyInput(drawerAim.estimated_cost_uah);
    if (!parsedCost.ok) {
      setAimCostError(parsedCost.error);
      setFeedback({ tone: 'error', text: parsedCost.error });
      return;
    }
    setAimCostError(null);
    const parsedTarget = drawerAim.target_value.trim() ? Number(drawerAim.target_value) : null;
    const parsedCurrent = drawerAim.current_value.trim() ? Number(drawerAim.current_value) : 0;

    startTransition(async () => {
      const estimatedCostMinor = parsedCost.minor;
      const res = await saveAimV2Action({
        id: drawerAim.id,
        isNew: drawerAim.isNew,
        kind: drawerAim.kind,
        parent_id: drawerAim.parent_id,
        title: drawerAim.title,
        description: drawerAim.description,
        motivation: drawerAim.motivation,
        area: drawerAim.area,
        horizon_years: drawerAim.horizon_years,
        complexity_tier: drawerAim.complexity_tier,
        sprint_weeks: drawerAim.kind === 'goal' ? drawerAim.sprint_weeks : null,
        obstacle: drawerAim.obstacle,
        if_then_plan: drawerAim.if_then_plan,
        estimated_cost_minor: estimatedCostMinor,
        cover_preset: drawerAim.cover_preset,
        target_date: drawerAim.target_date || null,
        target_value: parsedTarget !== null && Number.isFinite(parsedTarget) ? parsedTarget : null,
        current_value: Number.isFinite(parsedCurrent) ? parsedCurrent : 0,
        unit: drawerAim.unit,
        projectIds: drawerAim.projectIds,
        done: drawerAim.done,
        legacyRevision: day.revision,
        legacyBody: day.body,
      });
      if (!res.ok) {
        setFeedback({ tone: 'error', text: res.error ?? 'Не вдалося зберегти.' });
        return;
      }
      setDrawerAim(null);
      setFeedback({ tone: 'positive', text: 'Збережено.' });
    });
  }

  function handleDeleteDrawerAim() {
    if (!drawerAim?.id) return;
    startTransition(async () => {
      const res = await deleteAimV2Action(drawerAim.id!, day.revision, day.body);
      if (!res.ok) {
        setFeedback({ tone: 'error', text: res.error ?? 'Не вдалося видалити.' });
        return;
      }
      setDrawerAim(null);
      setConfirmDeleteAim(false);
      emitLifeToast({ message: 'Видалено', tone: 'ok' });
    });
  }

  function handleAttachGoalToDream(goal: LifeAimRow, dreamId: string) {
    if (isPending) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await saveAimV2Action({
        id: goal.id,
        isNew: false,
        kind: 'goal',
        parent_id: dreamId,
        title: goal.title,
        description: goal.description,
        area: goal.area,
        target_date: goal.target_date,
        target_value: goal.target_value,
        current_value: goal.current_value,
        unit: goal.unit,
        projectIds: linksByAim.get(goal.id) ?? [],
        done: Boolean(goal.done_at),
        legacyRevision: day.revision,
        legacyBody: day.body,
      });
      if (!res.ok) {
        setFeedback({ tone: 'error', text: res.error ?? 'Не вдалося прив’язати ціль.' });
        return;
      }
      setAttachingDreamId(null);
    });
  }

  function handleQuickGoalEnter(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    const title = quickGoalTitle.trim();
    if (!title || isPending) return;
    setFeedback(null);
    const area = inferAreaFromTitle(title, goals.length);
    startTransition(async () => {
      const res = await saveAimV2Action({
        isNew: true,
        kind: 'goal',
        title,
        area,
        horizon_years: 1,
        legacyRevision: day.revision,
        legacyBody: day.body,
      });
      if (!res.ok) {
        setFeedback({ tone: 'error', text: res.error ?? 'Не вдалося створити ціль.' });
        return;
      }
      setQuickGoalTitle('');
    });
  }

  function handleQuickProjectEnter(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    const name = quickProjectName.trim();
    if (!name || isPending) return;
    setFeedback(null);
    startTransition(async () => {
      const color = PROJECT_COLORS[activeProjects.length % PROJECT_COLORS.length];
      const res = await quickCreateProjectAction({ name, color });
      if (!res.ok) {
        setFeedback({ tone: 'error', text: res.error ?? 'Не вдалося створити проєкт.' });
        return;
      }
      setQuickProjectName('');
    });
  }

  function handleQuickTaskSubmit(projectId: string) {
    const title = quickTaskTitle.trim();
    if (!title || isPending) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await quickCreateTaskV2Action({
        title,
        projectId,
        estimatedMinutes: quickTaskMinutes,
        interruptible: quickTaskInterruptible,
      });
      if (!res.ok) {
        setFeedback({ tone: 'error', text: res.error ?? 'Не вдалося додати задачу.' });
        return;
      }
      setQuickTaskTitle('');
    });
  }

  function handleAddDirectGoalTask(aimId: string) {
    const title = directGoalTaskTitle.trim();
    if (!title || isPending) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await quickCreateTaskV2Action({
        title,
        aimId,
        complexityTier: 1,
        estimatedMinutes: 15,
        interruptible: true,
      });
      if (!res.ok) {
        setFeedback({ tone: 'error', text: res.error ?? 'Не вдалося додати задачу до цілі.' });
        return;
      }
      setDirectGoalTaskTitle('');
      emitLifeToast({ message: `Додано задачу «${title}» у ціль`, tone: 'ok' });
    });
  }

  function handleUpdateProjectMeta(
    projectId: string,
    patch: { complexity_tier?: ComplexityTier; area?: string | null },
  ) {
    startTransition(async () => {
      const res = await updateProjectMetaAction(projectId, patch);
      if (!res.ok) {
        emitLifeToast({ message: res.error ?? 'Не вдалося оновити проєкт', tone: 'error' });
        return;
      }
      emitLifeToast({ message: 'Параметри проєкту оновлено', tone: 'ok' });
    });
  }

  function handleTreeDraftKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (!treeDraft) return;
    if (event.key === 'Escape') {
      setTreeDraft(null);
      return;
    }
    if (event.key === 'Tab') {
      event.preventDefault();
      if (treeDraft.kind === 'dream' && dreams[0]) {
        setTreeDraft({ kind: 'goal', parentId: dreams[0].id, title: treeDraft.title });
      } else if (treeDraft.kind === 'goal' && goals[0]) {
        setTreeDraft({ kind: 'project', parentId: goals[0].id, title: treeDraft.title });
      } else if (treeDraft.kind === 'project' && activeProjects[0]) {
        setTreeDraft({ kind: 'task', parentId: activeProjects[0].id, title: treeDraft.title });
      }
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      const value = treeDraft.title.trim();
      if (!value || isPending) return;
      setFeedback(null);

      startTransition(async () => {
        if (treeDraft.kind === 'dream' || treeDraft.kind === 'goal') {
          const area = inferAreaFromTitle(value, activeAims.length);
          const res = await saveAimV2Action({
            isNew: true,
            kind: treeDraft.kind,
            parent_id: treeDraft.parentId,
            title: value,
            area,
            horizon_years: treeDraft.kind === 'dream' ? 3 : 1,
            cover_preset: getDreamGradientPreset(null, area).id,
            legacyRevision: day.revision,
            legacyBody: day.body,
          });
          if (!res.ok) {
            setFeedback({ tone: 'error', text: res.error ?? 'Не вдалося додати.' });
            return;
          }
          setTreeDraft({ ...treeDraft, title: '' });
          return;
        }

        if (treeDraft.kind === 'project') {
          const existingLinks = treeDraft.parentId ? (linksByAim.get(treeDraft.parentId) ?? []) : [];
          const res = await quickCreateProjectAction({
            name: value,
            color: PROJECT_COLORS[activeProjects.length % PROJECT_COLORS.length],
            linkToAimId: treeDraft.parentId,
            existingAimProjectIds: existingLinks,
            legacyRevision: day.revision,
            legacyBody: day.body,
          });
          if (!res.ok) {
            setFeedback({ tone: 'error', text: res.error ?? 'Не вдалося створити проєкт.' });
            return;
          }
          setTreeDraft({ ...treeDraft, title: '' });
          return;
        }

        if (treeDraft.kind === 'task') {
          const res = await quickCreateTaskV2Action({
            title: value,
            projectId: treeDraft.parentId,
            estimatedMinutes: 15,
            interruptible: true,
          });
          if (!res.ok) {
            setFeedback({ tone: 'error', text: res.error ?? 'Не вдалося створити задачу.' });
            return;
          }
          setTreeDraft({ ...treeDraft, title: '' });
        }
      });
    }
  }

  function handleToggleTask(task: LifeTaskRow) {
    const nextStatus = task.status === 'done' ? 'todo' : 'done';
    startTransition(async () => {
      const res = await toggleTaskStatusV2Action(task.id, nextStatus);
      if (!res.ok) setFeedback({ tone: 'error', text: res.error ?? 'Не вдалося оновити задачу.' });
    });
  }

  function handleSavePlanBody(nextBody: DayPlan['body'], onDone?: () => void) {
    setFeedback(null);
    startTransition(async () => {
      const err = await writePlan(day.revision, nextBody);
      if (err) {
        setFeedback({ tone: 'error', text: err });
        return;
      }
      onDone?.();
    });
  }

  /* 1. Monolithic Deep Pigment Dream Card (Zero white belly, zero ALL-CAPS pills, zero 0% donuts) */
  function renderDreamSlab(dream: LifeAimRow, options?: { featured?: boolean; allowAttach?: boolean }) {
    const preset = getDreamGradientPreset(dream.cover_preset, dream.area);
    const theme = getAreaBentoTheme(dream.area);
    const pct = progressMap[dream.id] ?? 0;
    const childGoals = goals.filter((g) => g.parent_id === dream.id);
    const isAttaching = attachingDreamId === dream.id;
    const freeGoals = yearTree.standaloneGoals;

    return (
      <article
        key={dream.id}
        data-clickable="true"
        className={`${ui.dreamCard} group ${
          options?.featured ? 'min-h-[188px] sm:min-h-[256px]' : 'min-h-[188px] sm:min-h-[208px]'
        }`}
        style={{ background: preset.gradient || theme.gradient }}
      >
        {/* Top line: quiet sentence-case identity + subtle hover affordance */}
        <div className="relative z-10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-[13px] font-medium text-white/72">
            <AreaIcon area={dream.area} className="h-4 w-4 text-white/80" />
            <span>{theme.label}</span>
            <span className="opacity-45">·</span>
            <span className="tabular-nums">
              {dream.horizon_years ? `${dream.horizon_years} роки` : 'Горизонт'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => openAimDrawer(dream)}
            aria-label={`Редагувати мрію ${dream.title}`}
            className="grid h-8 w-8 place-items-center rounded-lg text-white/65 transition-colors hover:bg-white/14 hover:text-white"
          >
            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Center: bold editorial title + real motivation */}
        <button
          type="button"
          onClick={() => openAimDrawer(dream)}
          className="relative z-10 my-2.5 block text-left sm:my-4"
        >
          <h3
            className={`font-semibold tracking-[-0.03em] text-white/95 leading-[1.16] ${
              options?.featured ? 'text-[1.25rem] sm:text-[1.75rem]' : 'text-[1.125rem] sm:text-[1.375rem]'
            }`}
          >
            {dream.title}
          </h3>
          {(dream.motivation || dream.description) && (
            <p className="mt-2 hidden line-clamp-2 max-w-[44ch] text-[13.5px] leading-relaxed text-white/70 sm:block">
              {dream.motivation || dream.description}
            </p>
          )}
        </button>

        {/* Linked Goals inside the slab (sunken translucent rail, no nested white card) */}
        <div className="relative z-10 space-y-2.5">
          {childGoals.length > 0 && (
            <div className="space-y-1.5">
              {childGoals.map((cg) => {
                const gPct = progressMap[cg.id] ?? 0;
                return (
                  <button
                    key={cg.id}
                    type="button"
                    onClick={() => openAimDrawer(cg)}
                    className="flex w-full items-center justify-between gap-3 rounded-[10px] bg-white/[0.10] px-3 py-2 text-left text-[13px] font-medium text-white/92 transition-colors hover:bg-white/[0.16]"
                  >
                    <span className="truncate">{cg.title}</span>
                    <span className="shrink-0 text-xs tabular-nums text-white/70">
                      {gPct > 0 ? `${gPct}%` : formatShortUkDate(cg.target_date) ?? 'У плані'}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Footer: thin precision progress line (only highlighted when > 0) + quiet attach action */}
          <div className="flex items-center justify-between gap-3 pt-1">
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              {pct > 0 ? (
                <>
                  <div className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/20">
                    <div
                      className="h-full rounded-full bg-white/90"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="text-xs font-semibold tabular-nums text-white/88">{pct}%</span>
                </>
              ) : (
                <span className="text-xs text-white/58">
                  {childGoals.length > 0
                    ? `${childGoals.length} цілі в роботі`
                    : 'Ще без прив’язаних цілей'}
                </span>
              )}
            </div>

            {options?.allowAttach !== false && (
              <button
                type="button"
                onClick={() => {
                  if (freeGoals.length > 0) {
                    setAttachingDreamId(isAttaching ? null : dream.id);
                  } else {
                    setDrawerAim(createEmptyDraft('goal', dream.id));
                  }
                }}
                className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-[10px] bg-white/[0.12] px-2.5 text-xs font-medium text-white/90 transition-colors hover:bg-white/[0.20]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                {freeGoals.length > 0 ? 'Прив’язати ціль' : 'Ціль'}
              </button>
            )}
          </div>

          {/* Progressive-disclosure attach menu (only shown on click, never cluttered at rest) */}
          {isAttaching && freeGoals.length > 0 && (
            <div className="rounded-[12px] bg-black/28 p-2 backdrop-blur-xs">
              <div className="mb-1.5 flex items-center justify-between px-1.5 text-[11px] font-medium text-white/65">
                <span>Обери ціль для цієї мрії</span>
                <button
                  type="button"
                  onClick={() => {
                    setAttachingDreamId(null);
                    setDrawerAim(createEmptyDraft('goal', dream.id));
                  }}
                  className="text-white/90 underline-offset-2 hover:underline"
                >
                  + Створити нову
                </button>
              </div>
              <div className="space-y-1">
                {freeGoals.map((sg) => (
                  <button
                    key={sg.aim.id}
                    type="button"
                    disabled={isPending}
                    onClick={() => handleAttachGoalToDream(sg.aim, dream.id)}
                    className="flex w-full items-center gap-2 rounded-[8px] px-2.5 py-1.5 text-left text-xs font-medium text-white/92 transition-colors hover:bg-white/14"
                  >
                    <Link2 className="h-3.5 w-3.5 shrink-0 opacity-75" aria-hidden="true" />
                    <span className="truncate">{sg.aim.title}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </article>
    );
  }

  /* 2. Borderless Vibrant Color Plaque (Goals — 01-fitness & 02-calories style + Tally dot rail) */
  function renderGoalCeramicTile(goal: LifeAimRow) {
    const theme = getAreaBentoTheme(goal.area);
    const pct = progressMap[goal.id] ?? 0;
    const parentDream = dreams.find((d) => d.id === goal.parent_id);
    const linkedProjectIds = linksByAim.get(goal.id) ?? [];
    const directTasksCount = rootTasks.filter((t) => t.aim_id === goal.id).length;
    const goalBadges = habitBadgesByAim[goal.id] ?? [];
    const formattedDate = formatShortUkDate(goal.target_date);
    const hasNumericTarget = goal.target_value !== null && goal.target_value > 0;
    const sprintTag =
      goal.sprint_weeks === 4
        ? '4 тиж.'
        : goal.sprint_weeks === 52
          ? 'Рік'
          : goal.sprint_weeks === 12
            ? '12 тиж.'
            : null;

    return (
      <article
        key={goal.id}
        onClick={() => openAimDrawer(goal)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openAimDrawer(goal);
          }
        }}
        className={`${ui.entityTile} group flex cursor-pointer flex-col justify-between gap-3 text-left sm:gap-5`}
        style={tileVars(theme)}
      >
        <div className="space-y-2.5 sm:space-y-3">
          {/* Top row: crisp soft white category tag (01-fitness style, sentence case) + hover arrow */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span
                className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium sm:px-3 sm:py-1 sm:text-[12px]"
                style={{ backgroundColor: theme.badgeBg, color: theme.badgeText }}
              >
                <AreaIcon area={goal.area} className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                {theme.label}
              </span>
              {sprintTag && (
                <span
                  className="rounded-full px-2 py-0.5 text-[10.5px] font-semibold"
                  style={{ backgroundColor: 'rgba(20,21,24,0.08)', color: theme.ink }}
                >
                  {sprintTag}
                </span>
              )}
              {parentDream && (
                <span className="hidden truncate text-xs font-medium sm:inline" style={{ color: theme.inkMuted }}>
                  {parentDream.title}
                </span>
              )}
            </div>
            <span className="hidden h-8 w-8 shrink-0 place-items-center rounded-full bg-white/45 text-[#141518] opacity-75 transition-opacity group-hover:opacity-100 sm:grid">
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>

          {/* Confident crisp #141518 title + readable description */}
          <div>
            <h3 className="text-[0.9375rem] font-semibold tracking-[-0.025em] leading-[1.24] text-[#141518] sm:text-[1.25rem] sm:tracking-[-0.028em] sm:leading-[1.22]">
              {goal.title}
            </h3>
            {goal.description && (
              <p
                className="mt-1.5 hidden line-clamp-2 text-[13.5px] leading-relaxed sm:block"
                style={{ color: theme.inkMuted }}
              >
                {goal.description}
              </p>
            )}
          </div>
        </div>

        {/* Footer: Tally-style dot rail + real deadline / numeric figure */}
        <div className="space-y-2 pt-1 sm:space-y-2.5">
          <div className="flex flex-col gap-0.5 text-[12px] tabular-nums sm:flex-row sm:items-baseline sm:justify-between sm:gap-3 sm:text-[13px]">
            <span className="font-semibold text-[#141518]">
              {hasNumericTarget
                ? `${goal.current_value.toLocaleString('uk-UA')} / ${goal.target_value!.toLocaleString('uk-UA')} ${goal.unit}`.trim()
                : pct > 0
                  ? `${pct}% виконано`
                  : linkedProjectIds.length > 0
                    ? `${linkedProjectIds.length} пр. у роботі`
                    : directTasksCount > 0
                      ? `${directTasksCount} прямих задач`
                      : 'Заплановано'}
            </span>
            {formattedDate && (
              <span className="text-xs font-medium" style={{ color: theme.inkMuted }}>
                {formattedDate}
              </span>
            )}
          </div>

          <DotProgress percent={pct} activeColor="#141518" trackColor={theme.barTrack} />

          {goalBadges.length > 0 && (
            <div className="flex flex-wrap gap-1 pt-0.5">
              {goalBadges.slice(0, 2).map((badge) => (
                <span
                  key={badge.habitId}
                  className="inline-flex items-center gap-1 rounded-full bg-white/65 px-2 py-0.5 text-[10.5px] font-semibold text-[#141518] tabular-nums"
                >
                  <Flame className="h-3 w-3 text-[#0A7A53]" aria-hidden="true" />
                  <span className="max-w-[96px] truncate">{badge.title}</span>
                  <span className="opacity-70">
                    {badge.weekDone}/{badge.weeklyTarget}
                  </span>
                </span>
              ))}
            </div>
          )}
        </div>
      </article>
    );
  }

  /* 3. Studio Ceramic Project Card (Crisp #FFFEFA surface + colored 36x36 monogram + live tasks + quiet inline input) */
  function renderProjectStudioCard(project: LifeProjectRow, index: number) {
    const areaKey = project.area ?? inferAreaFromTitle(project.name, index + 1);
    const theme = getAreaBentoTheme(areaKey);
    const projectTier: ComplexityTier =
      project.complexity_tier === 1 || project.complexity_tier === 2 || project.complexity_tier === 3
        ? project.complexity_tier
        : 2;
    const pTasks = projectTasksMap.get(project.id) ?? [];
    const doneCount = pTasks.filter((t) => t.status === 'done').length;
    const cost = day.projectCosts?.[project.id];
    const history = day.histories[project.id];
    const isFocusedComposer = activeTaskComposerProjectId === project.id;

    return (
      <article key={project.id} className={`${ui.studioTile} flex flex-col justify-between gap-4`}>
        <div className="space-y-3.5">
          {/* Header: Colored Round/Squircle Sphere Badge (plans-92 Variant A/C) + Title + Quiet meta */}
          <div className="flex items-start justify-between gap-3">
            <button
              type="button"
              onClick={() => setDrawerProjectId(project.id)}
              className="group flex min-w-0 flex-1 items-center gap-3.5 text-left"
            >
              <span
                className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px]"
                style={{ backgroundColor: theme.surface, color: '#141518' }}
              >
                <AreaIcon area={areaKey} className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <h3 className="truncate text-[1.0625rem] font-semibold tracking-[-0.02em] text-[#141518] group-hover:opacity-75">
                  {project.name}
                </h3>
                <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-[var(--life-text-muted)] tabular-nums">
                  <span>{theme.label}</span>
                  {projectTier !== 2 && (
                    <>
                      <span className="opacity-40">·</span>
                      <span>{TIER_LABELS.project[projectTier]}</span>
                    </>
                  )}
                  <span className="opacity-40">·</span>
                  <span>
                    {doneCount} із {pTasks.length} задач
                  </span>
                  {cost && cost.spent > 0 && (
                    <>
                      <span className="opacity-40">·</span>
                      <span className="whitespace-nowrap font-semibold text-[#141518]">
                        {formatMinor(cost.spent)}
                      </span>
                    </>
                  )}
                  {history && history.state !== 'active' && (
                    <>
                      <span className="opacity-40">·</span>
                      <span className="font-medium text-[var(--life-warning)]">На паузі</span>
                    </>
                  )}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setDrawerProjectId(project.id)}
              aria-label={`Паспорт проєкту ${project.name}`}
              className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-[var(--life-text-subtle)] transition-colors hover:bg-black/[0.05] hover:text-[#141518]"
            >
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {/* Live interactive tasks right inside the studio card */}
          {pTasks.length > 0 && (
            <ul className="divide-y divide-[var(--life-separator)]/70">
              {pTasks.slice(0, 5).map((task) => (
                <li key={task.id} className="flex items-center justify-between gap-2.5 py-2 first:pt-0.5 last:pb-0.5">
                  <div className="flex min-w-0 flex-1 items-center gap-2.5 text-[13.5px]">
                    <button
                      type="button"
                      onClick={() => handleToggleTask(task)}
                      aria-label={task.status === 'done' ? `Повернути задачу ${task.title}` : `Завершити задачу ${task.title}`}
                      className="shrink-0"
                    >
                      {task.status === 'done' ? (
                        <CheckCircle2
                          className="h-[17px] w-[17px]"
                          style={{ color: theme.accent }}
                          aria-hidden="true"
                        />
                      ) : (
                        <Circle
                          className="h-[17px] w-[17px] text-[var(--life-border-strong)] transition-colors hover:text-[var(--life-text)]"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedTaskId(task.id)}
                      className={`min-w-0 flex-1 truncate text-left hover:underline ${
                        task.status === 'done'
                          ? 'line-through text-[var(--life-text-subtle)]'
                          : 'text-[var(--life-text)]'
                      }`}
                    >
                      {task.title}
                    </button>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5 text-[11.5px] tabular-nums text-[var(--life-text-subtle)]">
                    {task.interruptible && (
                      <Zap className="h-3 w-3 text-[var(--life-warning)]" aria-hidden="true" />
                    )}
                    {task.estimated_minutes && <span>{task.estimated_minutes} хв</span>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Quiet sunken inline task composer (progressive disclosure: chips appear only on focus) */}
        <div className="rounded-[12px] bg-[var(--life-surface-subtle)] p-1.5">
          <div className="flex items-center gap-1.5">
            <Plus className="ml-2 h-3.5 w-3.5 shrink-0 text-[var(--life-text-subtle)]" aria-hidden="true" />
            <input
              type="text"
              value={isFocusedComposer ? quickTaskTitle : ''}
              disabled={isPending}
              onFocus={() => setActiveTaskComposerProjectId(project.id)}
              onChange={(e) => {
                setActiveTaskComposerProjectId(project.id);
                setQuickTaskTitle(e.target.value);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleQuickTaskSubmit(project.id);
                } else if (e.key === 'Escape') {
                  setActiveTaskComposerProjectId(null);
                  setQuickTaskTitle('');
                }
              }}
              placeholder="Додати задачу… Enter"
              className="min-h-8 w-full bg-transparent px-1 text-[13px] text-[var(--life-text)] placeholder:text-[var(--life-text-subtle)] focus:outline-none"
            />
            {isFocusedComposer && quickTaskTitle.trim().length > 0 ? (
              <button
                type="button"
                disabled={isPending}
                onClick={() => handleQuickTaskSubmit(project.id)}
                className="min-h-8 shrink-0 rounded-full bg-[#141518] px-3 text-[12px] font-medium text-[#FCFCFA]"
              >
                Додати
              </button>
            ) : null}
          </div>

          {isFocusedComposer && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-[var(--life-separator)]/70 px-1.5 pt-2">
              {[5, 10, 30, 60].map((m) => (
                <Chip
                  key={m}
                  active={quickTaskMinutes === m}
                  onClick={() => setQuickTaskMinutes(quickTaskMinutes === m ? null : m)}
                  className="!min-h-7 !px-2 text-[11.5px]"
                >
                  <Clock className="h-3 w-3" aria-hidden="true" />
                  {m} хв
                </Chip>
              ))}
              <Chip
                active={quickTaskInterruptible}
                tone={quickTaskInterruptible ? 'accent' : 'default'}
                onClick={() => setQuickTaskInterruptible((v) => !v)}
                className="!min-h-7 !px-2 text-[11.5px]"
              >
                <Zap className="h-3 w-3" aria-hidden="true" />
                Між клієнтами
              </Chip>
            </div>
          )}
        </div>
      </article>
    );
  }

  return (
    <div data-life-area="plans" className="space-y-6">
      {/* CLEAN WORKSPACE HEADER — Start inside the task, ONE filled primary action per view */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-[1.625rem] font-bold tracking-[-0.03em] leading-tight text-[var(--life-text)]">
            Плани на рік
          </h1>
          <p className="text-[13.5px] text-[var(--life-text-muted)] tabular-nums">
            {dreams.length} мрії · {goals.length} цілі · {activeProjects.length} проєкти ·{' '}
            {doneRootTasks} із {rootTasks.length} задач виконано
          </p>
        </div>

        <div className="flex w-full flex-wrap items-center justify-between gap-2.5 sm:w-auto">
          <SegmentedControl<ViewMode>
            ariaLabel="Вигляд планування"
            value={view}
            onChange={setView}
            options={[
              {
                value: 'overview',
                label: 'Бенто',
                icon: <LayoutGrid className="h-4 w-4" aria-hidden="true" />,
              },
              {
                value: 'tree',
                label: 'Дерево',
                icon: <GitBranch className="h-4 w-4" aria-hidden="true" />,
              },
              {
                value: 'dreams',
                label: 'Мрії',
                icon: <Sparkles className="h-4 w-4" aria-hidden="true" />,
              },
              {
                value: 'tools',
                label: 'Інструменти',
                icon: <FolderKanban className="h-4 w-4" aria-hidden="true" />,
              },
            ]}
          />

          {/* THE SINGLE FILLED PRIMARY ACTION ON THE SCREEN */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setCreateMenuOpen((o) => !o)}
              aria-expanded={createMenuOpen}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full bg-[#141518] px-4 text-sm font-medium text-[#fcfcfa] shadow-[0_6px_16px_-8px_rgba(20,21,24,0.45)] transition-colors hover:bg-[#23252a] sm:px-5"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Додати
            </button>

            {createMenuOpen && (
              <div className="absolute right-0 z-30 mt-2 w-52 rounded-2xl bg-[var(--life-surface-v2)] p-1.5 shadow-[0_0_0_1px_rgba(17,17,17,0.06),0_10px_28px_-8px_rgba(17,17,17,0.16)]">
                <button
                  type="button"
                  onClick={() => {
                    setCreateMenuOpen(false);
                    setDrawerAim(createEmptyDraft('dream'));
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-medium text-[var(--life-text)] hover:bg-[var(--life-surface-muted)]"
                >
                  <Sparkles className="h-4 w-4 text-[var(--life-text-muted)]" aria-hidden="true" />
                  Нова мрія
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCreateMenuOpen(false);
                    setDrawerAim(createEmptyDraft('goal'));
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-medium text-[var(--life-text)] hover:bg-[var(--life-surface-muted)]"
                >
                  <Target className="h-4 w-4 text-[var(--life-text-muted)]" aria-hidden="true" />
                  Нова ціль року
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCreateMenuOpen(false);
                    setView('tree');
                    setTreeDraft({ kind: 'project', parentId: goals[0]?.id ?? null, title: '' });
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-medium text-[var(--life-text)] hover:bg-[var(--life-surface-muted)]"
                >
                  <FolderKanban className="h-4 w-4 text-[var(--life-text-muted)]" aria-hidden="true" />
                  Новий проєкт
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {feedback && (
        <div
          role={feedback.tone === 'error' ? 'alert' : 'status'}
          className={rhythm.notice}
          data-tone={feedback.tone}
        >
          {feedback.text}
        </div>
      )}

      {/* VIEW 1: CRAFT ASYMMETRIC BENTO CANVAS (Checkerboard surface contrast, zero uniform 50/50) */}
      {view === 'overview' && (
        <div className="space-y-8">
          {/* Asymmetric Top Row: Mobile horizontal swipe carousel -> Desktop 7/5 Featured Bento */}
          {dreams.length > 0 ? (
            <section className={ui.mobileSwipeRow}>
              <div className={dreams.length === 1 ? 'md:col-span-12' : 'md:col-span-7'}>
                {renderDreamSlab(dreams[0], { featured: true })}
              </div>
              {dreams.length > 1 &&
                dreams.slice(1).map((d) => (
                  <div key={d.id} className="md:col-span-5">
                    {renderDreamSlab(d)}
                  </div>
                ))}
            </section>
          ) : (
            <EmptyState
              icon={<Sparkles className="h-5 w-5" aria-hidden="true" />}
              title="Поки немає жодної мрії"
              description="Зафіксуй головний орієнтир на 1–10 років — до нього підв’яжуться цілі й проєкти."
              action={
                <button
                  type="button"
                  onClick={() => setDrawerAim(createEmptyDraft('dream'))}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[oklch(0.21_0.015_250)] px-4 text-sm font-semibold text-white"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Створити першу мрію
                </button>
              }
            />
          )}

          {/* Main Asymmetric Workspace Split: Ceramic Goals (5 cols) beside Studio Projects (7 cols) */}
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Ceramic Goals Column (5/12) */}
            <section className="space-y-3.5 lg:col-span-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-[var(--life-text)]">
                  Цілі ({goals.length})
                </h2>
                <div className="flex items-center gap-1">
                  {(
                    [
                      { key: 'all', label: 'Усі' },
                      { key: '4', label: '4 тиж.' },
                      { key: '12', label: '12 тиж.' },
                      { key: '52', label: 'Рік' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setSprintFilter(item.key)}
                      className={`min-h-7 rounded-full px-2.5 text-[11px] font-semibold transition-colors ${
                        sprintFilter === item.key
                          ? 'bg-[#141518] text-white'
                          : 'bg-[var(--life-surface-subtle)] text-[var(--life-text-muted)] hover:text-[#141518]'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className={ui.goalsBentoGrid}>
                {goals
                  .filter((g) => {
                    if (sprintFilter === 'all') return true;
                    const effective = g.sprint_weeks ?? (g.complexity_tier === 1 ? 4 : g.complexity_tier === 3 ? 52 : 12);
                    return String(effective) === sprintFilter;
                  })
                  .map((goal) => renderGoalCeramicTile(goal))}
              </div>

              <div className="rounded-[14px] bg-[var(--life-surface-subtle)] p-1.5 shadow-[inset_0_0_0_1px_rgba(17,17,17,0.05)]">
                <input
                  id="new-aim"
                  type="text"
                  value={quickGoalTitle}
                  disabled={isPending}
                  onChange={(e) => setQuickGoalTitle(e.target.value)}
                  onKeyDown={handleQuickGoalEnter}
                  placeholder="+ Нова ціль на рік… Enter"
                  className="min-h-9 w-full bg-transparent px-3 text-[13.5px] text-[var(--life-text)] placeholder:text-[var(--life-text-subtle)] focus:outline-none"
                />
              </div>
            </section>

            {/* Studio Projects Column (7/12) */}
            <section className="space-y-3.5 lg:col-span-7">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-[var(--life-text)]">
                  Проєкти в роботі
                </h2>
                <Link
                  href="/life/tasks"
                  className="text-xs font-medium text-[var(--life-text-muted)] transition-colors hover:text-[var(--life-text)]"
                >
                  Усі задачі
                </Link>
              </div>

              {activeProjects.length === 0 ? (
                <EmptyState
                  icon={<FolderKanban className="h-5 w-5" aria-hidden="true" />}
                  title="Немає активних проєктів"
                  description="Додай проєкт нижче, щоб об’єднати конкретні задачі та бюджет."
                />
              ) : (
                <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                  {activeProjects.map((project, idx) => renderProjectStudioCard(project, idx))}
                </div>
              )}

              <div className="rounded-[14px] bg-[var(--life-surface-subtle)] p-1.5 shadow-[inset_0_0_0_1px_rgba(17,17,17,0.05)]">
                <input
                  type="text"
                  value={quickProjectName}
                  disabled={isPending}
                  onChange={(e) => setQuickProjectName(e.target.value)}
                  onKeyDown={handleQuickProjectEnter}
                  placeholder="+ Новий проєкт… Enter"
                  className="min-h-9 w-full bg-transparent px-3 text-[13.5px] text-[var(--life-text)] placeholder:text-[var(--life-text-subtle)] focus:outline-none"
                />
              </div>
            </section>
          </div>
        </div>
      )}

      {/* VIEW 2: ARCHITECTURAL YEAR TREE (Monolithic Dreams + Ceramic Goals + Studio Projects) */}
      {view === 'tree' && (
        <div className="space-y-7">
          {treeDraft && (
            <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-[var(--life-surface-v2)] p-3 shadow-[0_0_0_1px_rgba(17,17,17,0.09),0_8px_24px_-12px_rgba(17,17,17,0.14)]">
              <Chip tone="accent" className="!min-h-7 text-xs font-semibold">
                {treeDraft.kind === 'dream'
                  ? 'Мрія'
                  : treeDraft.kind === 'goal'
                    ? 'Ціль'
                    : treeDraft.kind === 'project'
                      ? 'Проєкт'
                      : 'Задача'}
              </Chip>
              <input
                type="text"
                autoFocus
                value={treeDraft.title}
                disabled={isPending}
                onChange={(e) => setTreeDraft({ ...treeDraft, title: e.target.value })}
                onKeyDown={handleTreeDraftKeyDown}
                placeholder="Введи назву… Enter збереже, Tab змінить рівень, Esc закриє"
                className="min-h-9 flex-1 bg-transparent px-2 text-sm text-[var(--life-text)] placeholder:text-[var(--life-text-subtle)] focus:outline-none"
              />
            </div>
          )}

          {/* Dreams Row — Full Monolithic Pigment Slabs (zero white belly!) */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-[var(--life-text)]">
                Мрії та їхні гілки
              </h2>
              <button
                type="button"
                onClick={() => setTreeDraft({ kind: 'dream', parentId: null, title: '' })}
                className="text-xs font-medium text-[var(--life-text-muted)] transition-colors hover:text-[var(--life-text)]"
              >
                + Додати в дерево (Enter / Tab)
              </button>
            </div>
            <div className="grid gap-6 lg:grid-cols-2">
              {yearTree.dreams.map((dreamNode) => (
                <div key={dreamNode.aim.id} className="space-y-3.5">
                  {renderDreamSlab(dreamNode.aim, { allowAttach: true })}

                  {dreamNode.goals.length > 0 && (
                    <div className={`${ui.treeBranch} space-y-3`}>
                      {dreamNode.goals.map((goalNode) => (
                        <div key={goalNode.aim.id} className="space-y-3">
                          {renderGoalCeramicTile(goalNode.aim)}
                          {goalNode.projects.length > 0 && (
                            <div className="space-y-2.5 pl-3">
                              {goalNode.projects.map((proj, pIdx) => {
                                const full = activeProjects.find((p) => p.id === proj.id);
                                return full ? renderProjectStudioCard(full, pIdx) : null;
                              })}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* Two-column contrast split: Ceramic Goals left | Studio Projects right */}
          {(yearTree.standaloneGoals.length > 0 || yearTree.standaloneProjects.length > 0) && (
            <div className="grid gap-6 lg:grid-cols-12">
              {yearTree.standaloneGoals.length > 0 && (
                <section className="space-y-3 lg:col-span-5">
                  <div className="flex items-center justify-between">
                    <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-[var(--life-text)]">
                      Цілі без мрії
                    </h2>
                    <button
                      type="button"
                      onClick={() => setTreeDraft({ kind: 'goal', parentId: null, title: '' })}
                      className="text-xs font-medium text-[var(--life-text-muted)] hover:text-[var(--life-text)]"
                    >
                      + Ціль
                    </button>
                  </div>
                  <div className="space-y-3.5">
                    {yearTree.standaloneGoals.map((g) => renderGoalCeramicTile(g.aim))}
                  </div>
                </section>
              )}

              {yearTree.standaloneProjects.length > 0 && (
                <section
                  className={`space-y-3 ${
                    yearTree.standaloneGoals.length > 0 ? 'lg:col-span-7' : 'lg:col-span-12'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-[var(--life-text)]">
                      Проєкти поза цілями
                    </h2>
                    <button
                      type="button"
                      onClick={() => setTreeDraft({ kind: 'project', parentId: null, title: '' })}
                      className="text-xs font-medium text-[var(--life-text-muted)] hover:text-[var(--life-text)]"
                    >
                      + Проєкт
                    </button>
                  </div>
                  <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                    {yearTree.standaloneProjects.map((proj, idx) => {
                      const full = activeProjects.find((p) => p.id === proj.id);
                      return full ? renderProjectStudioCard(full, idx) : null;
                    })}
                  </div>
                </section>
              )}
            </div>
          )}
        </div>
      )}

      {/* VIEW 3: DREAMS GALLERY (Horizons 1 / 3 / 5 / 10 + 12 OKLCH Gradients) */}
      {view === 'dreams' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['all', 'Усі горизонти'],
                ['1', '1 рік'],
                ['3', '3 роки'],
                ['5', '5 років'],
                ['10', '10 років'],
              ] as const
            ).map(([key, label]) => (
              <Chip
                key={key}
                active={horizonFilter === key}
                onClick={() => setHorizonFilter(key)}
              >
                {label}
              </Chip>
            ))}
          </div>

          {filteredDreams.length === 0 ? (
            <EmptyState
              icon={<Sparkles className="h-5 w-5" aria-hidden="true" />}
              title="На цьому горизонті мрій ще немає"
              description="Додай мрію або перемкни фільтр на «Усі горизонти»."
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {filteredDreams.map((dream, i) =>
                renderDreamSlab(dream, { featured: i === 0, allowAttach: true }),
              )}
            </div>
          )}
        </div>
      )}

      {/* VIEW 4: INCUBATOR & PROJECT PASSPORTS */}
      {view === 'tools' && (
        <div className="grid gap-5 lg:grid-cols-12">
          <BentoCard
            title="Інкубатор ідей (72 години)"
            subtitle="Захист від імпульсивних стартів"
            className="lg:col-span-5"
          >
            <ProjectIncubator
              data={day.body.incubator ?? { limit: 5, ideas: [] }}
              histories={day.histories}
              projects={projects}
              tasks={rootTasks.map((t) => ({ project_id: t.project_id, status: t.status }))}
              busy={isPending}
              save={(nextIncubator, done) =>
                handleSavePlanBody({ ...day.body, incubator: nextIncubator }, done)
              }
              launch={(idea) => {
                startTransition(async () => {
                  const res = await quickCreateProjectAction({
                    name: idea.name,
                    color: PROJECT_COLORS[activeProjects.length % PROJECT_COLORS.length],
                  });
                  if (!res.ok) {
                    setFeedback({ tone: 'error', text: res.error ?? 'Не вдалося запустити проєкт.' });
                  }
                });
              }}
            />
          </BentoCard>

          <div className="space-y-3.5 lg:col-span-7">
            <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-[var(--life-text)]">
              Паспорти та історія проєктів
            </h2>
            {activeProjects.length === 0 ? (
              <EmptyState
                icon={<FolderKanban className="h-5 w-5" aria-hidden="true" />}
                title="Проєктів ще немає"
                description="Створи перший проєкт на вкладці «Бенто» або «Дерево»."
              />
            ) : (
              <div className="grid gap-3.5 sm:grid-cols-2">
                {activeProjects.map((project, idx) => renderProjectStudioCard(project, idx))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* RIGHT SLIDEOVER / MOBILE BOTTOM SHEET: AIM & DREAM INSPECTOR */}
      <DrawerSheet
        open={drawerAim !== null}
        onClose={() => setDrawerAim(null)}
        title={
          drawerAim
            ? drawerAim.isNew
              ? drawerAim.kind === 'dream'
                ? 'Нова мрія'
                : 'Нова ціль'
              : drawerAim.title
            : ''
        }
        subtitle={
          drawerAim?.kind === 'dream'
            ? 'Горизонт, мотивація та відтінок плашки'
            : 'Вимірюваний прогрес і прив’язка проєктів'
        }
      >
        {drawerAim && (
          <form
            className="space-y-5"
            onSubmit={(e) => {
              e.preventDefault();
              handleSaveDrawerAim();
            }}
          >
            {drawerAim.kind === 'dream' ? (
              <div
                className="rounded-2xl p-4 text-white"
                style={{
                  background: getDreamGradientPreset(drawerAim.cover_preset, drawerAim.area)
                    .gradient,
                }}
              >
                <div className="text-xs font-medium text-white/75">
                  {getAreaBentoTheme(drawerAim.area).label} · {drawerAim.horizon_years ?? 3} роки
                </div>
                <div className="mt-1 text-lg font-semibold tracking-[-0.02em]">
                  {drawerAim.title.trim() || 'Назва твоєї мрії'}
                </div>
              </div>
            ) : (
              <div
                className="rounded-2xl p-4 shadow-[0_0_0_1px_rgba(17,17,17,0.06)]"
                style={{
                  backgroundColor: getAreaBentoTheme(drawerAim.area).surface,
                  color: getAreaBentoTheme(drawerAim.area).ink,
                }}
              >
                <div className="text-xs font-medium opacity-75">
                  {getAreaBentoTheme(drawerAim.area).label}
                </div>
                <div className="mt-1 text-base font-semibold">
                  {drawerAim.title.trim() || 'Назва твоєї цілі'}
                </div>
              </div>
            )}

            <label className="block space-y-1 text-[12.5px] font-medium text-[var(--life-text-muted)]">
              <span>Назва</span>
              <input
                type="text"
                required
                value={drawerAim.title}
                onChange={(e) => setDrawerAim({ ...drawerAim, title: e.target.value })}
                placeholder={
                  drawerAim.kind === 'dream'
                    ? 'Наприклад: Фінансова свобода'
                    : 'Наприклад: Стабільний чистий дохід'
                }
                className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3.5 text-[14.5px] font-medium text-[#141518] focus:outline-none focus:ring-2 focus:ring-[#1646CB]"
              />
            </label>

            <div className="space-y-2">
              <div className="text-xs font-medium text-[var(--life-text-muted)]">
                Рівень складності
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {([1, 2, 3] as const).map((tierVal) => {
                  const layer = drawerAim.kind;
                  const active = drawerAim.complexity_tier === tierVal;
                  return (
                    <button
                      key={tierVal}
                      type="button"
                      onClick={() =>
                        setDrawerAim({
                          ...drawerAim,
                          complexity_tier: tierVal,
                          ...(drawerAim.kind === 'goal'
                            ? { sprint_weeks: tierVal === 1 ? 4 : tierVal === 2 ? 12 : 52 }
                            : { horizon_years: tierVal === 1 ? 1 : tierVal === 2 ? 3 : 5 }),
                        })
                      }
                      className={`rounded-[12px] px-2.5 py-2 text-left text-[12px] font-semibold transition-colors ${
                        active
                          ? 'bg-[#141518] text-[#FCFCFA]'
                          : 'bg-[var(--life-surface-subtle)] text-[#141518] hover:bg-black/[0.06]'
                      }`}
                    >
                      {TIER_LABELS[layer][tierVal]}
                    </button>
                  );
                })}
              </div>
              <p className="text-[11.5px] text-[var(--life-text-subtle)]">
                {TIER_HINTS[drawerAim.kind][drawerAim.complexity_tier]}
              </p>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-medium text-[var(--life-text-muted)]">Сфера</div>
              <div className="flex flex-wrap gap-1.5">
                {AREA_OPTIONS.map((a) => (
                  <Chip
                    key={a.key}
                    active={drawerAim.area === a.key}
                    onClick={() =>
                      setDrawerAim({
                        ...drawerAim,
                        area: a.key,
                        cover_preset: drawerAim.isNew
                          ? getDreamGradientPreset(null, a.key).id
                          : drawerAim.cover_preset,
                      })
                    }
                  >
                    {a.label}
                  </Chip>
                ))}
              </div>
            </div>

            {drawerAim.kind === 'dream' && (
              <>
                <div className="space-y-2">
                  <div className="text-xs font-medium text-[var(--life-text-muted)]">Горизонт</div>
                  <div className="flex flex-wrap gap-1.5">
                    {([1, 3, 5, 10] as const).map((y) => (
                      <Chip
                        key={y}
                        active={drawerAim.horizon_years === y}
                        onClick={() => setDrawerAim({ ...drawerAim, horizon_years: y })}
                      >
                        {y} {y === 1 ? 'рік' : y < 5 ? 'роки' : 'років'}
                      </Chip>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-medium text-[var(--life-text-muted)]">
                    Обкладинка
                  </div>
                  <div className="grid grid-cols-6 gap-2">
                    {DREAM_GRADIENT_PRESETS.map((preset) => {
                      const selected = drawerAim.cover_preset === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          title={preset.label}
                          aria-label={preset.label}
                          aria-pressed={selected}
                          onClick={() =>
                            setDrawerAim({ ...drawerAim, cover_preset: preset.id })
                          }
                          className={`relative grid h-11 place-items-center rounded-xl transition-transform hover:scale-105 ${
                            selected ? 'ring-2 ring-[var(--life-text)] ring-offset-2' : ''
                          }`}
                          style={{ background: preset.gradient }}
                        >
                          {selected && <Check className="h-4 w-4 text-white" aria-hidden="true" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            {drawerAim.kind === 'goal' && dreams.length > 0 && (
              <label className="block space-y-1 text-[12.5px] font-medium text-[var(--life-text-muted)]">
                <span>Належить до мрії</span>
                <select
                  className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3.5 text-[14px] text-[#141518]"
                  value={drawerAim.parent_id ?? ''}
                  onChange={(e) =>
                    setDrawerAim({ ...drawerAim, parent_id: e.target.value || null })
                  }
                >
                  <option value="">Без прив’язки до мрії</option>
                  {dreams.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.title}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label className="block space-y-1 text-[12.5px] font-medium text-[var(--life-text-muted)]">
              <span>{drawerAim.kind === 'dream' ? 'Навіщо мені це' : 'Опис'}</span>
              <textarea
                rows={3}
                value={drawerAim.kind === 'dream' ? drawerAim.motivation : drawerAim.description}
                onChange={(e) =>
                  setDrawerAim(
                    drawerAim.kind === 'dream'
                      ? { ...drawerAim, motivation: e.target.value }
                      : { ...drawerAim, description: e.target.value },
                  )
                }
                placeholder="Коротко для себе…"
                className="w-full rounded-[12px] bg-[var(--life-surface-subtle)] p-3.5 text-[14px] text-[#141518] focus:outline-none focus:ring-2 focus:ring-[#1646CB]"
              />
            </label>

            {drawerAim.kind === 'goal' && (
              <div className="grid grid-cols-3 gap-2.5">
                <label className="space-y-1 text-xs font-medium text-[var(--life-text-muted)]">
                  <span>Зараз</span>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={drawerAim.current_value}
                    onChange={(e) =>
                      setDrawerAim({ ...drawerAim, current_value: e.target.value })
                    }
                    className="min-h-10 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3 text-[14px] font-semibold text-[#141518] tabular-nums"
                  />
                </label>
                <label className="space-y-1 text-xs font-medium text-[var(--life-text-muted)]">
                  <span>Ціль</span>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={drawerAim.target_value}
                    onChange={(e) =>
                      setDrawerAim({ ...drawerAim, target_value: e.target.value })
                    }
                    placeholder="100"
                    className="min-h-10 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3 text-[14px] font-semibold text-[#141518] tabular-nums"
                  />
                </label>
                <label className="space-y-1 text-xs font-medium text-[var(--life-text-muted)]">
                  <span>Одиниця</span>
                  <input
                    type="text"
                    value={drawerAim.unit}
                    onChange={(e) => setDrawerAim({ ...drawerAim, unit: e.target.value })}
                    placeholder="₴ / кг / шт"
                    className="min-h-10 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3 text-[14px] text-[#141518]"
                  />
                </label>
              </div>
            )}

            <label className="block space-y-1 text-[12.5px] font-medium text-[var(--life-text-muted)]">
              <span>Цільова дата</span>
              <input
                type="date"
                value={drawerAim.target_date}
                onChange={(e) => setDrawerAim({ ...drawerAim, target_date: e.target.value })}
                className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3.5 text-[14px] text-[#141518]"
              />
            </label>

            {/* Progressive disclosure: WOOP + Budget for Tier 3 Dreams & Goals */}
            {drawerAim.complexity_tier === 3 && (
              <div className="space-y-3 rounded-[16px] bg-[var(--life-surface-subtle)] p-3.5">
                <div className="text-[12px] font-semibold text-[#141518]">
                  WOOP-страховка (головний бар’єр і план дій)
                </div>
                <label className="block space-y-1 text-[11.5px] font-medium text-[var(--life-text-muted)]">
                  <span>Головна перешкода (Obstacle)</span>
                  <textarea
                    rows={2}
                    maxLength={600}
                    value={drawerAim.obstacle}
                    onChange={(e) => setDrawerAim({ ...drawerAim, obstacle: e.target.value })}
                    placeholder="Що найчастіше зриває рух до цієї цілі?"
                    className="w-full rounded-[10px] bg-white p-2.5 text-[13px] text-[#141518]"
                  />
                </label>
                <label className="block space-y-1 text-[11.5px] font-medium text-[var(--life-text-muted)]">
                  <span>План «Якщо → То» (Plan)</span>
                  <textarea
                    rows={2}
                    maxLength={600}
                    value={drawerAim.if_then_plan}
                    onChange={(e) => setDrawerAim({ ...drawerAim, if_then_plan: e.target.value })}
                    placeholder="Якщо важка зміна, то роблю 10 хв мінімуму перед сном"
                    className="w-full rounded-[10px] bg-white p-2.5 text-[13px] text-[#141518]"
                  />
                </label>
                {drawerAim.kind === 'dream' && (
                  <label className="block space-y-1 text-[11.5px] font-medium text-[var(--life-text-muted)]">
                    <span>Орієнтовний бюджет (₴, опційно)</span>
                    <input
                      type="text"
                      value={drawerAim.estimated_cost_uah}
                      aria-invalid={aimCostError ? true : undefined}
                      aria-describedby={aimCostError ? aimCostErrorId : undefined}
                      onChange={(e) => {
                        setDrawerAim({ ...drawerAim, estimated_cost_uah: e.target.value });
                        if (aimCostError) setAimCostError(null);
                      }}
                      placeholder="напр. 150000"
                      className={`min-h-9 w-full rounded-[10px] bg-white px-3 text-[13.5px] font-medium text-[#141518] tabular-nums ${
                        aimCostError ? 'ring-2 ring-[var(--life-error)]' : ''
                      }`}
                    />
                    {aimCostError ? (
                      <span id={aimCostErrorId} role="alert" className="block text-[11px] text-[var(--life-error)]">
                        {aimCostError}
                      </span>
                    ) : null}
                  </label>
                )}
              </div>
            )}

            {/* Direct tasks for Tier 1 Goals (no project required) */}
            {!drawerAim.isNew && drawerAim.id && drawerAim.kind === 'goal' && (
              <div className="space-y-2 rounded-[16px] bg-[var(--life-surface-subtle)] p-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-semibold text-[#141518]">
                    Прямі задачі цілі (без проєкту)
                  </span>
                  <span className="text-[11px] text-[var(--life-text-muted)] tabular-nums">
                    {rootTasks.filter((t) => t.aim_id === drawerAim.id).length}
                  </span>
                </div>
                {rootTasks
                  .filter((t) => t.aim_id === drawerAim.id)
                  .map((t) => (
                    <div key={t.id} className="flex items-center gap-2 rounded-[10px] bg-white px-2.5 py-2">
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => handleToggleTask(t)}
                        className="shrink-0"
                        aria-label={`Перемкнути ${t.title}`}
                      >
                        {t.status === 'done' ? (
                          <CheckCircle2 className="h-4 w-4 text-[#0A7A53]" aria-hidden="true" />
                        ) : (
                          <Circle className="h-4 w-4 text-[#c5c5c0]" aria-hidden="true" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedTaskId(t.id)}
                        className={`min-w-0 flex-1 truncate text-left text-[13px] ${
                          t.status === 'done'
                            ? 'text-[var(--life-text-subtle)] line-through'
                            : 'text-[#141518]'
                        }`}
                      >
                        {t.title}
                      </button>
                    </div>
                  ))}
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={directGoalTaskTitle}
                    onChange={(e) => setDirectGoalTaskTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddDirectGoalTask(drawerAim.id!);
                      }
                    }}
                    placeholder="+ Пряма задача для цілі… Enter"
                    className="min-h-9 min-w-0 flex-1 rounded-[10px] bg-white px-3 text-[13px] text-[#141518] focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={isPending || !directGoalTaskTitle.trim()}
                    onClick={() => handleAddDirectGoalTask(drawerAim.id!)}
                    className="min-h-9 shrink-0 rounded-full bg-[#141518] px-3 text-[12px] font-medium text-white disabled:opacity-40"
                  >
                    Додати
                  </button>
                </div>
              </div>
            )}

            {/* Linked Elastic Habits display-only consistency badges */}
            {!drawerAim.isNew &&
              drawerAim.id &&
              (habitBadgesByAim[drawerAim.id]?.length ?? 0) > 0 && (
                <div className="space-y-2 rounded-[16px] bg-[#DCFCE7]/65 p-3.5">
                  <div className="text-[12px] font-semibold text-[#14532D]">
                    Прив’язані звички (стабільність)
                  </div>
                  <div className="space-y-1.5">
                    {habitBadgesByAim[drawerAim.id]!.map((b) => (
                      <div
                        key={b.habitId}
                        className="flex items-center justify-between gap-2 rounded-[10px] bg-white/85 px-3 py-2 text-[12.5px]"
                      >
                        <span className="truncate font-medium text-[#141518]">{b.title}</span>
                        <span className="shrink-0 font-semibold text-[#0A7A53] tabular-nums">
                          {b.weekDone}/{b.weeklyTarget} тиж.
                          {b.streakCount > 0
                            ? ` · ${b.streakCount} ${b.streakUnit === 'weeks' ? 'тиж.' : 'дн.'}`
                            : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

            {activeProjects.length > 0 && drawerAim.complexity_tier >= 2 && (
              <div className="space-y-2">
                <div className="text-xs font-medium text-[var(--life-text-muted)]">
                  Пов’язані проєкти
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {activeProjects.map((project) => {
                    const checked = drawerAim.projectIds.includes(project.id);
                    return (
                      <Chip
                        key={project.id}
                        active={checked}
                        onClick={() =>
                          setDrawerAim({
                            ...drawerAim,
                            projectIds: checked
                              ? drawerAim.projectIds.filter((id) => id !== project.id)
                              : [...drawerAim.projectIds, project.id],
                          })
                        }
                      >
                        {project.name}
                      </Chip>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex items-center justify-between gap-3 border-t border-[var(--life-separator)] pt-4">
              {!drawerAim.isNew && drawerAim.id ? (
                confirmDeleteAim ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={handleDeleteDrawerAim}
                      className="inline-flex min-h-10 items-center rounded-full bg-[var(--life-error)] px-3.5 text-[12.5px] font-semibold text-white"
                    >
                      Так, видалити
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteAim(false)}
                      className="inline-flex min-h-10 items-center rounded-full bg-[var(--life-surface-subtle)] px-3 text-[12.5px] font-medium text-[#141518]"
                    >
                      Ні
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => setConfirmDeleteAim(true)}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-[var(--life-error-tint)] px-4 text-sm font-medium text-[var(--life-error)] hover:brightness-95"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    Видалити
                  </button>
                )
              ) : (
                <span />
              )}

              <button
                type="submit"
                disabled={isPending}
                className="min-h-11 rounded-full bg-[#141518] px-6 text-sm font-medium text-[#FCFCFA] hover:bg-[#23252a] disabled:opacity-45"
              >
                {isPending ? 'Зберігаю…' : drawerAim.isNew ? 'Створити' : 'Зберегти'}
              </button>
            </div>
          </form>
        )}
      </DrawerSheet>

      {/* PROJECT DETAILS SLIDEOVER */}
      <DrawerSheet
        open={drawerProject !== null}
        onClose={() => {
          setDrawerProjectId(null);
          setShowMiniPassport(false);
        }}
        title={drawerProject?.name ?? ''}
        subtitle="Рівень, сфера, етапи та паспорт проєкту"
      >
        {drawerProject && (
          <div className="space-y-5">
            {/* Project Complexity Tier & Area (for rest mode work isolation) */}
            <div className="space-y-3 rounded-[16px] bg-[var(--life-surface-subtle)] p-3.5">
              <div className="space-y-1.5">
                <span className="block text-[12px] font-semibold text-[#141518]">
                  Рівень проєкту
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {([1, 2, 3] as const).map((tierVal) => {
                    const active = (drawerProject.complexity_tier ?? 2) === tierVal;
                    return (
                      <button
                        key={tierVal}
                        type="button"
                        disabled={isPending}
                        onClick={() =>
                          handleUpdateProjectMeta(drawerProject.id, { complexity_tier: tierVal })
                        }
                        className={`min-h-9 rounded-[10px] px-2 text-[12px] font-semibold transition-colors ${
                          active ? 'bg-[#141518] text-white' : 'bg-white text-[#141518]'
                        }`}
                      >
                        {TIER_LABELS.project[tierVal]}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="block space-y-1 text-[12px] font-medium text-[var(--life-text-muted)]">
                <span>Сфера (проєкти «Магазин» ховаються у режимі Вихідний)</span>
                <select
                  disabled={isPending}
                  value={drawerProject.area ?? ''}
                  onChange={(e) =>
                    handleUpdateProjectMeta(drawerProject.id, {
                      area: e.target.value || null,
                    })
                  }
                  className="min-h-10 w-full rounded-[10px] bg-white px-3 text-[13px] font-medium text-[#141518]"
                >
                  <option value="">Без сфери</option>
                  {AREA_OPTIONS.map((a) => (
                    <option key={a.key} value={a.key}>
                      {a.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {(drawerProject.complexity_tier ?? 2) === 1 && !showMiniPassport ? (
              <div className="flex items-center justify-between gap-2 rounded-[16px] bg-[var(--life-surface-subtle)] px-4 py-3">
                <span className="text-[12.5px] text-[var(--life-text-muted)]">
                  Міні-проєкт: паспорт прихований, щоб не перевантажувати.
                </span>
                <button
                  type="button"
                  onClick={() => setShowMiniPassport(true)}
                  className="shrink-0 rounded-full bg-white px-3 py-1.5 text-[12px] font-semibold text-[#141518]"
                >
                  Показати паспорт
                </button>
              </div>
            ) : (
              <>
                <ProjectReadiness
                  current={drawerProject.passport}
                  tasks={(projectTasksMap.get(drawerProject.id) ?? []).map((t) => ({
                    status: t.status,
                  }))}
                />
                <ProjectHistory
                  day={day}
                  id={drawerProject.id}
                  projects={activeProjects.map((p) => ({ id: p.id, name: p.name }))}
                  tasks={(projectTasksMap.get(drawerProject.id) ?? []).map((t) => ({
                    id: t.id,
                    status: t.status,
                  }))}
                  busy={isPending}
                  save={handleSavePlanBody}
                />
                <ProjectPassportForm
                  id={drawerProject.id}
                  current={drawerProject.passport}
                  layouts={day.body.layouts ?? []}
                  busy={isPending}
                  saveLayouts={(list, done) =>
                    handleSavePlanBody({ ...day.body, layouts: list }, done)
                  }
                />
              </>
            )}
          </div>
        )}
      </DrawerSheet>

      <TaskDetailDrawer
        task={selectedTask}
        allTasks={tasks}
        projects={projects}
        today={day.date}
        timezone="Europe/Kyiv"
        onClose={() => setSelectedTaskId(null)}
      />
    </div>
  );
}
