import { requireLifePageUser } from '@/lib/life/auth';
import { dateInTimeZone } from '@/lib/life/domain/dates';
import { getOrCreateSettings } from '@/lib/life/services/settings';

export default async function LifeTodayPage() {
  const { user, supabase } = await requireLifePageUser();
  const { settings } = await getOrCreateSettings(supabase, user.id);
  const today = dateInTimeZone(settings.timezone);
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header>
        <p className="text-sm text-[#64748B]">Сьогодні</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight md:text-3xl">{today}</h1>
        <p className="mt-2 text-sm text-[#475569]">Часовий пояс профілю: {settings.timezone}</p>
      </header>
      <section className="grid gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-[#DDE4F0] bg-white p-5 md:col-span-2">
          <h2 className="text-base font-semibold">Фундацію готово (M0)</h2>
          <p className="mt-2 text-sm leading-6 text-[#475569]">
            Каркас веб- і Android-застосунку працює. Наступні віхи додадуть сюди задачі (M1), фінанси (M2–M3) та борги (M4).
          </p>
          <div className="mt-4 flex flex-wrap gap-2 text-xs text-[#475569]">
            <span className="rounded-full bg-[#EEF3FF] px-2.5 py-1 text-[#1338BE]">Задачі — M1</span>
            <span className="rounded-full bg-[#EEF3FF] px-2.5 py-1 text-[#1338BE]">Фінанси — M2–M3</span>
            <span className="rounded-full bg-[#EEF3FF] px-2.5 py-1 text-[#1338BE]">Борги — M4</span>
          </div>
        </div>
        <div className="rounded-2xl border border-[#DDE4F0] bg-white p-5">
          <h2 className="text-base font-semibold">Акаунт</h2>
          <p className="mt-2 truncate text-sm text-[#475569]" title={user.email ?? ''}>{user.email}</p>
        </div>
      </section>
    </div>
  );
}
