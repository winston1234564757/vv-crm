import { NextResponse } from 'next/server';
import { errorResponse } from '@/lib/life/api/response';
import { requireLifeApiUser } from '@/lib/life/auth';
import { getOrCreateSettings } from '@/lib/life/services/settings';
import { buildWidgetSummary } from '@/lib/life/services/widget-summary';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const { supabase, user } = await requireLifeApiUser(request);
    const { settings } = await getOrCreateSettings(supabase, user.id);
    const data = await buildWidgetSummary(supabase, user.id, settings.timezone);
    return NextResponse.json(
      { data },
      {
        status: 200,
        headers: {
          'Cache-Control': 'private, no-store',
        },
      },
    );
  } catch (error) {
    return errorResponse(error);
  }
}
