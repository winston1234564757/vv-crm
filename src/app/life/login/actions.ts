'use server';

import { redirect } from 'next/navigation';
import { isLifeEmailAllowed } from '@/lib/life/config';
import { createLifeServerClient, type LifeSupabase } from '@/lib/life/supabase/server';
import { loginSchema } from '@/lib/life/validation/auth';

export type LoginState = { error?: string };

export async function loginLifeAction(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const parsed = loginSchema.safeParse({
    email: formData.get('email') ?? '',
    password: formData.get('password') ?? '',
  });
  if (!parsed.success) return { error: 'Вкажіть коректний email і пароль' };

  const email = parsed.data.email.trim().toLowerCase();
  if (!isLifeEmailAllowed(email)) return { error: 'Цей акаунт не має доступу до Life OS' };

  let supabase: LifeSupabase;
  try {
    supabase = await createLifeServerClient();
  } catch {
    return { error: 'Сервер не налаштований: відсутні ключі Supabase' };
  }

  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password: parsed.data.password,
  });
  if (error || !data.user) return { error: 'Неправильний email або пароль' };
  if (!isLifeEmailAllowed(data.user.email)) {
    await supabase.auth.signOut();
    return { error: 'Цей акаунт не має доступу до Life OS' };
  }
  redirect('/life');
}
