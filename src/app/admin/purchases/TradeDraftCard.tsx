"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { updateTradeInStatusAction } from "@/lib/actions/storefront";
import type { TradeDraft } from "@/lib/data-purchases";
import {
  equipment,
  assessmentSchema,
  type Equipment,
} from "@/lib/trade-assessment";
import {
  approvalChannels,
  tradeBalance,
  tradeHistory,
} from "@/lib/trade-review";
import { uah } from "@/lib/utils/money";

export function TradeDraftCard({ request: r }: { request: TradeDraft }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [received, setReceived] = useState(false);
  const [done, setDone] = useState(false);
  const last = tradeHistory(r.review_history).at(-1);
  const device = assessmentSchema.safeParse(r.assessment);
  if (!last || !r.draft_id || last.final_price == null) return null;
  const exchange = r.operation === "exchange";
  const { draft_id } = r;
  return (
    <article
      id={"trade-" + draft_id}
      className="card p-4 space-y-3 scroll-mt-20 min-w-0"
    >
      <div>
        <p className="text-xs text-muted">
          {exchange ? "Trade-In" : "Викуп"} · {draft_id.slice(0, 8)}
        </p>
        <h3 className="font-semibold break-words">
          {r.device_model} {r.storage}
        </h3>
        <p className="text-sm">
          {r.customer_name} · {r.customer_phone}
        </p>
        <p className="text-sm text-muted">
          {last.name || last.by} ·{" "}
          {last.channel && approvalChannels[last.channel]} ·{" "}
          {new Date(last.at).toLocaleString("uk-UA", {
            timeZone: "Europe/Kyiv",
          })}
        </p>
      </div>
      <p className="font-semibold">Погоджено {uah(last.final_price)}</p>
      {exchange ? (
        <div className="space-y-1 text-sm">
          <p>
            {last.target_label} · {uah(last.target_price ?? 0)} · бонус{" "}
            {uah(last.bonus)}
          </p>
          {last.balance != null && (
            <p className="font-semibold">{tradeBalance(last.balance)}</p>
          )}
          {last.balance != null && last.balance < 0 && (
            <p className="font-medium break-words">
              {last.agreement
                ? "Домовленість — " + last.agreement
                : "Окремо погодьте різницю в оцінці."}{" "}
              Автоматичної виплати немає.
            </p>
          )}
          <p>
            Для обміну потрібен пов’язаний продаж. Чернетка не резервує товар.
            Перед продажем звірте ціну та наявність.
          </p>
        </div>
      ) : (
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!received || busy || done) return;
            const form = new FormData(e.currentTarget);
            setBusy(true);
            setMessage("");
            try {
              const result = await updateTradeInStatusAction({
                action: "receive",
                id: r.id,
                version: r.review_version ?? 0,
                draft_id,
                received: true,
                category: String(form.get("category")) as Equipment,
                brand: String(form.get("brand")),
                model: String(form.get("model")),
              });
              if (!result.success) {
                setMessage(result.error || "Не вдалося підтвердити приймання.");
                return;
              }
              setDone(true);
              setMessage("Прийнято. Оплату проведіть окремо в закупівлях.");
              router.refresh();
            } catch {
              setMessage("Не отримали підтвердження. Оновіть закупівлі.");
            } finally {
              setBusy(false);
            }
          }}
        >
          <Select
            required
            label="Категорія"
            name="category"
            defaultValue={device.success ? device.data.category : ""}
            options={[
              { value: "", label: "Оберіть категорію" },
              ...Object.entries(equipment).map(([value, label]) => ({
                value,
                label,
              })),
            ]}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Бренд"
              placeholder="Redmi"
              required
              name="brand"
              maxLength={60}
            />
            <Input
              label="Модель"
              placeholder="Note 13"
              required
              name="model"
              maxLength={120}
            />
          </div>
          <p className="text-sm text-muted">
            Товар буде приховано. Перед публікацією встановіть ціну продажу.
            Виплата проводиться окремо.
          </p>
          <label className="flex gap-2 items-center text-sm">
            <input
              type="checkbox"
              checked={received}
              onChange={(e) => setReceived(e.target.checked)}
            />
            Пристрій отримано, дані та суму звірено
          </label>
          <Button
            type="submit"
            isLoading={busy}
            disabled={!received || done || busy}
          >
            Прийняти на склад
          </Button>
          {message && (
            <p role="status" className="text-sm">
              {message}
            </p>
          )}
        </form>
      )}
      <Link
        className="inline-flex text-sm underline"
        href={"/admin/storefront?tab=trade-in#trade-request-" + r.id}
      >
        До оцінки
      </Link>
    </article>
  );
}
