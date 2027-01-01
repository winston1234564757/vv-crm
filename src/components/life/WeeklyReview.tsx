import { SectionBoard } from '@/components/life/SectionBoard';
import Link from 'next/link';
import { requireLifePageUser } from '@/lib/life/auth';
import { dateInTimeZone } from '@/lib/life/domain/dates';
import {
  countCompletedHabitsForWeekByArea,
  habitStreakWindowStart,
} from '@/lib/life/domain/habits-elastic';
import { computeHabitsTodaySummary } from '@/lib/life/domain/today-view';
import { formatMinor } from '@/lib/life/domain/money';
import { initialRhythm, thisWeek } from '@/lib/life/domain/week';
import { areaNames } from '@/lib/life/domain/plan';
import { listHabitsWithLogs } from '@/lib/life/services/habits';
import { loadPlan } from '@/lib/life/services/plan';
import { Growth } from './Growth';
import { getOrCreateSettings } from '@/lib/life/services/settings';
import { listTasks } from '@/lib/life/services/tasks';
import { listProjects } from '@/lib/life/services/projects';
import { walletForDay } from '@/lib/life/services/overview';
import { loadReserves } from '@/lib/life/services/reserves';
import { nextActions } from '@/lib/life/domain/next-action';
import styles from './rhythm.module.css';

