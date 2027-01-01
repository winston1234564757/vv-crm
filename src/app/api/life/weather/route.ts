import { errorResponse, LifeApiError, ok } from '@/lib/life/api/response';
import { getLifePageAuth, requireLifeApiUser } from '@/lib/life/auth';
import { readStoredPlan, emptyPlan } from '@/lib/life/domain/plan';
import { fetchUkraineWeather } from '@/lib/life/services/weather';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const hasBearer = Boolean(request.headers.get('authorization')?.trim());
    const auth = hasBearer ? await requireLifeApiUser(request) : await getLifePageAuth();
    if (!auth) {
      throw new LifeApiError('UNAUTHENTICATED', 'Потрібна авторизація', 401);
    }
    const { user, supabase } = auth;
    const url = new URL(request.url);
    let city = url.searchParams.get('city')?.trim() ?? '';

    if (!city) {
      const { data } = await supabase
        .from('life_plans')
        .select('body,sleep_history')
        .eq('user_id', user.id)
        .maybeSingle();
      const { plan } = readStoredPlan(data?.body ?? emptyPlan, data?.sleep_history);
      city = plan.city ?? '';
    }

    const weather = await fetchUkraineWeather(city);
    const response = ok({ weather });
    response.headers.set('Cache-Control', 'private, max-age=300');
    return response;
  } catch (error) {
    return errorResponse(error);
  }
}
