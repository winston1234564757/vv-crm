import { z } from "zod";

export const equipment = {
  phone: "Смартфон",
  tablet: "Планшет",
  laptop: "Ноутбук",
} as const;
export const operations = {
  exchange: "Trade-In",
  buyout: "Викуп",
  unknown: "Уточнити",
} as const;
export const screenStates = {
  intact: "Цілий",
  scratched: "Подряпини",
  broken: "Розбитий",
  faulty: "Не працює",
};
export const functionStates = {
  working: "Працює",
  issues: "Є несправності",
  offline: "Не вмикається",
};
export const repairStates = {
  never: "Не ремонтували",
  repaired: "Був ремонт",
  unknown: "Не знаю",
};
export const handoverStates = {
  eligible: "Без слідів вологи, здаю пристрій цілком",
  wet: "Потрапляла волога",
  parts: "Здаю на запчастини",
};
export type Equipment = keyof typeof equipment;
export type Operation = keyof typeof operations;
const laptopSpec = z.string().trim().max(64).optional();
const laptopSchema = z
  .object({
    processor: laptopSpec,
    ram: laptopSpec,
    graphics: laptopSpec,
    display: laptopSpec,
    runtime: laptopSpec,
    inputs: laptopSpec,
  })
  .strict();

export const assessmentSchema = z
  .object({
    category: z.enum(["phone", "tablet", "laptop"]),
    year: z.number().int(),
    laptop: laptopSchema.optional(),
    handover: z.literal("eligible"),
    grade: z.enum(["like_new", "good", "fair", "needs_repair"]).nullable(),
    screen: z.enum(["intact", "scratched", "broken", "faulty"]),
    functionality: z.enum(["working", "issues", "offline"]),
    repairs: z.enum(["never", "repaired", "unknown"]),
    kit: z.string().trim().max(100),
    target: z.string().trim().max(120),
  })
  .strict()
  .refine(
    (value) => value.category === "laptop" || !value.laptop,
    "Перевірте тип пристрою",
  )
  .refine(
    (value) => !yearIssue(value.category, value.year),
    "Перевірте рік випуску моделі",
  );

export function yearIssue(category: Equipment, year: number) {
  const first = category === "laptop" ? 2015 : 2020;
  if (!Number.isInteger(year) || year < 1900 || year > new Date().getFullYear())
    return "Вкажіть рік випуску моделі.";
  if (year < first)
    return category === "laptop"
      ? "Приймаємо ноутбуки від 2015 року включно."
      : "Приймаємо смартфони та планшети від 2020 року включно.";
  return null;
}

export function operationOf(row: {
  operation?: string | null;
  condition_note: string | null;
}): Operation {
  if (row.operation === "exchange" || row.operation === "buyout")
    return row.operation;
  const first = row.condition_note?.split(/\r?\n/, 1)[0];
  return first === "Викуп за гроші"
    ? "buyout"
    : first === "Trade-In"
      ? "exchange"
      : "unknown";
}

export function assessmentSummary(input: unknown): string | null {
  const result = assessmentSchema.safeParse(input);
  if (!result.success) return null;
  const a = result.data;
  return [
    equipment[a.category],
    a.year,
    a.laptop?.processor && "Процесор — " + a.laptop.processor,
    a.laptop?.ram && "ОЗП — " + a.laptop.ram,
    a.laptop?.graphics && "Графіка — " + a.laptop.graphics,
    a.laptop?.display && "Матриця — " + a.laptop.display,
    a.laptop?.runtime && "Автономність — " + a.laptop.runtime,
    a.laptop?.inputs && "Клавіатура й тачпад — " + a.laptop.inputs,
    "Екран — " + screenStates[a.screen].toLowerCase(),
    functionStates[a.functionality],
    repairStates[a.repairs],
    a.kit && "Комплект — " + a.kit,
    a.target && "Обмін на " + a.target,
  ]
    .filter(Boolean)
    .join(" · ");
}
