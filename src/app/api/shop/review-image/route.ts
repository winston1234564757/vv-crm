import type { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { storyId } from "@/lib/shop-reviews";
import { requireRole } from "@/lib/utils/rbac";

export async function GET(request: NextRequest) {
  const headers = {
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  };
  const unavailable = () => new Response(null, { status: 404, headers });
  const id = storyId.safeParse(request.nextUrl.searchParams.get("id"));
  if (!id.success) return unavailable();
  try {
    const preview = request.nextUrl.searchParams.get("preview") === "1";
    if (preview) await requireRole(["owner", "manager"]);
    const admin = createAdminClient();
    let query = admin
      .from("shop_review_stories")
      .select("id")
      .eq("id", id.data)
      .eq("consent", true)
      .eq("redacted", true)
      .is("revoked_at", null);
    if (!preview) query = query.eq("visible", true);
    const { data: row, error } = await query.maybeSingle();
    if (!row || error) return unavailable();
    const { data } = await admin.storage
      .from("shop_reviews")
      .download(id.data + ".webp");
    return data
      ? new Response(data, {
          headers: { ...headers, "Content-Type": "image/webp" },
        })
      : unavailable();
  } catch {
    return unavailable();
  }
}
