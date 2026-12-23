import { errorResponse, ok } from '@/lib/life/api/response';
import { requireLifeApiUser } from '@/lib/life/auth';
import { dateInTimeZone } from '@/lib/life/domain/dates';
import { getOrCreateSettings } from '@/lib/life/services/settings';
import { todayQuerySchema } from '@/lib/life/validation/auth';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const { supabase, user } = await requireLifeApiUser(request);
    const url = new URL(request.url);
    const query = todayQuerySchema.parse({
      date: url.searchParams.get('date') ?? undefined,
    });
    const { settings } = await getOrCreateSettings(supabase, user.id);
    const date = query.date ?? dateInTimeZone(settings.timezone);
    // Task domains (tasks_due, finance_summary, ...) are filled in M1–M4.
    return ok({
      date,
      tasks_due: [],
      tasks_overdue: [],
      tasks_no_date: [],
      time_blocks: [],
      finance_summary: null,
      recurring_due: [],
      debts_upcoming: [],
      net_worth_summary: null,
    });
  } catch (error) {
    return errorResponse(error);
  }
}
