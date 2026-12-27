'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { CircleDollarSign, House, Flag, ListTodo, Settings, Wallet } from 'lucide-react';
import { logoutLifeAction } from '@/app/life/actions';

const NAV = [
  { href: '/life', label: 'Сьогодні', icon: House },
  { href: '/life/tasks', label: 'Задачі', icon: ListTodo },
  { href: '/life/plans', label: 'Плани', icon: Flag },
  { href: '/life/finance', label: 'Фінанси', icon: Wallet },
  { href: '/life/debts', label: 'Борги', icon: CircleDollarSign },
];

type Props = { email: string; timezone: string; children: React.ReactNode };

export function LifeShell({ email, timezone, children }: Props) {
  const pathname = usePathname();
  const isActive = (href: string) =>
    href === '/life' ? pathname === '/life' : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <div className="min-h-screen md:flex">
      <aside className="hidden w-64 shrink-0 flex-col border-r border-[#DDE4F0] bg-white px-4 py-6 md:flex">
        <div className="px-2">
          <div className="text-lg font-semibold tracking-tight">Life OS</div>
          <div className="mt-0.5 text-xs text-[#64748B]">Планер · фінанси · борги</div>
        </div>
        <nav className="mt-8 flex flex-1 flex-col gap-1" aria-label="Основна навігація">
          {NAV.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                  active ? 'bg-[#EEF3FF] text-[#1338BE]' : 'text-[#475569] hover:bg-[#F6F8FC]'
                }`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="mt-4 space-y-1 border-t border-[#DDE4F0] pt-4">
          <Link
            href="/life/settings"
            className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium ${
              isActive('/life/settings') ? 'bg-[#EEF3FF] text-[#1338BE]' : 'text-[#475569] hover:bg-[#F6F8FC]'
            }`}
          >
            <Settings className="h-5 w-5" aria-hidden="true" />
            Налаштування
          </Link>
          <form action={logoutLifeAction}>
            <button
              type="submit"
              className="w-full rounded-xl px-3 py-2.5 text-left text-sm font-medium text-[#475569] hover:bg-[#F6F8FC]"
            >
              Вийти
            </button>
          </form>
          <div className="px-3 pt-2 text-xs text-[#64748B]">
            <div className="truncate" title={email}>{email}</div>
            <div>Часовий пояс: {timezone}</div>
          </div>
        </div>
      </aside>

      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        {pathname!=='/life'&&<header className="flex items-center justify-between border-b border-[#DDE4F0] bg-white px-4 py-3 md:hidden">
          <Link href="/life" className="text-base font-semibold">Life OS</Link>
          <Link
            href="/life/settings"
            aria-label="Налаштування"
            className="rounded-lg p-2 text-[#475569] hover:bg-[#F6F8FC]"
          >
            <Settings className="h-5 w-5" aria-hidden="true" />
          </Link>
        </header>}
        <main className="flex-1 px-4 py-6 pb-24 md:px-8 md:pb-8">{children}</main>
        <nav
          className="fixed inset-x-0 bottom-0 grid grid-cols-5 border-t border-[#DDE4F0] bg-white md:hidden"
          aria-label="Нижня навігація"
        >
          {NAV.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex min-h-14 flex-col items-center justify-center gap-1 text-[11px] font-medium ${
                  active ? 'text-[#1338BE]' : 'text-[#64748B]'
                }`}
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
