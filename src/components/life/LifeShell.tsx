'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Bot,
  CalendarCheck,
  ChartNoAxesCombined,
  CircleDollarSign,
  Flag,
  House,
  Inbox,
  LayoutGrid,
  ListTodo,
  LogOut,
  Menu,
  NotebookPen,
  Plus,
  Search,
  Settings,
  SlidersHorizontal,
  Trophy,
  Wallet,
} from 'lucide-react';
import { logoutLifeAction } from '@/app/life/actions';
import { getAndroidBridge } from '@/lib/life/android-bridge';
import type { DayFocusMode } from '@/lib/life/domain/day-focus';
import type { LifeAccountRow, LifeCategoryRow } from '@/lib/life/domain/finance';
import type { LifeProjectRow } from '@/lib/life/domain/tasks';
import { GlobalModeSwitcher, LifeModeProvider } from './LifeModeContext';
import { QuickCaptureSheet } from './QuickCaptureSheet';
import { JorvisQuickDrawer } from './jorvis/JorvisQuickDrawer';
import { DrawerSheet } from './ui/DrawerSheet';
import { GlobalFocusTimer } from './ui/GlobalFocusTimer';
import { LifeToastHost } from './ui/LifeToast';
import rhythm from './rhythm.module.css';

const PRIMARY_NAV = [
  { href: '/life', label: 'Сьогодні', short: 'Сьогодні', icon: House, area: 'today', dot: '#3b82f6' },
  { href: '/life/tasks', label: 'Задачі', short: 'Задачі', icon: ListTodo, area: 'tasks', dot: '#f97316' },
  { href: '/life/plans', label: 'Цілі й проєкти', short: 'Плани', icon: Flag, area: 'plans', dot: '#f43f5e' },
  { href: '/life/finance', label: 'Фінанси', short: 'Фінанси', icon: Wallet, area: 'finance', dot: '#2563eb' },
  { href: '/life/debts', label: 'Борги', short: 'Борги', icon: CircleDollarSign, area: 'debts', dot: '#7c3aed' },
  { href: '/life/areas', label: 'Сфери', short: 'Сфери', icon: LayoutGrid, area: 'areas', dot: '#10b981' },
  { href: '/life/progress', label: 'Прогрес і Я', short: 'Прогрес', icon: Trophy, area: 'progress', dot: '#8b5cf6' },
  { href: '/life/jorvis', label: 'Джорвіс', short: 'Джорвіс', icon: Bot, area: 'jorvis', dot: '#ff5a1f' },
] as const;

const SECONDARY_NAV = [
  { href: '/life/habits', label: 'Звички', icon: CalendarCheck, area: 'habits' },
  { href: '/life/inbox', label: 'Вхідні', icon: Inbox, area: 'inbox' },
  { href: '/life/notes', label: 'Нотатки', icon: NotebookPen, area: 'notes' },
  { href: '/life/analytics', label: 'Аналітика', icon: ChartNoAxesCombined, area: 'analytics' },
] as const;

const ALL_NAV = [...PRIMARY_NAV, ...SECONDARY_NAV];
const MOBILE_CHOICES = [
  ...PRIMARY_NAV.map((n) => ({ area: n.area, label: n.short, fullLabel: n.label, icon: n.icon, href: n.href })),
  ...SECONDARY_NAV.map((n) => ({ area: n.area, label: n.label, fullLabel: n.label, icon: n.icon, href: n.href })),
  { area: 'add', label: 'Додати', fullLabel: 'Швидка дія', icon: Plus, href: '' },
  { area: 'more', label: 'Меню', fullLabel: 'Меню', icon: Menu, href: '' },
];

const DEFAULT_MOBILE_SLOTS = ['today', 'tasks', 'add', 'finance', 'more'];
const SHORTCUT_KEY = 'life.navigation.shortcut';

function readShortcut(): string {
  try {
    return localStorage.getItem(SHORTCUT_KEY) ?? DEFAULT_MOBILE_SLOTS.join(',');
  } catch {
    return DEFAULT_MOBILE_SLOTS.join(',');
  }
}

