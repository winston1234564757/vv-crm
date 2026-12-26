"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/utils/rbac";
import { createClient } from "@/lib/supabase/server";

const change = z.object({
  p_id: z.string().uuid(),
  p_revision: z.number().int().nonnegative(),
  p_status: z.string().min(1).max(40),
  p_price: z.number().nonnegative(),
  p_contact: z.string().max(16),
  p_part: z.string().trim().max(100),
  p_channel: z.enum(["", "phone", "messenger"]),
  p_received: z.boolean(),
});

export async function saveRepairFollowup(input: unknown) {
  const parsed = change.safeParse(input);
  if (!parsed.success)
    return { error: "Перевірте дату, суму та назву деталі." };
  try {
    await requireRole(["owner", "manager", "technician"]);
    const db = await createClient();
    const { error } = await db.rpc("save_repair_followup", parsed.data);
    if (error) {
      if (error.message === "stale" || error.message === "closed")
        return {
          error:
            "Ремонт уже змінився. Оновіть дані та звірте ціну перед збереженням.",
          stale: true,
        };
      if (error.message === "date" || error.code.startsWith("22"))
        return { error: "Вкажіть майбутню дату й час за Києвом." };
      return { error: "Не вдалося зберегти. Звірте етап ремонту та суму." };
    }
    revalidatePath("/admin/repairs");
    return { error: null };
  } catch {
    return {
      error: "Не вдалося оновити ремонт. Перевірте доступ і повторіть спробу.",
    };
  }
}
