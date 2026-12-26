"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { updateTradeInStatusAction } from "@/lib/actions/storefront";
import type { TradeInRequestRow } from "@/lib/data-storefront-admin";
import { operationOf, operations } from "@/lib/trade-assessment";
import {
  actions,
  approvalChannels,
  tradeBalance,
  tradeHistory,
  type ExchangeOption,
  type TradeCommand,
} from "@/lib/trade-review";
import { uah } from "@/lib/utils/money";
import { TRADE_IN_ALLOWED_STATUSES } from "@/lib/validation/storefront-promo";
import {
  TRADE_IN_STATUS_META,
  type TradeInStatus,
  formatUkDateTime,
} from "./storefront-helpers";

type Props = {
  request: TradeInRequestRow;
  options: ExchangeOption[];
  onUpdated: (updated: TradeInRequestRow) => void;
  onRefresh: () => void;
};
const priceText = (n?: number | null) => (n == null ? "" : String(n));
const amount = (n: string) => (n.trim() ? Number(n) : null);
const money = (n: number | null) => (n == null ? "—" : uah(n));

export function TradeReviewPanel({
  request: r,
  options,
  onUpdated,
  onRefresh,
}: Props) {
  const events = tradeHistory(r.review_history);
  const last = events.at(-1);
  const initialOperation = operationOf(r);
  const [operation, setOperation] = useState(initialOperation);
  const [status, setStatus] = useState(r.status as TradeInStatus);
  const [estimate, setEstimate] = useState(priceText(r.estimated_price));
  const [final, setFinal] = useState(priceText(last?.final_price));
  const [agreement, setAgreement] = useState("");
  const [reason, setReason] = useState("");
  const [targetId, setTargetId] = useState(
    last ? (last.target_id ?? "") : (r.desired_device_id ?? ""),
  );
  const [bonus, setBonus] = useState(priceText(last?.bonus ?? 0));
  const [note, setNote] = useState(r.manager_note ?? "");
  const [channel, setChannel] = useState<keyof typeof approvalChannels | "">(
    "",
  );
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const exchange = operation === "exchange";
  const item = exchange ? options.find((o) => o.id === targetId) : undefined;
  const liveBonus = item ? Number(bonus) : 0;
  const liveBalance =
    item && final ? item.price - Number(final) - liveBonus : null;
  const changed =
    status !== r.status ||
    operation !== initialOperation ||
    estimate !== priceText(r.estimated_price) ||
    final !== priceText(last?.final_price) ||
    note !== (r.manager_note ?? "") ||
    !!reason.trim() ||
    (exchange &&
      (targetId !== (last?.target_id ?? "") ||
        (item?.price ?? null) !== (last?.target_price ?? null) ||
        liveBonus !== (last?.bonus ?? 0)));
  const canApprove =
    !changed &&
    status === "reviewed" &&
    last?.action === "save" &&
    last.final_price != null &&
    (exchange ? !!item : last.final_price > 0);
  const identity = { id: r.id, version: r.review_version ?? 0 };
  async function send(command: TradeCommand) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await updateTradeInStatusAction(command);
      if (!result.success || !result.data) {
        setError(result.error || "Не вдалося підтвердити зміни");
        return;
      }
      onUpdated(result.data);
      onRefresh();
    } catch {
      setError("Зв’язок перервався. Оновіть дані перед повтором.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-3">
      {last && (
        <div className="rounded-xl bg-elevated p-3 text-sm space-y-1">
          <p className="font-semibold">
            {actions[last.action]} · {formatUkDateTime(last.at)}
          </p>
          <p>Після огляду — {money(last.final_price)}</p>
          {last.target_id && (
            <p>
              {last.target_label} · {money(last.target_price)} · бонус{" "}
              {money(last.bonus)}
            </p>
          )}
          {last.balance != null && (
            <p className="font-semibold text-accent-ink">
              {tradeBalance(last.balance)}
            </p>
          )}
          {last.agreement && (
            <p className="break-words">
              {last.agreement} · Без автоматичної виплати
            </p>
          )}
          {last.channel && (
            <p>
              {approvalChannels[last.channel]} · {last.name || last.by}
            </p>
          )}
        </div>
      )}
      {events.length > 0 && (
        <details className="text-xs text-muted">
          <summary className="cursor-pointer py-2 font-semibold text-ink">
            Історія оцінки ({events.length})
          </summary>
          <ol className="divide-y divide-border">
            {events
              .slice()
              .reverse()
              .map((e, i) => (
                <li key={i} className="py-2 space-y-1 break-words">
                  <strong>
                    {actions[e.action]} · {formatUkDateTime(e.at)} ·{" "}
                    {e.name || e.by}
                  </strong>
                  <p>
                    Попередня{" "}
                    {e.prior_estimate !== e.estimate &&
                      money(e.prior_estimate) + " → "}
                    {money(e.estimate)} · після огляду {money(e.final_price)}
                  </p>
                  {e.target_id && (
                    <p>
                      {e.target_label} · {money(e.target_price)} · бонус{" "}
                      {money(e.bonus)}
                    </p>
                  )}
                  {e.balance != null && <p>{tradeBalance(e.balance)}</p>}
                  {e.agreement && <p>{e.agreement}</p>}
                  {e.reason && <p>{e.reason}</p>}
                  {e.channel && <p>{approvalChannels[e.channel]}</p>}
                </li>
              ))}
          </ol>
        </details>
      )}

      {r.review_version == null ? (
        <p className="text-sm">
          Для зміни оцінки потрібне оновлення бази даних.
        </p>
      ) : r.draft_id ? (
        <div className="space-y-3">
          <Link
            href={
              r.purchase_id
                ? "/admin/purchases"
                : "/admin/purchases#trade-" + r.draft_id
            }
            className="text-sm text-accent-ink underline"
          >
            {r.purchase_id
              ? "Закупівля в обліку"
              : "Переглянути чернетку закупівлі"}
          </Link>
          {r.manager_note && <p className="text-sm">{r.manager_note}</p>}
          {last?.action === "approve" &&
            last.balance != null &&
            last.balance < 0 &&
            !r.purchase_id && (
              <form
                className="space-y-3 rounded-xl border border-border p-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (!channel || !r.draft_id || last.balance == null) return;
                  void send({
                    ...identity,
                    action: "difference",
                    draft_id: r.draft_id,
                    channel,
                    agreed_amount: Math.abs(last.balance),
                    agreement,
                  });
                }}
              >
                <h4 className="font-semibold text-sm">
                  Окремо погодьте {uah(-last.balance)} на користь клієнта
                </h4>
                <p className="text-sm text-muted">
                  Каса не спише грошей. Збережіть домовленість тільки після
                  розмови з клієнтом.
                </p>
                <Textarea
                  required
                  label="Як домовилися врахувати різницю?"
                  rows={2}
                  maxLength={500}
                  value={agreement}
                  onChange={(e) => setAgreement(e.target.value)}
                />
                <Select
                  required
                  label="Канал погодження різниці"
                  value={channel}
                  onChange={(e) => setChannel(e.target.value as typeof channel)}
                  options={[
                    { value: "", label: "Оберіть канал" },
                    ...Object.entries(approvalChannels).map(
                      ([value, label]) => ({ value, label }),
                    ),
                  ]}
                />
                <Button
                  type="submit"
                  size="sm"
                  disabled={!channel || !agreement.trim() || busy}
                >
                  Записати домовленість
                </Button>
              </form>
            )}
          {!r.purchase_id && (
            <form
              className="space-y-2"
              onSubmit={(e) => {
                e.preventDefault();
                void send({
                  ...identity,
                  action: "withdraw",
                  reason,
                  draft_id: r.draft_id!,
                });
              }}
            >
              <Input
                label="Причина відкликання погодження"
                required
                maxLength={500}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
              <Button
                type="submit"
                size="sm"
                variant="secondary"
                className="h-auto min-h-10 whitespace-normal"
                disabled={!reason.trim() || busy}
              >
                Відкликати й переглянути оцінку
              </Button>
            </form>
          )}
        </div>
      ) : (
        <>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (operation === "unknown") return;
              void send({
                ...identity,
                action: "save",
                operation,
                status,
                estimated_price: amount(estimate),
                final_price: amount(final),
                reason,
                target_id: item?.id ?? null,
                target_price: item?.price ?? null,
                bonus: liveBonus,
                manager_note: note,
              });
            }}
          >
            <fieldset disabled={busy} className="space-y-3 min-w-0">
              {initialOperation === "unknown" && (
                <Select
                  label="Уточнений тип операції"
                  value={operation}
                  onChange={(e) =>
                    setOperation(e.target.value as typeof operation)
                  }
                  options={Object.entries(operations).map(([value, label]) => ({
                    value,
                    label,
                  }))}
                />
              )}
              <Select
                label="Статус заявки"
                value={status}
                onChange={(e) => setStatus(e.target.value as TradeInStatus)}
                options={TRADE_IN_ALLOWED_STATUSES.filter(
                  (v) => v !== "completed" || r.status === "completed",
                ).map((value) => ({
                  value,
                  label: TRADE_IN_STATUS_META[value].label,
                }))}
              />
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input
                  type="number"
                  min={0}
                  step={1}
                  label="Попередня оцінка, ₴"
                  value={estimate}
                  onChange={(e) => setEstimate(e.target.value)}
                />
                <Input
                  type="number"
                  min={0}
                  step={1}
                  label="Після огляду, ₴"
                  value={final}
                  onChange={(e) => setFinal(e.target.value)}
                />
              </div>
              <Input
                label="Причина зміни оцінки"
                value={reason}
                maxLength={500}
                onChange={(e) => setReason(e.target.value)}
              />
              {exchange && (
                <>
                  <Select
                    label="Товар на обмін"
                    value={targetId}
                    onChange={(e) => {
                      setTargetId(e.target.value);
                      setBonus("0");
                    }}
                    options={[
                      { value: "", label: "Ще не обрали" },
                      ...(targetId && !item
                        ? [{ value: targetId, label: "Товар недоступний" }]
                        : []),
                      ...options.map((o) => ({
                        value: o.id,
                        label:
                          o.label +
                          " · " +
                          uah(o.price) +
                          " · " +
                          o.id.slice(0, 6),
                      })),
                    ]}
                  />
                  {item && (
                    <Input
                      type="number"
                      min={0}
                      step={1}
                      label="Індивідуальний бонус, ₴"
                      value={bonus}
                      onChange={(e) => setBonus(e.target.value)}
                    />
                  )}
                  {item &&
                    last?.target_id === item.id &&
                    last.target_price !== item.price && (
                      <p role="alert" className="text-sm">
                        Ціна змінилася. Збережіть і погодьте новий розрахунок.
                      </p>
                    )}
                  {liveBalance != null && (
                    <p className="text-sm font-semibold">
                      {tradeBalance(liveBalance)}
                    </p>
                  )}
                </>
              )}
              <Textarea
                label="Нотатка менеджера"
                rows={2}
                maxLength={1000}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
              <Button
                size="sm"
                type="submit"
                disabled={
                  operation === "unknown" || (exchange && !!targetId && !item)
                }
              >
                Зберегти оцінку
              </Button>
            </fieldset>
          </form>
          {canApprove && (
            <div className="space-y-2 border-t border-border pt-3">
              <Select
                label="Як клієнт погодив остаточні умови?"
                value={channel}
                onChange={(e) => setChannel(e.target.value as typeof channel)}
                options={[
                  { value: "", label: "Оберіть після підтвердження" },
                  ...Object.entries(approvalChannels).map(([value, label]) => ({
                    value,
                    label,
                  })),
                ]}
              />
              <Button
                type="button"
                size="sm"
                className="h-auto min-h-10 whitespace-normal"
                disabled={busy || !channel}
                onClick={() =>
                  channel &&
                  void send({ ...identity, action: "approve", channel })
                }
              >
                Підтвердити згоду й створити чернетку
              </Button>
            </div>
          )}
        </>
      )}
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}{" "}
          <button type="button" className="underline" onClick={onRefresh}>
            Оновити дані
          </button>
        </p>
      )}
    </section>
  );
}