export async function WeeklyReview({analytics}:{analytics:boolean}) {
  const {user,supabase} = await requireLifePageUser();
  const {settings:{timezone}} = await getOrCreateSettings(supabase,user.id);
  const now=new Date();
  const date=dateInTimeZone(timezone,now);
  const [snapshot,projects,tasks,wallet,plan,habitsData] = await Promise.all([
    loadPlan(supabase,user.id,date,timezone),
    listProjects(supabase,user.id),
    listTasks(supabase,user.id),
    analytics ? walletForDay(supabase,user.id,date).catch(()=>null) : null,
    analytics ? loadReserves(supabase,user.id,date).catch(()=>null) : null,
    listHabitsWithLogs(supabase,user.id,habitStreakWindowStart(date),date).catch(()=>({habits:[],logs:[]})),
  ]);
  const habitsSummary = computeHabitsTodaySummary(habitsData.habits, habitsData.logs, date);
  const active = projects.filter(p=>!p.archived_at);
  const ready = nextActions(tasks.filter(t=>t.status==='todo'),new Set(projects.filter(p=>p.archived_at).map(p=>p.id)),now,timezone).ready;
  const week = snapshot.body.rhythm ?? initialRhythm;
  const completed = tasks.filter(t=>t.status==='done' && t.completed_at &&
    thisWeek([dateInTimeZone(timezone,new Date(t.completed_at))],date)>0);
  const blocks=thisWeek(week.sessions,date);
  const shifts=thisWeek(week.shifts,date);
  const money=(n?:number|null)=>n==null?'Немає даних':formatMinor(n);
  const finance=[
    ['Вільно до платежу',money(plan?.freeUntilNextMinor),'/life/finance'],
    ['Я винен',money(wallet?.owed),'/life/debts'],
    ['Доходи місяця',money(wallet?.income),'/life/finance'],
    ['Витрати місяця',money(wallet?.expense),'/life/finance'],
  ];
  return <div data-life-area={analytics?"finance":"plans"} className="mx-auto max-w-5xl space-y-5">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h1 className={styles.screenTitle}>{analytics?'Аналітика':'Мій прогрес'}</h1>
      <Link className={styles.action} data-variant="quiet" href={analytics?'/life/areas?view=compare':'/life/areas?view=history'}>
        {analytics?'Порівняти періоди':'Мій шлях'}
      </Link>
      <Link className={styles.action} data-variant="quiet" href={analytics?'/life/progress':'/life/analytics'}>
        {analytics?'Мій прогрес':'Аналітика'}</Link>
    </header>
    <SectionBoard
      lead={{icon:'plans',label:'Стратегічні блоки тижня',value:blocks+' із '+week.blocks,hint:'По '+week.minutes+' хв · План дня',
        progress:week.blocks?100*blocks/week.blocks:undefined,href:'/life'}}
      first={{icon:'done',label:'Виконано за тиждень',value:completed.length,href:'/life/tasks'}}
      second={{icon:'time',label:'Важкі зміни',value:shifts,hint:'Цього тижня'}}/>
    {!analytics&&snapshot.body.journal?.some(e=>e.kind==='win'&&!e.archived)&&<section className={styles.panel}>
      <h2 className={styles.sectionTitle}>Останні досягнення</h2>
      {snapshot.body.journal.filter(e=>e.kind==='win'&&!e.archived).sort((a,b)=>b.day.localeCompare(a.day)).slice(0,3).map(e=>
        <Link key={e.id} className="block py-3 hover:underline [overflow-wrap:anywhere]" href={'/life/areas?entry='+e.id}>{e.day.split('-').reverse().join('.')} · {e.title}</Link>)}
    </section>}
    {analytics && <section className={styles.panel}>
      <h2 className={styles.sectionTitle}>Фінанси · {date.split('-').reverse().join('.')}</h2>
      <div className="mt-4 grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
        {finance.map(([label,value,href])=><Link key={label} href={href} className="block hover:underline">
          <p className={styles.muted}>{label}</p>
          <strong className="block text-xl tabular-nums [overflow-wrap:anywhere]">{value}</strong>
        </Link>)}
      </div>
    </section>}
    {habitsSummary.total > 0 && <section className={styles.panel}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className={styles.sectionTitle}>Звички · {habitsSummary.doneToday}/{habitsSummary.total} сьогодні</h2>
        <Link className="text-sm font-medium text-[#141518] hover:underline" href="/life/habits">Відкрити звички →</Link>
      </div>
      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {habitsSummary.items.slice(0, 6).map((item) => (
          <div key={item.id} className="flex items-center justify-between gap-2 rounded-xl bg-[var(--life-surface-subtle)] px-3 py-2 text-sm">
            <span className="truncate font-medium text-[#141518]">{item.title}</span>
            <span className="shrink-0 text-xs text-[var(--life-text-muted)] tabular-nums">
              {item.weekCount}/{item.targetPerWeek} тиж. {item.streakCount > 0 ? `· ${item.streakCount} ${item.streakUnit === 'weeks' ? 'тиж.' : 'дн.'}` : ''}
            </span>
          </div>
        ))}
      </div>
    </section>}
    <Growth body={snapshot.body} revision={snapshot.revision} report={snapshot.report} date={date} analytics={analytics}/>
    {!analytics&&completed.length>0&&<section className={styles.panel}>
      <h2 className={styles.sectionTitle}>Завершені задачі тижня</h2>
      {completed.slice(0,5).map(task=>
        <Link className="block border-t border-[var(--life-separator)] py-3 hover:underline" key={task.id} href={'/life/tasks/'+task.id}>✓ {task.title}</Link>)}
    </section>}
    {snapshot.body.visions?.some(v=>v.priority) && <section className={styles.panel}>
      <h2 className={styles.sectionTitle}>Пріоритети й дії</h2>
      {snapshot.body.visions.filter(v=>v.priority).map(v=>{
        const goal=snapshot.body.items.find(i=>i.id===v.goalId);
        const count=completed.filter(t=>t.project_id&&goal?.projects.includes(t.project_id)).length;
        const marks=countCompletedHabitsForWeekByArea(habitsData.habits, habitsData.logs, date, v.area);
        return <div key={v.area} className="mt-3 border-t border-[var(--life-separator)] py-3">
          <Link href={'/life/habits?area='+v.area} className={styles.destination}>{areaNames[v.area]}</Link>
          <p>Відміток звичок · {marks}{goal?' · Завершено пов’язаних задач · '+count:''}</p>
          {!marks&&!count && <p>Цього тижня немає записаних дій за пріоритетом. Перевір повноту записів і навантаження.</p>}
          {v.reflection&&<p className={styles.muted}>{v.reflection}</p>}
        </div>;
      })}
      <Link className={styles.action} data-variant="quiet" href="/life/me">Переглянути пріоритети</Link>
    </section>}
    <section>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className={styles.sectionTitle}>Рух проєктів · {active.length}</h2>
        <Link className={styles.action} data-variant="quiet" href="/life/plans">Цілі й проєкти</Link>
      </div>
      {active.length>3 && <p className={styles.muted}>На старті спробуй зосередитися на трьох проєктах. Решта залишаються доступними.</p>}
      {!active.length && <p className={styles.muted}>Активних проєктів поки немає.</p>}
      {active.map(p=>{
        const rows=tasks.filter(t=>t.project_id===p.id && t.status!=='cancelled');
        const last=Math.max(Date.parse(p.updated_at),...rows.map(t=>Date.parse(t.updated_at)));
        const idle=now.getTime()-last>=7*86400000;
        const next=ready.find(item=>item.task.project_id===p.id)?.task;
        const done=rows.filter(t=>t.status==='done').length;
        return <article key={p.id} className="mt-3 grid gap-2 border-t border-[var(--life-separator)] py-4 sm:grid-cols-2">
          <div>
            <h3 className="font-semibold">{p.name}</h3>
            <p className={styles.muted}>{rows.length?'Готово · '+done+' з '+rows.length:'Поки без задач'}{idle?' · Тиждень без змін':''}</p>
          </div>
          <Link className={styles.destination}
            href={next?'/life/tasks/'+next.id:'/life/plans#project-'+p.id}>
            {next?'Наступна дія · '+next.title:'Визначити наступну дію'}
          </Link>
        </article>;
      })}
    </section>
  </div>;
}
