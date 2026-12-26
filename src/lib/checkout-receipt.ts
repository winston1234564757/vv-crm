import { z } from "zod";

const schema = z.object({
  key: z.string().uuid(),
  time: z.number().int(),
  order: z.object({
    order_no: z.string().min(1).max(64),
    public_token: z.string().regex(/^[a-zA-Z0-9_-]{6,100}$/),
    total: z.number().nonnegative(),
  }),
  delivery: z.enum(["nova_poshta","pickup","berezivka"]),
  payment: z.enum(["courier_cash","manager_link"]),
  free: z.boolean(),
  extended: z.boolean(),
  care: z.boolean(),
});

export type Receipt = z.infer<typeof schema>;
export function createReceipt(details: Omit<Receipt, "key" | "time">): Receipt {
  return { ...details, key: crypto.randomUUID(), time: Date.now() };
}

const storageKey = "mm.checkout.receipt";
const lifetime = 30 * 60_000;
let current: Receipt | null = null;

// Only the latest receipt for this tab. Never persist the payload or put a tracking token in the URL.
export function saveReceipt(receipt: Receipt) {
  current = receipt;
  try { sessionStorage.setItem(storageKey, JSON.stringify(schema.parse(receipt))); }
  catch { /* In-memory confirmation still works when storage is blocked. */ }
}

export function readReceipt(key: string): Receipt | null {
  try {
    const parsed = schema.safeParse(current ?? JSON.parse(sessionStorage.getItem(storageKey) ?? "null"));
    if (!parsed.success || Date.now() - parsed.data.time >= lifetime || parsed.data.time > Date.now()) {
      current = null;
      sessionStorage.removeItem(storageKey);
      return null;
    }
    return parsed.data.key === key ? parsed.data : null;
  } catch { return null; }
}
