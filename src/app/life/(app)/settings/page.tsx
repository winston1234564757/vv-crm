import Link from 'next/link';
import { requireLifePageUser } from '@/lib/life/auth';
import { dateInTimeZone } from '@/lib/life/domain/dates';
import { getOrCreateSettings } from '@/lib/life/services/settings';

export default async function LifeSettingsPage() {
  const { user, supabase } = await requireLifePageUser();
  const { settings } = await getOrCreateSettings(supabase, user.id);
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">Налаштування</h1>
      <dl className="divide-y divide-[#DDE4F0] rounded-2xl border border-[#DDE4F0] bg-white px-5 text-sm">
        <div className="flex justify-between gap-4 py-3">
          <dt className="text-[#64748B]">Email</dt>
          <dd className="truncate">{user.email}</dd>
        </div>
        <div className="flex justify-between gap-4 py-3">
          <dt className="text-[#64748B]">Часовий пояс</dt>
          <dd>{settings.timezone}</dd>
        </div>
        <div className="flex justify-between gap-4 py-3">
          <dt className="text-[#64748B]">Сьогодні</dt>
          <dd>{dateInTimeZone(settings.timezone)}</dd>
        </div>
        <div className="flex justify-between gap-4 py-3">
          <dt className="text-[#64748B]">Тиждень починається</dt>
          <dd>{settings.week_starts_on}</dd>
        </div>
      </dl>
      <div className="rounded-2xl border border-[#DDE4F0] bg-white p-5">
        <h2 className="text-sm font-semibold text-[#0B1220]">Android-застосунок</h2>
        <p className="mt-1 text-xs text-[#64748B]">
          Встановіть Life OS APK через QR-код або пряме завантаження.
        </p>
        <Link
          href="/life-app"
          className="mt-3 inline-flex items-center rounded-xl bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#1E293B]"
        >
          Відкрити сторінку встановлення (/life-app)
        </Link>
      </div>
      <p className="text-xs text-[#64748B]">
        Редагування налаштувань, експорт і зміна пароля — поза Фазою 1 (див. спеку).
      </p>
    </div>
  );
}
