export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { IconBox, IconTruck, IconWarning } from "@/components/icons";
import { MarketIcon } from "@/components/shop/MarketIcon";
import { TrackLookupForm } from "@/components/track/TrackLookupForm";
import { PublicRepairReport } from "@/components/track/PublicRepairReport";
import {
  BackToTrackLink,
  formatDateTimeUk,
  HeroStepper,
  SupportCard,
} from "@/components/track/TrackingPresentation";
import { TrackShopCta } from "@/components/track/TrackShopCta";
import { StatusPill } from "@/components/ui/StatusPill";
import { getPublicShopContacts } from "@/lib/data-shop";
import {
  getOrderTrackingSteps,
  getPublicOrderByToken,
  type PublicOrderTracking,
} from "@/lib/data-tracker";
import { labelOf, orderItemType, orderStatusPublic } from "@/lib/domain-labels";
import { parseTrackLookupQuery } from "@/lib/repair-tracking";
import { uah } from "@/lib/utils/money";
import { customerReservation } from "@/lib/shop-reservation";
import { pluralUk } from "@/lib/utils/plural";
import type { PreferredMessenger } from "@/types/orders";
import type { PublicShopContacts } from "@/types/shop";

export const metadata: Metadata = {
  referrer: "no-referrer",
  title: "Відстеження заявки — МобіМаркет",
  description:
    "Перевірте поточний етап ремонту чи статус замовлення, коментарі майстра та ТТН Нової Пошти.",
  robots: {
    index: false,
    follow: false,
  },
  openGraph: {
    title: "Статус вашої заявки — МобіМаркет",
    description:
      "Відкрийте посилання, щоб побачити актуальний етап ремонту або замовлення.",
    siteName: "МобіМаркет",
    type: "website",
    locale: "uk_UA",
    images: [
      {
        url: "/track/opengraph-image",
        width: 1200,
        height: 630,
        alt: "Статус ремонту або замовлення — МобіМаркет",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Статус вашої заявки — МобіМаркет",
    description:
      "Відкрийте посилання, щоб побачити актуальний етап ремонту або замовлення.",
    images: ["/track/opengraph-image"],
  },
};

const MESSENGER_LABELS: Record<PreferredMessenger, string> = {
  telegram: "Telegram",
  viber: "Viber",
  whatsapp: "WhatsApp",
  call: "Дзвінок",
};

function getDeliveryLabel(
  method: PublicOrderTracking["delivery_method"],
): string {
  if (method === "berezivka") return "Кур’єр по Березівці";
  return method === "nova_poshta" ? "Нова пошта" : "Самовивіз із магазину";
}

function getPaymentLabel(order: PublicOrderTracking): string {
  if (order.payment_note === "manager_link")
    return "За посиланням від менеджера";
  if (order.payment_note === "courier_cash") return "Готівкою кур’єру";
  if (order.shop_reservation === "extended")
    return "Внесок зараховуємо у вартість покупки";
  if (order.payment_note === "cod") {
    return "Оплата при отриманні у відділенні";
  }
  if (order.payment_note === "in_store") return "Оплата в магазині";
  return order.delivery_method === "nova_poshta"
    ? "Оплата при отриманні у відділенні"
    : "Оплата в магазині при отриманні";
}

function OrderTrackingView({
  order,
  contacts,
}: {
  order: PublicOrderTracking;
  contacts: PublicShopContacts;
}) {
  const reservation = customerReservation(order, new Date().getTime());
  const steps =
    order.delivery_method === "berezivka"
      ? (["new", "confirmed", "ready", "shipped", "completed"] as const).map(
          (status, index, flow) => {
            const current = flow.findIndex((s) => s === order.status);
            const label = [
              "Заявку отримали",
              "Підтвердили замовлення",
              "Готове до доставки",
              "У кур’єра",
              "Доставлено",
            ][index];
            const state =
              order.status === "completed" || index < current
                ? ("done" as const)
                : index === current
                  ? ("current" as const)
                  : ("upcoming" as const);
            return { status, label, state };
          },
        )
      : getOrderTrackingSteps(order.status);
  const itemsCountLabel = `${order.items.length} ${pluralUk(
    order.items.length,
    "позиція",
    "позиції",
    "позицій",
  )}`;

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6 sm:py-10">
      {/* Light Double-Bezel Telemetry Hero */}
      <section className="mm-bezel">
        <div className="mm-bezel-core p-5 sm:p-7">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <BackToTrackLink label="Перевірити інший код" />
            <span className="rounded-full bg-[#EDF1FA] px-3 py-1 text-xs font-semibold text-[#0B1220] tabular-nums">
              {itemsCountLabel}
            </span>
          </div>

          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div className="space-y-1">
              <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#0B1220] tabular-nums sm:text-3xl">
                Замовлення #{order.order_no}
              </h1>
              <p className="text-xs text-[#475569] tabular-nums sm:text-sm">
                Оформлено {formatDateTimeUk(order.created_at)}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 sm:flex-col sm:items-end sm:gap-1.5">
              <StatusPill map={orderStatusPublic} value={order.status} dot />
              <p className="font-display text-2xl font-extrabold text-[#0B1220] tabular-nums sm:text-3xl">
                {uah(order.agreed_price)}
              </p>
            </div>
          </div>

          {typeof order.shop_local_fee === "number" && (
            <p className="mt-4 rounded-xl bg-[#EDF1FA] p-3 text-sm">
              Доставка по Березівці · {uah(order.shop_local_fee)}. Входить у
              вартість замовлення.
            </p>
          )}
          {reservation && (
            <div className="mt-4 space-y-2 rounded-2xl bg-[#EDF1FA] p-4 text-sm">
              {reservation.message && <p>{reservation.message}</p>}
              {reservation.deposit > 0 && (
                <>
                  <p className="flex flex-wrap justify-between gap-2">
                    Зараховано <strong>{uah(reservation.deposit)}</strong>
                  </p>
                  <p className="flex flex-wrap justify-between gap-2">
                    Залишок до сплати{" "}
                    <strong>{uah(reservation.balance)}</strong>
                  </p>
                </>
              )}
            </div>
          )}
          {order.status === "cancelled" ? (
            <div className="mt-6 flex items-start gap-3 rounded-2xl border border-[#DC2626]/25 bg-[#FEF2F2] p-4 text-[#DC2626]">
              <IconWarning size={20} className="mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-semibold">Замовлення скасовано</p>
                <p className="mt-0.5 text-xs text-[#475569]">
                  Якщо у вас виникли питання або потрібно оформити нове
                  замовлення, зв&apos;яжіться з менеджером.
                </p>
              </div>
            </div>
          ) : (
            <HeroStepper steps={steps} ariaLabel="Етапи замовлення" />
          )}
        </div>
      </section>

      {/* Balanced 12-Column Body */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          {/* Itemized list */}
          <section className="rounded-[1.75rem] border border-[#DDE4F0] bg-white p-5 sm:p-6">
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold tracking-tight text-[#0B1220]">
                Склад замовлення
              </h2>
              <span className="rounded-full bg-[#EDF1FA] px-3 py-1 text-xs font-semibold text-[#0B1220] tabular-nums">
                {itemsCountLabel}
              </span>
            </div>

            {order.items.length === 0 ? (
              <p className="text-sm text-[#475569]">
                Позиції замовлення уточнюються
              </p>
            ) : (
              <ul className="divide-y divide-[#E6ECF5] rounded-2xl border border-[#DDE4F0] bg-[#F6F8FC]">
                {order.items.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-start justify-between gap-4 px-4 py-3.5"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#0B1220]">
                        {item.item_name}
                      </p>
                      <p className="mt-0.5 text-xs text-[#475569] tabular-nums">
                        {labelOf(orderItemType, item.item_type).label} ·{" "}
                        {uah(item.unit_price)} × {item.quantity}
                      </p>
                    </div>
                    <span className="shrink-0 text-sm font-bold text-[#0B1220] tabular-nums">
                      {uah(item.unit_price * item.quantity)}
                    </span>
                  </li>
                ))}
              </ul>
            )}

            {order.care_total && (
              <div className="mt-3 flex justify-between text-sm text-[#1338be]">
                <span>Care 365+</span><strong>{uah(order.care_total)}</strong>
              </div>
            )}
            <div className="mt-4 flex items-center justify-between border-t border-[#E6ECF5] pt-4">
              <span className="text-sm font-medium text-[#475569]">
                Вартість замовлення
              </span>
              <span className="font-display text-xl font-bold text-[#0B1220] tabular-nums">
                {uah(order.agreed_price)}
              </span>
            </div>
          </section>

          {/* Delivery & payment summary */}
          <section className="rounded-[1.75rem] border border-[#DDE4F0] bg-white p-5 sm:p-6">
            <h2 className="mb-4 font-display text-base font-bold tracking-tight text-[#0B1220]">
              Отримання та оплата
            </h2>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div className="rounded-2xl border border-[#E6ECF5] bg-[#F6F8FC] p-4">
                <p className="text-xs text-[#475569]">Спосіб отримання</p>
                <p className="mt-1 flex items-center gap-2 text-sm font-semibold text-[#0B1220]">
                  {order.delivery_method === "berezivka" ? (
                    <MarketIcon name="courier" size={20} />
                  ) : order.delivery_method !== "pickup" ? (
                    <IconTruck size={16} className="shrink-0 text-[#1338BE]" />
                  ) : (
                    <IconBox size={16} className="shrink-0 text-[#1338BE]" />
                  )}
                  <span>{getDeliveryLabel(order.delivery_method)}</span>
                </p>
                {typeof order.shop_np_free === "boolean" && (
                  <p className="mt-2 text-sm leading-relaxed text-[#475569]">
                    {order.shop_np_free
                      ? "Доставку оплачує МобіМаркет."
                      : "Доставку оплачуєте ви за тарифом перевізника."}{" "}
                    Комісія за післяплату окрема.
                  </p>
                )}
              </div>

              <div className="rounded-2xl border border-[#E6ECF5] bg-[#F6F8FC] p-4">
                <p className="text-xs text-[#475569]">Оплата</p>
                <p className="mt-1 text-sm font-semibold text-[#0B1220]">
                  {getPaymentLabel(order)}
                </p>
              </div>

              {order.preferred_messenger && (
                <div className="rounded-2xl border border-[#E6ECF5] bg-[#F6F8FC] p-4 sm:col-span-2">
                  <p className="text-xs text-[#475569]">
                    Спосіб зв&apos;язку з менеджером
                  </p>
                  <p className="mt-1 text-sm font-semibold text-[#0B1220]">
                    {MESSENGER_LABELS[order.preferred_messenger]}
                  </p>
                </div>
              )}
            </div>
          </section>

          {/* Visible status history timeline */}
          {order.status_log.length > 0 && (
            <section className="rounded-[1.75rem] border border-[#DDE4F0] bg-white p-5 sm:p-6">
              <h2 className="mb-4 font-display text-base font-bold tracking-tight text-[#0B1220]">
                Історія статусів
              </h2>
              <div className="relative">
                <div className="absolute left-[7px] top-1.5 h-[calc(100%-12px)] w-px bg-[#DDE4F0]" />
                <div className="space-y-5">
                  {order.status_log.map((entry) => (
                    <div key={entry.id} className="flex gap-3">
                      <div className="relative z-10 mt-1.5 h-3.5 w-3.5 shrink-0 rounded-full border-2 border-[#1338BE] bg-white" />
                      <div>
                        <p className="text-xs text-[#475569] tabular-nums">
                          {formatDateTimeUk(entry.created_at)}
                        </p>
                        <p className="text-sm font-semibold text-[#0B1220]">
                          {labelOf(orderStatusPublic, entry.to_status).label}
                        </p>
                        {entry.notes && (
                          <p className="mt-0.5 text-xs text-[#475569]">
                            {entry.notes}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )}
        </div>

        <aside className="space-y-5 lg:col-span-5">
          <SupportCard
            title="Є питання щодо замовлення?"
            subtitle={`Зв'яжіться з менеджером ${contacts.company_name}`}
            contacts={contacts}
          />
        </aside>
      </div>

      {/* Full-width Shop CTA */}
      {order.status !== "cancelled" && <TrackShopCta variant="showcase" />}
    </main>
  );
}

export default async function TrackingPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const lookup = parseTrackLookupQuery(token);
  if (lookup.kind === "empty") notFound();
  if (lookup.kind === "receipt") {
    return (
      <main className="mx-auto max-w-xl space-y-5 px-4 py-10">
        <h1 className="font-display text-2xl font-bold">Статус ремонту</h1>
        <TrackLookupForm initialReceipt={lookup.token} key={lookup.token} />
      </main>
    );
  }
  if (lookup.kind === "order_token") {
    const order = await getPublicOrderByToken(lookup.token);
    if (!order) notFound();
    return (
      <OrderTrackingView
        order={order}
        contacts={await getPublicShopContacts()}
      />
    );
  }

  return <PublicRepairReport token={lookup.token} />;
}
