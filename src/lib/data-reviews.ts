import { cache } from "react";
import { createAdminClient } from "./supabase/admin";
import { publicStory, type PublicStory } from "./shop-reviews";
import { requireRole } from "./utils/rbac";
import type { Database } from "@/types/database";

export type ReviewRow =
  Database["public"]["Tables"]["shop_review_stories"]["Row"];
export const getPublishedReviews = cache(async (): Promise<PublicStory[]> => {
  const { data, error } = await createAdminClient()
    .from("shop_review_stories")
    .select("id,category,alt,source,visible,consent,redacted,revoked_at")
    .eq("visible", true)
    .eq("consent", true)
    .eq("redacted", true)
    .is("revoked_at", null)
    .order("position")
    .order("created_at", { ascending: false });
  if (error) return [];
  return (data ?? []).flatMap((row) => {
    const item = publicStory(row);
    return item ? [item] : [];
  });
});
export async function getStaffReviews(): Promise<ReviewRow[] | null> {
  await requireRole(["owner", "manager"]);
  const { data, error } = await createAdminClient()
    .from("shop_review_stories")
    .select("*")
    .order("position")
    .order("created_at", { ascending: false });
  if (error?.code === "42P01" || error?.code === "PGRST205") return null;
  if (error) throw error;
  return data ?? [];
}
