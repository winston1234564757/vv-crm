'use server';

import { redirect } from 'next/navigation';
import { createLifeServerClient } from '@/lib/life/supabase/server';

export async function logoutLifeAction() {
  const supabase = await createLifeServerClient();
  await supabase.auth.signOut();
  redirect('/life/login');
}
