import { z } from "zod";
import { tradeInStatusUpdateSchema } from "./validation/storefront-promo";
import { uah } from "./utils/money";

const identity = z.object({
  id: z.string().uuid(),
  version: z.number().int().nonnegative(),
});
const draft = identity.extend({ draft_id: z.string().uuid() });
const money = z.number().int().min(0).max(2147483647);
export const approvalChannels = {
  phone: "Телефоном",
  messenger: "У месенджері",
  store: "У магазині",
};
export const actions = {
  save: "Оцінка",
  approve: "Погоджено оцінку",
  difference: "Погоджено різницю",
  withdraw: "Відкликано",
  receive: "Прийнято",
};
export const tradeReviewSchema = z
  .discriminatedUnion("action", [
    tradeInStatusUpdateSchema.extend({
      ...identity.shape,
      action: z.literal("save"),
      operation: z.enum(["buyout", "exchange"]),
      final_price: money.nullable(),
      reason: z.string().trim().max(500),
      target_id: z.string().uuid().nullable(),
      target_price: money.nullable(),
      bonus: money,
    }),
    identity.extend({
      action: z.literal("approve"),
      channel: z.enum(["phone", "messenger", "store"]),
    }),
    draft.extend({
      action: z.literal("difference"),
      agreed_amount: money.positive(),
      channel: z.enum(["phone", "messenger", "store"]),
      agreement: z.string().trim().min(1).max(500),
    }),
    draft.extend({
      action: z.literal("withdraw"),
      reason: z.string().trim().min(1).max(500),
    }),
    draft.extend({
      action: z.literal("receive"),
      category: z.enum(["phone", "laptop", "tablet"]),
      brand: z.string().trim().min(1).max(60),
      model: z.string().trim().min(1).max(120),
      received: z.literal(true),
    }),
  ])
  .superRefine((data, ctx) => {
    if (data.action !== "save") return;
    if (
      (data.target_id === null) !== (data.target_price === null) ||
      (!data.target_id && data.bonus !== 0) ||
      (data.operation === "buyout" && data.target_id)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["target_id"],
        message: "Перевірте товар і бонус для обміну",
      });
    }
  });
export type TradeCommand = z.input<typeof tradeReviewSchema>;
export type ExchangeOption = { id: string; label: string; price: number };

const event = z.object({
  action: z.enum(["save", "approve", "withdraw", "receive", "difference"]),
  at: z.string(),
  by: z.string(),
  name: z.string().nullable(),
  channel: z.enum(["phone", "messenger", "store"]).nullable(),
  agreement: z.string().nullish(),
  estimate: money.nullable(),
  prior_estimate: money.nullable(),
  final_price: money.nullable(),
  reason: z.string().nullable(),
  target_id: z.string().nullable(),
  target_label: z.string().nullable(),
  target_price: money.nullable(),
  bonus: money,
  balance: z.number().int().nullable(),
});
export function tradeHistory(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.flatMap((row) => {
    const parsed = event.safeParse(row);
    return parsed.success ? [parsed.data] : [];
  });
}
export function tradeBalance(balance: number) {
  if (balance === 0) return "Обмін без доплати";
  return (
    (balance > 0 ? "Доплата клієнта — " : "Різниця на користь клієнта — ") +
    uah(Math.abs(balance))
  );
}
