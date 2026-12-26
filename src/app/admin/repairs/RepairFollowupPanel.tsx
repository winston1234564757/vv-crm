"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { isTerminal } from "@/lib/repair-flow";
import { kyivContactInput, contactTime } from "@/lib/repair-followup";
import { saveRepairFollowup } from "@/lib/actions/repair-followup";
import type { RepairRow } from "./repair-types";

const field =
  "mt-1.5 block min-h-11 min-w-0 w-full rounded-xl border border-warm-border bg-surface px-3 text-base text-text-primary";

export function RepairFollowupPanel({ repair }: { repair: RepairRow }) {
  const row = repair.followup;
  const router = useRouter();
  const [busy, start] = useTransition();
  const [message, setMessage] = useState("");
  const [stale, setStale] = useState(false);
  if (row === undefined || isTerminal(repair.status)) return null;
  const canReceive =
    repair.source === "site_booking" &&
    repair.status === "received" &&
    !row?.received_at;
  const canApprove = repair.price > 0;
  const awaiting = repair.status === "awaiting_parts";
  return (
    <form
      className="card space-y-4 p-4 sm:p-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (busy || stale) return;
        const data = new FormData(event.currentTarget);
        setMessage("");
        start(async () => {
          try {
            const result = await saveRepairFollowup({
              p_id: repair.id,
              p_revision: row?.revision ?? 0,
              p_status: repair.status,
              p_price: repair.price,
              p_contact: data.get("contact") || "",
              p_part: data.get("part") || "",
              p_channel: data.get("channel") || "",
              p_received: data.has("received"),
            });
            if (result.error) {
              setMessage(result.error);
              setStale(!!result.stale);
              return;
            }
            setMessage("Дані трекера збережено.");
            router.refresh();
          } catch {
            setMessage("Перевірте з’єднання та спробуйте ще раз.");
          }
        });
      }}
    >
      <div>
        <h3 className="font-semibold text-text-primary">Зв’язок із клієнтом</h3>
        <p className="mt-1 text-sm text-text-secondary">
          Клієнт побачить ці дані у трекері та Care. Повідомлення автоматично не
          надсилаються.
        </p>
      </div>
      <fieldset
        disabled={busy || stale}
        className="grid min-w-0 gap-4 text-sm font-medium sm:grid-cols-2"
      >
        {canReceive && (
          <label className="flex items-center gap-2 sm:col-span-2">
            <input type="checkbox" name="received" className="size-5" />
            Пристрій уже прийняли в сервісі
          </label>
        )}
        {row?.received_at && (
          <p className="sm:col-span-2">
            Прийнято {contactTime(row.received_at)}
          </p>
        )}
        <label className="min-w-0">
          Наступний зв’язок за Києвом
          <input
            type="datetime-local"
            name="contact"
            defaultValue={kyivContactInput(row?.next_contact_at)}
            className={field}
          />
          {repair.contactOverdue && (
            <span className="mt-1 block text-danger">
              Час зв’язку минув. Після розмови очистьте поле або вкажіть нову
              дату.
            </span>
          )}
        </label>
        {canApprove ? (
          <label>
            Погодження {repair.price.toLocaleString("uk-UA")} ₴
            <select
              name="channel"
              defaultValue={
                row?.approved_price === repair.price
                  ? (row?.approval_channel ?? "")
                  : ""
              }
              className={field}
            >
              <option value="">Без погодження</option>
              <option value="phone">Телефоном</option>
              <option value="messenger">У месенджері</option>
            </select>
            {row?.approved_at && (
              <span className="mt-1 block text-text-secondary">
                Запис від {contactTime(row.approved_at)}
              </span>
            )}
          </label>
        ) : (
          <p className="self-center text-text-secondary">
            Щоб зафіксувати погодження, спершу вкажіть вартість ремонту.
          </p>
        )}
        {awaiting && (
          <label className="sm:col-span-2">
            Яку деталь очікуємо
            <input
              name="part"
              maxLength={100}
              placeholder="Наприклад, дисплей Redmi Note 13"
              defaultValue={row?.waiting_part ?? ""}
              className={field}
            />
          </label>
        )}
      </fieldset>
      <div className="flex flex-wrap items-center gap-3">
        <button
          className="min-h-11 rounded-xl bg-violet px-4 text-sm font-semibold text-white disabled:opacity-60"
          disabled={busy}
          type={stale ? "button" : "submit"}
          onClick={stale ? () => router.refresh() : undefined}
        >
          {busy
            ? "Зберігаємо…"
            : stale
              ? "Оновити дані"
              : "Зберегти для клієнта"}
        </button>
        {message && (
          <p role="status" className="text-sm">
            {message}
          </p>
        )}
      </div>
    </form>
  );
}
