import Link from 'next/link';
import { ArrowUpRight, CalendarDays, CheckCheck, CircleDollarSign, Clock3, Flag, FolderOpen,
  HeartPulse, Inbox, ListChecks, NotebookPen, Search, Settings, Sparkles, Target, TrendingUp, Wallet } from 'lucide-react';
import type { ReactNode } from 'react';
import s from './section-board.module.css';

const icons = { tasks: ListChecks, plans: Flag, progress: Sparkles, analytics: TrendingUp,
  finance: Wallet, debts: CircleDollarSign, me: Target, habits: HeartPulse, areas: FolderOpen,
  inbox: Inbox, notes: NotebookPen, search: Search, settings: Settings, today: CalendarDays,
  time: Clock3, done: CheckCheck };

type Tile = {
  icon: keyof typeof icons;
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  href?: string;
  onClick?: () => void;
  progress?: number;
};

function Card({ tile, lead = false }: { tile: Tile; lead?: boolean }) {
  const Icon = icons[tile.icon];
  const content = <>
    <span className={s.caption}><Icon size={18} aria-hidden/>{tile.label}
      {(tile.href || tile.onClick) && <ArrowUpRight size={17} aria-hidden/>}</span>
    <span className={s.value}>{tile.value}</span>
    {tile.hint && <span className={s.hint}>{tile.hint}</span>}
    {tile.progress != null && <span className={s.track} aria-hidden><i style={{width: Math.min(100, Math.max(0,tile.progress))+'%'}}/></span>}
  </>;
  const className = lead ? s.lead : s.tile;
  if (tile.href) return <Link className={className} href={tile.href}>{content}</Link>;
  if (tile.onClick) return <button className={className} type="button" onClick={tile.onClick}>{content}</button>;
  return <div className={className}>{content}</div>;
}

export function SectionBoard({lead, first, second}: {lead: Tile; first: Tile; second: Tile}) {
  return <div className={s.board} data-section-board="">
    <div className={s.grid}>
      <Card tile={lead} lead/>
      <Card tile={first}/>
      <Card tile={second}/>
    </div>
  </div>;
}
