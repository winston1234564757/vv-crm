"use client";

import { computeCashlessNet, type CashlessChannel } from "@/lib/utils/cashless-fee";
import { cn } from "@/lib/utils/cn";

interface CashlessChannelPickerProps {
  value: CashlessChannel;
  onChange: (value: CashlessChannel) => void;
  /** Повна сума карткової оплати для живого прев'ю комісії та зарахування */
  amount?: number;
  /** Якщо використовується всередині <form> з FormData */
  name?: string;
  compact?: boolean;
}

/**
 * Перемикач каналу безготівкової оплати:
 * - `terminal`: оплата через POS-термінал (комісія 1.3%)
 * - `transfer`: прямий переказ на карту / IBAN (комісія 0%)
 */
export function CashlessChannelPicker({
  value,
  onChange,
  amount = 0,
  name,
  compact = false,
}: CashlessChannelPickerProps) {
  const { gross, fee, net } = computeCashlessNet(amount, value);

  return (
    <div className="space-y-1.5">
      {name && <input type="hidden" name={name} value={value} />}
      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() => onChange("terminal")}
          className={cn(
            "flex items-center justify-center gap-1.5 rounded-[var(--radius-sm)] border font-semibold transition-colors cursor-pointer",
            compact ? "px-2 py-1.5 text-xs" : "px-3 py-2 text-xs",
            value === "terminal"
              ? "border-accent bg-accent-subtle text-accent-ink"
              : "border-border bg-surface text-muted hover:bg-hover hover:text-ink",
          )}
        >
          <span>💳 Термінал</span>
          <span className="rounded bg-warning-subtle px-1 py-0.5 text-[10px] font-bold text-warning">
            -1.3%
          </span>
        </button>

        <button
          type="button"
          onClick={() => onChange("transfer")}
          className={cn(
            "flex items-center justify-center gap-1.5 rounded-[var(--radius-sm)] border font-semibold transition-colors cursor-pointer",
            compact ? "px-2 py-1.5 text-xs" : "px-3 py-2 text-xs",
            value === "transfer"
              ? "border-success bg-success-subtle text-success"
              : "border-border bg-surface text-muted hover:bg-hover hover:text-ink",
          )}
        >
          <span>📲 Переказ</span>
          <span className="rounded bg-success-subtle px-1 py-0.5 text-[10px] font-bold text-success">
            0%
          </span>
        </button>
      </div>

      {gross > 0 && (
        <div className="flex items-center justify-between rounded-[var(--radius-xs)] bg-elevated px-2.5 py-1 text-[11px] tabular">
          <span className="text-muted">
            {value === "terminal"
              ? `Комісія 1.3%: −${fee.toLocaleString("uk-UA")} ₴`
              : "Без комісії терміналу"}
          </span>
          <span className="font-semibold text-ink">
            На рахунок: {net.toLocaleString("uk-UA")} ₴
          </span>
        </div>
      )}
    </div>
  );
}
