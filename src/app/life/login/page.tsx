import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getLifePageAuth } from '@/lib/life/auth';
import rhythm from '@/components/life/rhythm.module.css';
import { LifeLoginForm } from './LifeLoginForm';

export const metadata: Metadata = { title: 'Вхід' };

const ERROR_MESSAGES: Record<string, string> = {
  forbidden: 'Цей акаунт не має доступу до Life OS',
  config: 'Доступ не налаштовано: перевірте LIFE_OS_EMAIL і ключі Supabase',
};

export default async function LifeLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const auth = await getLifePageAuth().catch(() => null);
  if (auth) redirect('/life');
  const { error } = await searchParams;
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12">
      <div className="grid w-full max-w-sm gap-3">
        <div className="rounded-[18px] bg-[#e1f3ff] bg-[url('/life-os/town.webp')] bg-cover bg-center">
          <div className="rounded-[18px] bg-linear-to-r from-[#e1f3ff] via-[#e1f3ffe6] to-transparent px-6 py-8 text-[#102543]">
            <h1 className="text-3xl font-bold tracking-tight">Life OS</h1>
            <p className="mt-1 max-w-44 text-sm font-medium">Вхід до особистого простору</p>
          </div>
        </div>
        <div className={rhythm.panel}>
        <LifeLoginForm initialError={error ? ERROR_MESSAGES[error] ?? 'Не вдалося увійти' : undefined} />
        </div>
      </div>
    </main>
  );
}
