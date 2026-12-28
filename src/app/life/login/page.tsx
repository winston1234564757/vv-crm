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
      <div className={`${rhythm.panel} w-full max-w-sm`}>
        <h1 className={rhythm.screenTitle}>Life OS</h1>
        <p className={`${rhythm.muted} mt-1 text-sm`}>Особистий планер задач, фінансів і боргів</p>
        <LifeLoginForm initialError={error ? ERROR_MESSAGES[error] ?? 'Не вдалося увійти' : undefined} />
      </div>
    </main>
  );
}
