"use server";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "../supabase/admin";
import { requireRole } from "../utils/rbac";
import { storyFields, storyUpdate } from "../shop-reviews";
import type { ActionState } from "./types";

export async function saveReview(form: FormData): Promise<ActionState> {
  try {
    const { user } = await requireRole(["owner", "manager"]);
    const client = createAdminClient();
    const bucket = client.storage.from("shop_reviews");
    const input = Object.fromEntries(form);
    const action = input.action;
    if (action === "create") {
      const parsed = storyFields.safeParse(input);
      if (!parsed.success)
        return { success: false, error: parsed.error.issues[0].message };
      if (input.consent !== "on" || input.redacted !== "on")
        return {
          success: false,
          error: "Підтвердьте згоду й приховані особисті дані.",
        };
      const file = form.get("file");
      if (
        !(file instanceof File) ||
        !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
        file.size > 3 * 1024 * 1024 ||
        file.size === 0
      )
        return { success: false, error: "Виберіть JPG, PNG або WebP до 3 МБ." };
      const prepared = await sharp(Buffer.from(await file.arrayBuffer()), {
        limitInputPixels: 32000000,
      })
        .rotate()
        .resize({
          width: 1080,
          height: 1920,
          fit: "inside",
          withoutEnlargement: true,
        })
        .webp({ quality: 90 })
        .toBuffer({ resolveWithObject: true });
      if (prepared.info.width >= prepared.info.height)
        return {
          success: false,
          error: "Виберіть вертикальний скриншот сторіс.",
        };
      const id = randomUUID();
      const path = id + ".webp";
      const { error: uploadError } = await bucket.upload(path, prepared.data, {
        contentType: "image/webp",
        upsert: false,
        cacheControl: "0",
      });
      if (uploadError)
        return {
          success: false,
          error: "Фото не збережено. Перевірте приватне сховище.",
        };
      const { error } = await client.from("shop_review_stories").insert({
        ...parsed.data,
        source: parsed.data.source || null,
        id,
        consent: true,
        redacted: true,
        visible: false,
        created_by: user.id,
        updated_by: user.id,
      });
      if (error) {
        await bucket.remove([path]);
        return {
          success: false,
          error: "Не вдалося створити чернетку відгуку.",
        };
      }
    } else {
      const parsed = storyUpdate.safeParse(input);
      if (!parsed.success)
        return { success: false, error: parsed.error.issues[0].message };
      const { id, version, action: change, ...fields } = parsed.data;
      const now = new Date().toISOString();
      // Edits return to draft. Revocation and hiding must not depend on unsaved text changes.
      const patch =
        change === "revoke"
          ? { visible: false, consent: false, revoked_at: now }
          : change === "hide"
            ? { visible: false }
            : change === "publish"
              ? { visible: true }
              : { ...fields, source: fields.source || null, visible: false };
      const { data, error } = await client
        .from("shop_review_stories")
        .update({
          ...patch,
          version: version + 1,
          updated_at: now,
          updated_by: user.id,
        })
        .eq("id", id)
        .eq("version", version)
        .is("revoked_at", null)
        .select("id")
        .maybeSingle();
      if (error || !data)
        return {
          success: false,
          error: "Дані змінилися. Оновіть список і перевірте стан публікації.",
        };
    }
    revalidatePath("/shop", "layout");
    revalidatePath("/admin/storefront");
    return { success: true };
  } catch {
    return {
      success: false,
      error: "Не вдалося зберегти відгук. Перевірте права доступу й файл.",
    };
  }
}
