import { z } from "zod";
import { shopOrderSchema } from "./validation/shop-order";
import { formatZodParseResult } from "./validation/shop-common";
import { intakePath, intakePhotoLimit } from "./intake-photo";
import {
  REPAIR_MODELS,
  REPAIR_WORK_TYPES,
  estimateRepairWorkPrice,
} from "./repair-price-engine";

export const classLabels = {
  standard: "Стандарт",
  optimal: "Оптимальний",
  original: "Оригінал",
};
export const repairCalculator = z
  .object({
    category: z.enum(["phone", "laptop", "tablet", "printer"]),
    modelId: z.string().max(100).optional(),
    quality: z.enum(["standard", "optimal", "original"]),
    works: z.array(z.string().max(40)).min(1).max(REPAIR_WORK_TYPES.length),
  })
  .refine(
    (val) =>
      new Set(val.works).size === val.works.length &&
      val.works.every((key) =>
        REPAIR_WORK_TYPES.some(
          (spec) =>
            spec.key === key && spec.deviceCategories.includes(val.category),
        ),
      ),
    "Перевірте перелік робіт для цього пристрою",
  );
export type RepairCalculation = z.infer<typeof repairCalculator>;

export function calculateBooking(model: string, selection: RepairCalculation, models = REPAIR_MODELS) {
  const { category, quality, works, modelId } = selection;
  const exact = models.find(
    (row) =>
      row.id === modelId &&
      row.deviceCategory === category &&
      row.label === model,
  );
  const lines = REPAIR_WORK_TYPES.filter(
    (spec) =>
      works.includes(spec.key) && spec.deviceCategories.includes(category),
  ).map((spec) =>
    estimateRepairWorkPrice(spec.key, {
      models, deviceCategory: category,
      modelQuery: model,
      modelId: exact?.id,
      partQuality: quality,
    }),
  );
  return {
    version: "2026-12-14",
    category,
    model,
    quality: works.some((work) => work === "display" || work === "battery")
      ? classLabels[quality]
      : null,
    lines,
    minimum: lines.reduce((sum, line) => sum + line.minPrice, 0),
    maximum: lines.reduce((sum, line) => sum + line.maxPrice, 0),
  };
}

export function kyivMinute(date = new Date()) {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Kyiv",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  })
    .format(date)
    .replace(" ", "T");
}

const booking = shopOrderSchema
  .safeExtend({
    items: z.array(z.never()).length(0),
    device_model: z.string().trim().min(2, "Вкажіть модель пристрою").max(150),
    visit: z.string().max(60).nullable(),
    service_id: z.string().uuid().nullable(),
    calculator: repairCalculator.nullable(),
    quickWorks: z.array(z.string().trim().min(1).max(100)).max(12),
    photos: z
      .array(z.string().refine((url) => !!intakePath(url, "repair")))
      .max(intakePhotoLimit),
  })
  .superRefine((body, ctx) => {
    if (
      body.delivery_method === "pickup" &&
      body.visit &&
      !["Сьогодні", "Завтра", "Протягом тижня"].includes(body.visit)
    ) {
      const date = new Date(body.visit + ":00Z");
      if (
        !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(body.visit) ||
        isNaN(+date) ||
        date.toISOString().slice(0, 16) !== body.visit ||
        body.visit < kyivMinute()
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["visit"],
          message: "Перевірте дату й час візиту за київським часом",
        });
      }
    }
    if (body.service_id && body.calculator)
      ctx.addIssue({
        code: "custom",
        path: ["calculator"],
        message: "Оберіть один розрахунок",
      });
  });

export function parseRepairBooking(input: unknown) {
  return formatZodParseResult(booking, input);
}
