import { createClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { enforceRateLimit, getClientIp } from "@/lib/client-passport";
import { checkDiagnosticsAccess, DIAG_WRITE_ROLES } from "@/lib/diagnostics-auth";
import { createAdminClient } from "@/lib/supabase/admin";

const loginSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(1024),
});

export async function POST(request: NextRequest) {
  const body = loginSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    return NextResponse.json({ error: "Вкажіть робочу електронну пошту та пароль." }, { status: 400 });
  }

  const admin = createAdminClient();
  const allowed = await enforceRateLimit(admin, `diag_login:${getClientIp(request)}`, 10, 60);
  if (!allowed) {
    return NextResponse.json({ error: "Забагато спроб входу. Спробуйте за хвилину." }, { status: 429 });
  }

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } }
  );
  const { data, error } = await supabase.auth.signInWithPassword(body.data);
  if (error || !data.session) {
    return NextResponse.json({ error: "Перевірте пошту й пароль." }, { status: 401 });
  }

  const token = data.session.access_token;
  const access = await checkDiagnosticsAccess(
    new Request(request.url, { headers: { Authorization: `Bearer ${token}` } }),
    DIAG_WRITE_ROLES
  );
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status });

  return NextResponse.json(
    { access_token: token, role: access.role },
    { headers: { "Cache-Control": "no-store" } }
  );
}
