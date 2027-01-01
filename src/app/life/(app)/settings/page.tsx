import { SectionBoard } from '@/components/life/SectionBoard';
import Link from 'next/link';
import rhythm from '@/components/life/rhythm.module.css';
import { requireLifePageUser } from '@/lib/life/auth';
import { dateInTimeZone } from '@/lib/life/domain/dates';
import { getOrCreateSettings } from '@/lib/life/services/settings';

export default async function LifeSettingsPage() {
  const { user, supabase } = await requireLifePageUser();
  const { settings } = await getOrCreateSettings(supabase, user.id);
  return (
    <div data-life-area="settings" className="mx-auto max-w-5xl space-y-4">
      <h1 className={rhythm.screenTitle}>Налаштування</h1>
      <SectionBoard
        lead={{icon:'settings',label:'Особистий простір',value:'Налаштувати день',hint:'Віджети та пріоритети',href:'/life/plans'}}
        first={{icon:'time',label:'Часовий пояс',value:settings.timezone}}
        second={{icon:'today',label:'Сьогодні',value:dateInTimeZone(settings.timezone).split('-').reverse().join('.')}}/>
      <div className="grid gap-4 md:grid-cols-2">
      <dl className={`${rhythm.panel} divide-y divide-[var(--life-separator)] text-sm`}>
        <div className="flex justify-between gap-4 py-3">
          <dt className="text-[#64748B]">Email</dt>
          <dd className="min-w-0 break-all text-right">{user.email}</dd>
        </div>
        <div className="flex justify-between gap-4 py-3">
          <dt className="text-[#64748B]">Тиждень починається</dt>
          <dd>{settings.week_starts_on}</dd>
        </div>
      </dl>
      <div className={rhythm.panel}>
        <h2 className={rhythm.sectionTitle}>Android-застосунок</h2>
        <p className="mt-1 text-xs text-[#64748B]">
          Встанови Life OS APK через QR-код або пряме завантаження.
        </p>
        <Link
          href="/life-app"
          className={`${rhythm.action} mt-3`}
        >
          Відкрити сторінку встановлення
        </Link>
      </div>
      </div>
    </div>
  );
}
