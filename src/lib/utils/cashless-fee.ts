export type CashlessChannel = "terminal" | "transfer";

export const TERMINAL_FEE_RATE = 0.013;

/**
 * Обчислює комісію терміналу (1.3%) та чисту суму до зарахування на безготівковий рахунок.
 * Для прямого переказу на карту/IBAN (`transfer`) комісія становить 0%.
 */
export function computeCashlessNet(
  grossAmount: number,
  channel: CashlessChannel,
): { gross: number; fee: number; net: number } {
  const gross = Math.max(0, Math.round(grossAmount));
  if (channel === "transfer") {
    return { gross, fee: 0, net: gross };
  }
  const net = Math.round(gross * (1 - TERMINAL_FEE_RATE));
  return { gross, fee: gross - net, net };
}
