import { errorResponse, ok } from '@/lib/life/api/response';
import { requireLifeApiUser } from '@/lib/life/auth';
import { dateInTimeZone } from '@/lib/life/domain/dates';
import { getOrCreateSettings } from '@/lib/life/services/settings';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const { supabase, user } = await requireLifeApiUser(request);
    const { settings, systemCategories } = await getOrCreateSettings(supabase, user.id);
    const [accountsResult, categoriesResult, projectsResult] = await Promise.all([
      supabase
        .from('life_accounts')
        .select('id, name, type, opening_balance_minor, color, sort_order')
        .eq('user_id', user.id)
        .is('deleted_at', null)
        .is('archived_at', null)
        .order('sort_order', { ascending: true }),
      supabase
        .from('life_categories')
        .select('id, name, kind, color, is_system, sort_order')
        .eq('user_id', user.id)
        .is('deleted_at', null)
        .is('archived_at', null)
        .order('sort_order', { ascending: true }),
      supabase
        .from('life_projects')
        .select('id, name, color, sort_order')
        .eq('user_id', user.id)
        .is('deleted_at', null)
        .is('archived_at', null)
        .order('sort_order', { ascending: true }),
    ]);
    if (accountsResult.error) throw accountsResult.error;
    if (categoriesResult.error) throw categoriesResult.error;
    if (projectsResult.error) throw projectsResult.error;
    return ok({
      settings: {
        timezone: settings.timezone,
        week_starts_on: settings.week_starts_on,
        today: dateInTimeZone(settings.timezone),
      },
      accounts: accountsResult.data ?? [],
      categories: categoriesResult.data ?? [],
      projects: projectsResult.data ?? [],
      system_categories: systemCategories,
    });
  } catch (error) {
    return errorResponse(error);
  }
}