function subscribeShortcut(fn: () => void) {
  window.addEventListener('storage', fn);
  return () => window.removeEventListener('storage', fn);
}

type Props = {
  ownerId: string;
  today: string;
  initialMode?: DayFocusMode;
  email: string;
  timezone: string;
  children: React.ReactNode;
  purchases?: { href: string; label: string }[];
  quickAccounts?: LifeAccountRow[];
  quickCategories?: LifeCategoryRow[];
  quickProjects?: LifeProjectRow[];
};

export function LifeShell({
  ownerId,
  today,
  initialMode = 'steady',
  email,
  timezone,
  children,
  purchases = [],
  quickAccounts = [],
  quickCategories = [],
  quickProjects = [],
}: Props) {
  const pathname = usePathname();
  const [quickOpen, setQuickOpen] = useState(false);
  const [jorvisOpen, setJorvisOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [editingBar, setEditingBar] = useState(false);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setQuickOpen(true);
      } else if (e.altKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        setQuickOpen(true);
      } else if (e.altKey && e.key.toLowerCase() === 'j') {
        e.preventDefault();
        setJorvisOpen((prev) => !prev);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const stored = useSyncExternalStore(
    subscribeShortcut,
    readShortcut,
    () => DEFAULT_MOBILE_SLOTS.join(','),
  );
  const [localShortcut, setLocalShortcut] = useState('');

  const rawSlots = (localShortcut || stored).split(',');
  const slots =
    rawSlots.length === 5 &&
    new Set(rawSlots).size === 5 &&
    rawSlots.includes('more') &&
    rawSlots.every((id) => MOBILE_CHOICES.some((choice) => choice.area === id))
      ? rawSlots
      : DEFAULT_MOBILE_SLOTS;

  const mobileItems = slots.map(
    (id) => MOBILE_CHOICES.find((choice) => choice.area === id) ?? MOBILE_CHOICES[0],
  );

  function saveSlots(next: string[]) {
    const value = next.join(',');
    setLocalShortcut(value);
    try {
      localStorage.setItem(SHORTCUT_KEY, value);
    } catch {
      /* session fallback */
    }
  }

  function assignSlot(index: number, areaId: string) {
    // Keep 'more' ("Меню") always present so the user can never lock themselves out of sections
    if (slots[index] === 'more' && areaId !== 'more') return;
    const next = [...slots];
    const existingIdx = next.indexOf(areaId);
    if (existingIdx >= 0) next[existingIdx] = next[index];
    next[index] = areaId;
    if (!next.includes('more')) return;
    saveSlots(next);
  }

  const isActive = (href: string) =>
    href === '/life' ? pathname === '/life' : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <LifeModeProvider initialMode={initialMode} today={today}>
      <div className="min-h-screen bg-[var(--life-canvas-v2)] md:flex">
      {/* Desktop Sidebar — Airy borderless rail, obsidian active pill (Tally / Fitness / Apple) */}
      <aside className="sticky top-0 hidden h-dvh w-[238px] shrink-0 flex-col px-4 py-6 md:flex">
        <div className="flex items-center justify-between px-2">
          <Link href="/life" className="flex items-center gap-2.5">
            <span className="grid h-8 w-8 place-items-center rounded-full bg-[#141518] text-[11px] font-bold tracking-tight text-white">
              LO
            </span>
            <span className="text-[1.0625rem] font-semibold tracking-[-0.025em] text-[#141518]">
              Life OS
            </span>
          </Link>
          <Link
            href="/life/search"
            aria-label="Пошук"
            title="Пошук по Life OS"
            className="grid h-9 w-9 place-items-center rounded-full bg-white text-[var(--life-text-muted)] shadow-[0_0_0_1px_rgba(20,21,24,0.05),0_1px_2px_rgba(20,21,24,0.04)] transition-colors hover:text-[#141518]"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        <button
          type="button"
          onClick={() => setQuickOpen(true)}
          className="mt-5 inline-flex min-h-11 w-full items-center justify-between gap-2 rounded-full bg-white px-4 text-sm font-medium text-[#141518] shadow-[0_0_0_1px_rgba(20,21,24,0.06),0_2px_4px_rgba(20,21,24,0.04)] transition-colors hover:bg-[var(--life-surface-hover)]"
        >
          <span className="inline-flex items-center gap-2">
            <Plus className="h-4 w-4 text-[var(--life-text-muted)]" aria-hidden="true" />
            Швидкий запис
          </span>
          <kbd className="rounded-md bg-[var(--life-surface-subtle)] px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--life-text-muted)]">
            ⌘K
          </kbd>
        </button>

        <button
          type="button"
          onClick={() => setJorvisOpen(true)}
          className="mt-2 inline-flex min-h-11 w-full items-center justify-between gap-2 rounded-full bg-[#141518] px-3.5 text-[13.5px] font-semibold text-white transition-opacity hover:opacity-92"
        >
          <span className="inline-flex min-w-0 items-center gap-2 whitespace-nowrap">
            <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#FF5A1F] text-[9.5px] font-bold text-white">
              ДЖ
            </span>
            <span className="truncate">Джорвіс</span>
          </span>
          <kbd className="shrink-0 rounded-md bg-white/14 px-1.5 py-0.5 text-[10px] font-medium text-white/75">
            Alt+J
          </kbd>
        </button>

        <GlobalModeSwitcher variant="sidebar" />

        {/* 6 Primary Sections — Obsidian Active Pill + Subtle Color Dot */}
        <nav className="mt-6 flex flex-col gap-1" aria-label="Основні розділи">
          {PRIMARY_NAV.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                data-life-area={item.area}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-11 items-center justify-between gap-2.5 rounded-full px-3.5 text-[14px] font-medium transition-colors ${
                  active
                    ? 'bg-[#141518] text-[#fcfcfa] shadow-[0_6px_16px_-8px_rgba(20,21,24,0.4)]'
                    : 'text-[var(--life-text-muted)] hover:bg-black/[0.045] hover:text-[#141518]'
                }`}
              >
                <span className="flex min-w-0 items-center gap-3">
                  <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                  <span className="truncate">{item.label}</span>
                </span>
                {active && (
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: item.dot }}
                  />
                )}
              </Link>
            );
          })}
        </nav>

        {/* Compact Tools Section (grouped by space, no harsh horizontal divider) */}
        <div className="mt-7">
          <div className="mb-2 px-3 text-[11px] font-medium text-[var(--life-text-subtle)]">
            Інструменти
          </div>
          <nav className="grid grid-cols-2 gap-1" aria-label="Додаткові інструменти">
            {SECONDARY_NAV.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  data-life-area={item.area}
                  aria-current={active ? 'page' : undefined}
                  className={`flex min-h-9 items-center gap-2 rounded-full px-3 text-[12.5px] font-medium transition-colors ${
                    active
                      ? 'bg-[#141518] text-white'
                      : 'text-[var(--life-text-muted)] hover:bg-black/[0.045] hover:text-[#141518]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Bottom Profile & Settings — Clean Card, Plenty of Breathing Room */}
        <div className="mt-auto pt-6 pb-8">
          <div className="rounded-[20px] bg-white p-2 shadow-[0_0_0_1px_rgba(20,21,24,0.05),0_2px_6px_rgba(20,21,24,0.03)]">
            <Link
              href="/life/settings"
              data-life-area="settings"
              aria-current={isActive('/life/settings') ? 'page' : undefined}
              className="flex min-h-9 items-center gap-2.5 rounded-xl px-2.5 text-[13px] font-medium text-[var(--life-text-muted)] transition-colors hover:bg-black/[0.04] hover:text-[#141518]"
            >
              <Settings className="h-4 w-4 shrink-0" aria-hidden="true" />
              Налаштування
            </Link>
            <form
              action={logoutLifeAction}
              onSubmit={(e) => {
                const bridge = getAndroidBridge();
                if (bridge?.logout) {
                  e.preventDefault();
                  bridge.logout();
                }
              }}
            >
              <button
                type="submit"
                className="flex min-h-9 w-full items-center gap-2.5 rounded-xl px-2.5 text-left text-[13px] font-medium text-[var(--life-text-muted)] transition-colors hover:bg-black/[0.04] hover:text-[#141518]"
              >
                <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
                Вийти
              </button>
            </form>
            <div className="mt-1 border-t border-black/[0.05] px-2.5 pt-2 text-[11px] text-[var(--life-text-subtle)]">
              <div className="truncate" title={email}>
                {email}
              </div>
              <div>{timezone}</div>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Frame — Equal Gutters (page-frame.md) */}
      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-10 flex items-center justify-between gap-2 bg-[var(--life-canvas-v2)]/92 px-4 py-3 backdrop-blur-md md:hidden">
          <div className="flex min-w-0 items-center gap-2">
            <Link href="/life" className="flex min-h-10 shrink-0 items-center gap-2">
              <span className="grid h-8 w-8 place-items-center rounded-full bg-[#141518] text-[11px] font-bold text-white">
                LO
              </span>
              <span className="sr-only">Life OS</span>
            </Link>
            <GlobalModeSwitcher variant="mobile" />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setJorvisOpen(true)}
              aria-label="Спитати Джорвіса"
              className="grid h-10 w-10 place-items-center rounded-full bg-[#141518] text-[11px] font-bold text-white shadow-[0_4px_12px_-4px_rgba(20,21,24,0.45)]"
            >
              ДЖ
            </button>
            <Link
              href="/life/search"
              aria-label="Пошук"
              className="grid h-10 w-10 place-items-center rounded-full bg-white text-[#141518] shadow-[0_0_0_1px_rgba(20,21,24,0.05)]"
            >
              <Search className="h-[18px] w-[18px]" aria-hidden="true" />
            </Link>
            <Link
              href="/life/settings"
              aria-label="Налаштування"
              className="grid h-10 w-10 place-items-center rounded-full bg-white text-[#141518] shadow-[0_0_0_1px_rgba(20,21,24,0.05)]"
            >
              <Settings className="h-[18px] w-[18px]" aria-hidden="true" />
            </Link>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1160px] flex-1 px-4 pt-3 pb-28 md:px-10 md:py-8">
          {children}
        </main>

        {/* Mobile Floating Dark Pill Dock (01-fitness.png + 03-tally.png + grouping-by-space inset) */}
        <nav
          className="fixed inset-x-4 bottom-[calc(14px+env(safe-area-inset-bottom))] z-20 mx-auto grid max-w-sm grid-cols-5 items-center rounded-full bg-[#141518] p-1.5 shadow-[0_14px_34px_-10px_rgba(20,21,24,0.45)] md:hidden"
          aria-label="Нижня навігація"
        >
          {mobileItems.map((item) => {
            const Icon = item.icon;
            if (!item.href) {
              const isAdd = item.area === 'add';
              return (
                <button
                  type="button"
                  key={item.area}
                  aria-label={item.fullLabel}
                  onClick={() => {
                    if (isAdd) setQuickOpen(true);
                    else setMenuOpen(true);
                  }}
                  className="grid min-h-11 place-items-center rounded-full transition-colors"
                >
                  {isAdd ? (
                    <span className="grid h-10 w-10 place-items-center rounded-full bg-[#ff5a1f] text-white shadow-xs">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                  ) : (
                    <Icon className="h-5 w-5 text-white/70" aria-hidden="true" />
                  )}
                </button>
              );
            }

            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-label={item.fullLabel}
                aria-current={active ? 'page' : undefined}
                className={`mx-auto grid h-11 w-11 place-items-center rounded-full transition-colors ${
                  active ? 'bg-white text-[#141518]' : 'text-white/65 hover:text-white'
                }`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
              </Link>
            );
          })}
        </nav>

        {/* Instant Quick Capture Sheet (Expense / Income / Task / Thought without page teleport) */}
        <QuickCaptureSheet
          key={quickOpen ? 'quick-open' : 'quick-closed'}
          open={quickOpen}
          onClose={() => setQuickOpen(false)}
          ownerId={ownerId}
          today={today}
          accounts={quickAccounts}
          categories={quickCategories}
          projects={quickProjects}
          purchases={purchases}
        />

        {/* Global Jorvis Quick Drawer (accessible from any screen via button or Alt+J) */}
        <JorvisQuickDrawer
          open={jorvisOpen}
          onClose={() => setJorvisOpen(false)}
          contextRoute={pathname}
        />

        {/* Native Top-Layer DrawerSheet for Full Menu */}
        <DrawerSheet
          open={menuOpen}
          onClose={() => {
            setMenuOpen(false);
            setEditingBar(false);
          }}
          title="Усі розділи Life OS"
          subtitle={email}
        >
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-2">
              {ALL_NAV.map((item) => {
                const Icon = item.icon;
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    data-life-area={item.area}
                    onClick={() => setMenuOpen(false)}
                    className={`flex min-h-12 items-center gap-2.5 rounded-2xl px-3.5 py-2 text-sm font-medium transition-colors ${
                      active
                        ? 'bg-[#141518] text-white'
                        : 'bg-[var(--life-surface-subtle)] text-[#141518] hover:bg-[var(--life-surface-hover)]'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              })}
            </div>

            <div className="border-t border-[var(--life-separator)] pt-4">
              <button
                type="button"
                onClick={() => setEditingBar((prev) => !prev)}
                className="flex min-h-11 w-full items-center justify-between rounded-2xl px-3 text-sm font-medium text-[#141518] hover:bg-[var(--life-surface-subtle)]"
              >
                <span className="flex items-center gap-2">
                  <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
                  Налаштувати нижню панель
                </span>
                <span className="text-xs text-[var(--life-text-muted)]">
                  {editingBar ? 'Сховати' : 'Змінити'}
                </span>
              </button>

              {editingBar && (
                <div className="mt-3 space-y-2.5 rounded-2xl bg-[var(--life-surface-subtle)] p-3">
                  {slots.map((slotId, index) => {
                    const lockedMenu = slotId === 'more';
                    return (
                      <label
                        key={index}
                        className="grid grid-cols-[5.5rem_1fr] items-center gap-2 text-xs font-medium text-[var(--life-text-muted)]"
                      >
                        Кнопка {index + 1}
                        <select
                          className={rhythm.field}
                          value={slotId}
                          disabled={lockedMenu}
                          title={lockedMenu ? 'Кнопка «Меню» закріплена для доступу до всіх розділів' : undefined}
                          onChange={(e) => assignSlot(index, e.target.value)}
                        >
                          {MOBILE_CHOICES.filter((c) => lockedMenu || c.area !== 'more').map((choice) => (
                            <option key={choice.area} value={choice.area}>
                              {choice.fullLabel}
                            </option>
                          ))}
                        </select>
                      </label>
                    );
                  })}
                  <button
                    type="button"
                    className={`${rhythm.action} w-full text-sm`}
                    data-variant="quiet"
                    onClick={() => saveSlots(DEFAULT_MOBILE_SLOTS)}
                  >
                    Скинути до стандартних
                  </button>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-[var(--life-separator)] pt-3">
              <Link
                href="/life/settings"
                onClick={() => setMenuOpen(false)}
                className="flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-medium text-[#141518] hover:bg-[var(--life-surface-subtle)]"
              >
                <Settings className="h-4 w-4" aria-hidden="true" />
                Налаштування
              </Link>
              <form
                action={logoutLifeAction}
                onSubmit={(e) => {
                  const bridge = getAndroidBridge();
                  if (bridge?.logout) {
                    e.preventDefault();
                    bridge.logout();
                  }
                }}
              >
                <button
                  type="submit"
                  className="flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-medium text-[var(--life-error)] hover:bg-[var(--life-error-tint)]"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  Вийти
                </button>
              </form>
            </div>
          </div>
        </DrawerSheet>

        <GlobalFocusTimer />
        <LifeToastHost />
      </div>
    </div>
    </LifeModeProvider>
  );
}
