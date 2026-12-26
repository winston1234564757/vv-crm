import { z } from "zod";

export const storyKinds = {
  purchase: "Покупка",
  repair: "Ремонт",
  trade: "Trade-In",
} as const;
export type StoryKind = keyof typeof storyKinds;
export type PublicStory = {
  id: string;
  category: StoryKind;
  alt: string;
  source: string | null;
};
export const storyId = z.string().uuid();
export const storyFields = z.object({
  category: z.enum(["purchase", "repair", "trade"]),
  alt: z
    .string()
    .trim()
    .min(5, "Опишіть зміст відгуку для тих, хто не бачить фото")
    .max(700),
  source: z
    .string()
    .trim()
    .max(180)
    .refine(
      (url) => !url || isInstagramStory(url),
      "Додайте пряме посилання на Instagram без параметрів або залиште поле порожнім",
    ),
  position: z.coerce.number().int().min(0).max(9999),
});
export const storyUpdate = storyFields.extend({
  id: storyId,
  version: z.coerce.number().int().nonnegative(),
  action: z.enum(["update", "publish", "hide", "revoke"]),
});
export function isInstagramStory(href: string) {
  return /^https:\/\/(?:www\.)?instagram\.com\/(?:[a-zA-Z0-9_.]{1,30}|(?:p|reel)\/[\w-]{1,80}|stories\/[\w.]{1,30}\/\d{1,25})\/?$/.test(
    href,
  );
}
export function publicStory(input: unknown): PublicStory | null {
  const valid = storyFields
    .omit({ position: true, source: true })
    .extend({
      id: storyId,
      source: z.string().nullable(),
      consent: z.literal(true),
      redacted: z.literal(true),
      visible: z.literal(true),
      revoked_at: z.null(),
    })
    .safeParse(input);
  if (!valid.success) return null;
  const { id, category, alt, source } = valid.data;
  return {
    id,
    category,
    alt,
    source: source && isInstagramStory(source) ? source : null,
  };
}
export function storyImage(id: string, preview = false) {
  return "/api/shop/review-image?id=" + id + (preview ? "&preview=1" : "");
}
