import { isDiagnosticExport } from "./shop-media";
import { z } from "zod";

export const conditionParts = {
  screen: "Екран",
  body: "Корпус",
  frame: "Рамка",
  cameras: "Камери",
  battery: "Акумулятор",
  other: "Інше",
} as const;

export const conditionStates = {
  intact: "Без зауважень",
  wear: "Сліди використання",
  issue: "Є недолік",
  replaced: "Замінено",
} as const;

const entry = z.object({
  part: z.enum(["screen", "body", "frame", "cameras", "battery", "other"]),
  state: z.enum(["intact", "wear", "issue", "replaced"]),
  note: z.string().trim().max(300),
  photos: z.array(z.string().url().max(2048)).max(8),
}).strict().refine(row => row.state === "intact" || row.note.length > 0);
const list = z.array(entry).max(12);
export type DeviceFinding = z.infer<typeof entry>;

export function isConditionPhoto(url: string) {
  return /^https:\/\//i.test(url) && !isDiagnosticExport(url);
}

// Use the current device's published gallery as the only source of media.
// Never forward arbitrary JSON, internal notes, or stale URLs to the storefront.
export function readDeviceFindings(raw: unknown, gallery: readonly string[]): DeviceFinding[] {
  if (!Array.isArray(raw)) return [];
  const permitted = new Set(gallery.filter(isConditionPhoto));
  return raw.slice(0, 12).flatMap(value => {
    const parsed = entry.safeParse(value);
    if (!parsed.success) return [];
    return [{
      ...parsed.data,
      photos: [...new Set(parsed.data.photos)].filter(url => permitted.has(url)),
    }];
  });
}

// An old client omitting the field must not clear an existing inspection.
export function parseDeviceFindings(form: FormData, gallery: readonly string[]) {
  const value = form.get("public_condition");
  if (value === null) return undefined;
  if (typeof value !== "string" || value.length > 65536) {
    throw new Error("Завеликий опис стану пристрою. Скоротіть текст або кількість фото.");
  }
  let raw: unknown;
  try {
    raw = JSON.parse(value);
  } catch {
    throw new Error("Не вдалося прочитати стан пристрою. Перевірте записи.");
  }
  const parsed = list.safeParse(raw);
  if (!parsed.success) {
    throw new Error("Перевірте оцінки вузлів і додайте опис до кожного зауваження.");
  }
  const permitted = new Set(gallery.filter(isConditionPhoto));
  if (parsed.data.some(row => row.photos.some(url => !permitted.has(url)))) {
    throw new Error("Виберіть фото недоліку з галереї цього пристрою.");
  }
  return parsed.data.length ? readDeviceFindings(parsed.data, gallery) : null;
}
