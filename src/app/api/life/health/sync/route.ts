import { z } from 'zod';
import { errorResponse, ok } from '@/lib/life/api/response';
import { requireLifeApiUser } from '@/lib/life/auth';
import { dateInTimeZone } from '@/lib/life/domain/dates';
import { addDaysIso } from '@/lib/life/domain/recurrence';
import {
  listMeasurements,
  measurementUpsertSchema,
  upsertMeasurement,
} from '@/lib/life/services/areas';
import { getOrCreateSettings } from '@/lib/life/services/settings';

export const dynamic = 'force-dynamic';

const healthSyncRecordSchema = measurementUpsertSchema
  .omit({ source: true, sleep_minutes: true })
  .extend({
    sleep_minutes: z
      .number()
      .int()
      .min(0)
      .max(1440)
      .nullable()
      .optional()
      .transform((v) => (v === 0 ? undefined : v)),
  });

const healthSyncBatchSchema = z.object({
  records: z
    .array(healthSyncRecordSchema)
    .min(1, 'Передай хоча б один запис')
    .max(31, 'Максимум 31 день за один запит'),
});

/** GET /api/life/health/sync — returns latest 30d measurements & Health Connect sync status. */
export async function GET(request: Request) {
  try {
    const { supabase, user } = await requireLifeApiUser(request);
    const { settings } = await getOrCreateSettings(supabase, user.id);
    const today = dateInTimeZone(settings.timezone);
    const measurements = await listMeasurements(supabase, user.id, addDaysIso(today, -30), today);
    const hcRows = measurements.filter((m) => m.source === 'health_connect');
    const lastSyncedAt = hcRows.reduce<string | null>((latest, row) => {
      const stamp = row.synced_at ?? row.updated_at;
      if (!stamp) return latest;
      return !latest || stamp > latest ? stamp : latest;
    }, null);
    return ok({
      connected: hcRows.length > 0,
      lastSyncedAt,
      count: measurements.length,
      measurements,
    });
  } catch (error) {
    return errorResponse(error);
  }
}

/** POST /api/life/health/sync — idempotent upsert of Mi Fitness / Health Connect telemetry. */
export async function POST(request: Request) {
  try {
    const { supabase, user } = await requireLifeApiUser(request);
    const body = await request.json().catch(() => ({}));
    const { records } = healthSyncBatchSchema.parse(body);
    const now = new Date().toISOString();
    const saved = [];
    for (const rec of records) {
      const row = await upsertMeasurement(supabase, user.id, {
        ...rec,
        source: 'health_connect',
        synced_at: rec.synced_at ?? now,
      });
      saved.push(row);
    }
    return ok({ synced: saved.length, lastSyncedAt: now, measurements: saved }, 200);
  } catch (error) {
    return errorResponse(error);
  }
}
