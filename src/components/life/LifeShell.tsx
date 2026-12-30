'use client';

import { useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { CircleDollarSign, House, Flag, ListTodo, Settings, Wallet, Plus, Menu, X, ChartNoAxesCombined, Trophy, UserRound, CalendarCheck } from 'lucide-react';
import { useViewChoice } from './useViewChoice';
import { Inbox, NotebookPen, Search, LayoutGrid } from 'lucide-react';
import { logoutLifeAction } from '@/app/life/actions';
import rhythm from './rhythm.module.css';

const NAV = [
  { href: '/life', label: 'Сьогодні', icon: House, area: 'today' },
  { href: '/life/tasks', label: 'Задачі', icon: ListTodo, area: 'tasks' },
  { href: '/life/plans', label: 'Цілі й проєкти', icon: Flag, area: 'plans' },
  { href: '/life/finance', label: 'Фінанси', icon: Wallet, area: 'finance' },
  { href: '/life/progress', label: 'Мій прогрес', icon: Trophy, area: 'progress' },
  { href: '/life/analytics', label: 'Аналітика', icon: ChartNoAxesCombined, area: 'analytics' },
  { href: '/life/areas', label: 'Сфери', icon: LayoutGrid, area: 'areas' },
  { href: '/life/inbox', label: 'Вхідні', icon: Inbox, area: 'inbox' },
  { href: '/life/notes', label: 'Нотатки', icon: NotebookPen, area: 'notes' },
  { href: '/life/search', label: 'Пошук', icon: Search, area: 'search' },
  { href: '/life/debts', label: 'Борги', icon: CircleDollarSign, area: 'debts' },
  { href: '/life/habits', label: 'Звички', icon: CalendarCheck, area: 'habits' },
  { href: '/life/me', label: 'Я', icon: UserRound, area: 'me' },
];
const choices = [...NAV,{area:'add',label:'Додати',icon:Plus,href:''},{area:'more',label:'Більше',icon:Menu,href:''}];
const defaults = ['today','tasks','add','finance','more'];

const shortcutKey = 'life.navigation.shortcut';
function readShortcut() {
  try { return localStorage.getItem(shortcutKey) ?? 'tasks'; } catch { return 'tasks'; }
}
function subscribeShortcut(fn: () => void) {
  window.addEventListener('storage', fn);
  return () => window.removeEventListener('storage', fn);
}

type Props = { email: string; timezone: string; children: React.ReactNode; purchases?: {href:string;label:string}[] };

export function LifeShell({ email, timezone, children, purchases=[] }: Props) {
  const pathname = usePathname();
  const menu = useRef<HTMLDialogElement>(null);
  const [quick, setQuick] = useState(true);
  const stored = useSyncExternalStore(subscribeShortcut, readShortcut, () => 'tasks');
  const [localShortcut, setShortcut] = useState('');
  const [pin,setPin]=useViewChoice('debts.pin',['show','hide'] as const);
  const raw=(localShortcut||stored).split(',');
  const slots=raw.length===5 && new Set(raw).size===5 && raw.every(id=>choices.some(n=>n.area===id)) ? raw :
    defaults.map((id,i)=>i===1&&['plans','debts','progress','analytics'].includes(raw[0])?raw[0]:id);
  const mobileItems=slots.map(id=>choices.find(n=>n.area===id)!);
  function setSlots(next:string[]) {
    const value=next.join(',');
    setShortcut(value);
    try {localStorage.setItem(shortcutKey,value);} catch { /* Session only. */ }
  }
  function assign(i:number,id:string) {
    const next=[...slots];
    const other=next.indexOf(id);
    if(other>=0)next[other]=next[i];
    next[i]=id;
    setSlots(next);
  }
  function showMenu(add: boolean) {
    setQuick(add);
    menu.current?.showModal();
  }
  const isActive = (href: string) =>
    href === '/life' ? pathname === '/life' : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <div className="min-h-screen md:flex">
      <aside className="sticky top-0 hidden h-dvh w-52 shrink-0 flex-col overflow-y-auto border-r border-[var(--life-separator)] bg-[var(--life-surface)] px-4 py-6 md:flex lg:w-56">
        <div className="px-2">
          <div className="text-lg font-semibold tracking-tight">Life OS</div>
        </div>
        <button type="button" className={`${rhythm.action} mt-6`} onClick={() => showMenu(true)}><Plus size={18} /> Додати</button>
        <nav className="mt-4 flex flex-1 flex-col gap-1" aria-label="Основна навігація">
          {[NAV.find(n=>n.area==='search')!,...NAV.filter(n=>n.area!=='search'&&(n.area!=='debts'||pin==='show'))].map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                data-life-area={item.area}
                aria-current={active ? 'page' : undefined}
                className={`${rhythm.navigation} flex items-center gap-3 px-3 text-sm ${item.area==='areas'?'mt-2 border-t border-[var(--life-separator)]':''}`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="mt-4 space-y-1 border-t border-[var(--life-separator)] pt-4">
          <button type="button" className="min-h-11 px-3 text-sm hover:underline" onClick={()=>setPin(pin==='show'?'hide':'show')}>
            {pin==='show'?'Відкріпити «Борги»':'Закріпити «Борги»'}
          </button>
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
        {(pathname!=='/life'||!slots.includes('more'))&&<header className="flex items-center justify-between border-b border-[var(--life-separator)] bg-[var(--life-surface)] px-4 py-2 md:hidden">
          <Link href="/life" className={`${rhythm.navigation} inline-flex items-center px-2 text-base`}>Life OS</Link>
          {!slots.includes('more')&&<button type="button" className="flex min-h-12 items-center gap-2" onClick={()=>showMenu(false)}><Menu size={18}/>Більше</button>}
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
          {mobileItems.map((item) => {
            const Icon = item.icon;
            if (!item.href) return <button type="button" key={item.area}
              className={`${rhythm.navigation} flex min-w-0 flex-col items-center justify-center gap-1 text-[11px]`}
              onClick={() => showMenu(item.area === 'add')}>
              <Icon className="size-5" aria-hidden="true" />{item.label}
            </button>;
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
                {item.area === 'plans' ? 'Проєкти' : item.area==='progress'?'Прогрес':item.label}
              </Link>
            );
          })}
        </nav>
        <dialog ref={menu} aria-labelledby="life-menu-heading"
          className="fixed inset-x-0 top-auto bottom-0 mx-auto max-h-[90dvh] w-full max-w-sm rounded-t-3xl bg-[var(--life-surface)] p-5 pb-8 text-[var(--life-text)] backdrop:bg-slate-950/35 md:inset-y-0 md:my-auto md:rounded-3xl">
          <div className="mb-2 flex items-center justify-between">
            <h2 className={rhythm.sectionTitle} id="life-menu-heading">{quick ? 'Додати' : 'Більше'}</h2>
            <button type="button" aria-label="Закрити" className="grid size-12 place-items-center" onClick={() => menu.current?.close()}><X size={20}/></button>
          </div>
          {quick ? [
            ['/life/finance#expense', 'Витрата'], ['/life/finance#income', 'Дохід'], ['/life/tasks#task-composer-title', 'Задача'],
            ['/life/inbox?add=thought', 'Думка'], ['/life/areas?area=personal&add=diary','Запис у щоденнику'],
            ...purchases.map(item=>[item.href,item.label]),
          ].map(([href, label]) => <a key={href} href={href} className="flex min-h-12 items-center border-t border-[var(--life-separator)]" onClick={() => menu.current?.close()}>{label}</a>)
          : <>
            <button type="button" className={rhythm.action} onClick={()=>setQuick(true)}>Додати</button>
            {[...NAV.filter(n=>!slots.includes(n.area)), {href:'/life/settings',label:'Налаштування'}].map(item =>
              <Link key={item.href} href={item.href} onClick={() => menu.current?.close()} className="flex min-h-12 items-center border-t border-[var(--life-separator)]">{item.label}</Link>)}
            <details><summary className="cursor-pointer py-4 font-semibold">Нижня панель</summary>
              {slots.map((id,i)=><label key={i} className="mb-2 grid grid-cols-[5rem_1fr] items-center gap-2 text-sm">Кнопка {i+1}
                <select className={rhythm.field} value={id} onChange={e=>assign(i,e.target.value)}>
                  {choices.map(n=><option key={n.area} value={n.area}>{n.label}</option>)}
                </select>
              </label>)}
              <button type="button" className={rhythm.action} data-variant="quiet" onClick={()=>setSlots(defaults)}>Початковий порядок</button>
            </details>
          </>}
        </dialog>
      </div>
    </div>
  );
}
