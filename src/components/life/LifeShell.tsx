'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { CircleDollarSign, House, Flag, ListTodo, Settings, Wallet } from 'lucide-react';
import { logoutLifeAction } from '@/app/life/actions';
import rhythm from './rhythm.module.css';

const NAV = [
  { href: '/life', label: 'Сьогодні', icon: House, area: 'today' },
  { href: '/life/tasks', label: 'Задачі', icon: ListTodo, area: 'tasks' },
  { href: '/life/plans', label: 'Плани', icon: Flag, area: 'plans' },
  { href: '/life/finance', label: 'Фінанси', icon: Wallet, area: 'finance' },
  { href: '/life/debts', label: 'Борги', icon: CircleDollarSign, area: 'debts' },
];

type Props = { email: string; timezone: string; children: React.ReactNode };

export function LifeShell({ email, timezone, children }: Props) {
  const pathname = usePathname();
  const isActive = (href: string) =>
    href === '/life' ? pathname === '/life' : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <div className="min-h-screen md:flex">
      <aside className="hidden w-52 shrink-0 flex-col border-r border-[var(--life-separator)] bg-[var(--life-surface)] px-4 py-6 md:flex lg:w-64">
        <div className="px-2">
          <div className="text-lg font-semibold tracking-tight">Life OS</div>
        </div>
        <nav className="mt-8 flex flex-1 flex-col gap-1" aria-label="Основна навігація">
          {NAV.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                data-life-area={item.area}
                aria-current={active ? 'page' : undefined}
                className={`${rhythm.navigation} flex items-center gap-3 px-3 text-sm`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="mt-4 space-y-1 border-t border-[var(--life-separator)] pt-4">
          <Link
            href="/life/settings"
            data-life-area="settings"
            aria-current={isActive('/life/settings') ? 'page' : undefined}
            className={`${rhythm.navigation} flex items-center gap-3 px-3 text-sm`}
          >
            <Settings className="h-5 w-5" aria-hidden="true" />
            Налаштування
          </Link>
          <form action={logoutLifeAction}>
            <button
              type="submit"
              className={`${rhythm.navigation} w-full px-3 text-left text-sm`}
            >
              Вийти
            </button>
          </form>
          <div className={`${rhythm.muted} px-3 pt-2 text-xs`}>
            <div className="truncate" title={email}>{email}</div>
            <div>Часовий пояс: {timezone}</div>
          </div>
        </div>
      </aside>

      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        {pathname!=='/life'&&<header className="flex items-center justify-between border-b border-[var(--life-separator)] bg-[var(--life-surface)] px-4 py-2 md:hidden">
          <Link href="/life" className={`${rhythm.navigation} inline-flex items-center px-2 text-base`}>Life OS</Link>
          <Link
            href="/life/settings"
            aria-label="Налаштування"
            data-life-area="settings"
            aria-current={isActive('/life/settings') ? 'page' : undefined}
            className={`${rhythm.navigation} grid min-w-[var(--life-touch-min)] place-items-center`}
          >
            <Settings className="h-5 w-5" aria-hidden="true" />
          </Link>
        </header>}
        <main className="flex-1 px-4 py-6 pb-24 md:px-8 md:pb-8">{children}</main>
        <nav
          className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-[var(--life-separator)] bg-[var(--life-surface)] pb-[env(safe-area-inset-bottom)] md:hidden"
          aria-label="Нижня навігація"
        >
          {NAV.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                data-life-area={item.area}
                aria-current={active ? 'page' : undefined}
                className={`${rhythm.navigation} flex min-w-0 flex-col items-center justify-center gap-1 px-0.5 py-1 text-center text-[11px] [overflow-wrap:anywhere]`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
