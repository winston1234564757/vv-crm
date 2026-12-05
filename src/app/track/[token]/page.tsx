export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { format } from "date-fns";
import { uk } from "date-fns/locale";
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  Clock,
  MessageSquare,
  Phone,
  Send,
  ShieldCheck,
} from "lucide-react";
import { IconBox, IconTruck, IconWarning, IconRepair } from "@/components/icons";
import { TrackShopCta } from "@/components/track/TrackShopCta";
import NovaPoshtaWidget from "@/components/ui/NovaPoshtaWidget";
import { StatusPill } from "@/components/ui/StatusPill";
import { getPublicShopContacts } from "@/lib/data-shop";
import {
  getOrderTrackingSteps,
  getPublicOrderByToken,
  type PublicOrderTracking,
} from "@/lib/data-tracker";
import {
  labelOf,
  orderItemType,
  orderStatusPublic,
  repairStatusPublic,
} from "@/lib/domain-labels";
import {
  getReceiptTrackingCandidates,
  getRepairTrackingSteps,
  parseTrackLookupQuery,
  sanitizePublicRepairLogNote,
  shouldShowRepairWarranty,
} from "@/lib/repair-tracking";
import { trackTTN } from "@/lib/services/nova-poshta";
import { createAdminClient } from "@/lib/supabase/admin";
import { cn } from "@/lib/utils/cn";
import { uah } from "@/lib/utils/money";
import { pluralUk } from "@/lib/utils/plural";
import type { PreferredMessenger } from "@/types/orders";
import type { PublicShopContacts } from "@/types/shop";

export const metadata: Metadata = {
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

const REPAIR_STAGE_HINTS: Record<string, string> = {
  received:
    "Пристрій прийнято в сервісний центр та поставлено в чергу до майстра. Після первинної діагностики тут з'явиться точна вартість і термін.",
  diagnostics:
    "Майстер проводить діагностику пристрою, щоб визначити точну причину несправності, вартість та термін ремонту.",
  awaiting_parts:
    "Очікуємо надходження необхідної запчастини. Щойно деталь прибуде в майстерню, одразу перейдемо до ремонту.",
  in_progress:
    "Майстер уже працює над вашим пристроєм. Після завершення робіт проведемо фінальне тестування.",
  ready:
    "Пристрій повністю готовий та перевірений! Можете забирати його в магазині або очікувати відправку Новою Поштою.",
  handed_over:
    "Пристрій видано власнику. Дякуємо, що довірили техніку сервісному центру МобіМаркет!",
  completed:
    "Ремонт успішно завершено та видано власнику. Дякуємо за довіру!",
};

interface TrackingStepItem {
  status: string;
  label: string;
  state: "done" | "current" | "upcoming" | "cancelled";
}

function formatDateUk(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return format(date, "d MMMM yyyy", { locale: uk });
}

function formatDateTimeUk(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return format(date, "d MMMM yyyy, HH:mm", { locale: uk });
}

function buildSupportLinks(rawPhone: string): { telHref: string; tgHref: string } {
  const cleanPhone = rawPhone.trim();
  const sanitized = cleanPhone.replace(/[^\d+]/g, "");
  const telHref = sanitized.length >= 6 ? `tel:${sanitized}` : "tel:+380967953488";

  let tgHref = "";
  if (cleanPhone.startsWith("@")) {
    tgHref = `https://t.me/${cleanPhone.substring(1)}`;
  } else if (cleanPhone.includes("t.me/")) {
    tgHref = cleanPhone.startsWith("http") ? cleanPhone : `https://${cleanPhone}`;
  } else {
    tgHref = `tg://resolve?phone=${cleanPhone.replace(/[^\d]/g, "")}`;
  }

  return { telHref, tgHref };
}

function getDeliveryLabel(method: PublicOrderTracking["delivery_method"]): string {
  return method === "nova_poshta"
    ? "Нова Пошта (накладений платіж)"
    : "Бронь у магазині";
}

function getPaymentLabel(order: PublicOrderTracking): string {
  if (order.payment_note === "cod") {
    return "Оплата при отриманні у відділенні";
  }
  if (order.payment_note === "in_store") {
    return "Оплата в магазині при отриманні, без передоплати";
  }
  if (order.payment_note) {
    return order.payment_note;
  }
  return order.delivery_method === "nova_poshta"
    ? "Оплата при отриманні у відділенні"
    : "Оплата в магазині при отриманні";
}

function BackToTrackLink({ label }: { label: string }) {
  return (
    <Link
      href="/track"
      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1338BE] transition-colors hover:text-[#0B5FFF] hover:underline sm:text-sm"
    >
      <ArrowLeft className="h-3.5 w-3.5" />
      <span>{label}</span>
    </Link>
  );
}

function HeroStepper({
  steps,
  ariaLabel,
}: {
  steps: readonly TrackingStepItem[];
  ariaLabel: string;
}) {
  const colsClass =
    steps.length === 6 ? "sm:grid-cols-6" : "sm:grid-cols-5";

  return (
    <div aria-label={ariaLabel} className="mt-6 border-t border-[#E6ECF5] pt-6">
      {/* Desktop horizontal stepper */}
      <ol className={cn("hidden gap-2 sm:grid", colsClass)}>
        {steps.map((step, index) => {
          const isDone = step.state === "done";
          const isCurrent = step.state === "current";
          const connectorDone =
            index < steps.length - 1 && steps[index + 1].state !== "upcoming";

          return (
            <li
              key={step.status}
              className="relative flex flex-col items-center text-center"
            >
              {index < steps.length - 1 && (
                <div
                  aria-hidden="true"
                  className={cn(
                    "absolute left-1/2 top-4 h-0.5 w-full",
                    connectorDone ? "bg-[#1338BE]" : "bg-[#DDE4F0]",
                  )}
                />
              )}

              <div
                className={cn(
                  "relative z-10 flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold transition-colors tabular-nums",
                  isDone && "bg-[#16A34A] text-white",
                  isCurrent &&
                    "bg-[#1338BE] text-white ring-4 ring-[#1338BE]/15",
                  step.state === "upcoming" &&
                    "border border-[#DDE4F0] bg-[#F6F8FC] text-[#64748B]",
                )}
              >
                {isDone ? (
                  <Check className="h-4 w-4 stroke-[2.75]" />
                ) : (
                  <span>{index + 1}</span>
                )}
              </div>

              <span
                className={cn(
                  "mt-2.5 px-1 text-[11px] leading-snug",
                  isDone && "font-medium text-[#0B1220]",
                  isCurrent && "font-bold text-[#1338BE]",
                  step.state === "upcoming" && "text-[#64748B]",
                )}
              >
                {step.label}
              </span>
            </li>
          );
        })}
      </ol>

      {/* Mobile compact vertical stepper */}
      <ol className="space-y-2 sm:hidden">
        {steps.map((step, index) => {
          const isDone = step.state === "done";
          const isCurrent = step.state === "current";

          return (
            <li
              key={step.status}
              className={cn(
                "flex items-center justify-between gap-3 rounded-xl px-3 py-2 text-xs",
                isCurrent && "bg-[#EEF3FF] ring-1 ring-[#1338BE]/25",
                isDone && "bg-[#F6F8FC]",
              )}
            >
              <span className="flex items-center gap-2.5">
                <span
                  className={cn(
                    "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold tabular-nums",
                    isDone && "bg-[#16A34A] text-white",
                    isCurrent && "bg-[#1338BE] text-white",
                    step.state === "upcoming" &&
                      "border border-[#DDE4F0] bg-white text-[#64748B]",
                  )}
                >
                  {isDone ? (
                    <Check className="h-3.5 w-3.5 stroke-[2.75]" />
                  ) : (
                    index + 1
                  )}
                </span>
                <span
                  className={cn(
                    isDone && "font-medium text-[#0B1220]",
                    isCurrent && "font-bold text-[#1338BE]",
                    step.state === "upcoming" && "text-[#64748B]",
                  )}
                >
                  {step.label}
                </span>
              </span>
              {isCurrent && (
                <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-[#1338BE]">
                  Зараз
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function SupportCard({
  title,
  subtitle,
  contacts,
  fillHeight = false,
}: {
  title: string;
  subtitle: string;
  contacts: PublicShopContacts;
  fillHeight?: boolean;
}) {
  const { telHref, tgHref } = buildSupportLinks(contacts.phone);

  return (
    <section
      aria-label="Підтримка"
      className={cn(
        "rounded-[1.75rem] border border-[#DDE4F0] bg-white p-5 sm:p-6",
        fillHeight && "flex h-full flex-col justify-between gap-5",
      )}
    >
      <div>
        <h2 className="font-display text-base font-bold tracking-tight text-[#0B1220]">
          {title}
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-[#475569] sm:text-sm">
          {subtitle}
        </p>

        <div className="mt-4 space-y-1 rounded-2xl border border-[#E6ECF5] bg-[#F6F8FC] px-3.5 py-3 text-xs text-[#475569]">
          <p className="font-semibold text-[#0B1220]">
            Пн – Сб: 9:00 – 18:00 · Нд — вихідний
          </p>
          {contacts.address && <p>{contacts.address}</p>}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-1">
        <a
          href={telHref}
          className="btn-press inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[#1338BE] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#0B5FFF]"
        >
          <Phone className="h-4 w-4" />
          <span>Зателефонувати</span>
        </a>
        <a
          href={tgHref}
          target="_blank"
          rel="noreferrer"
          className="btn-press inline-flex h-11 items-center justify-center gap-2 rounded-full border border-[#DDE4F0] bg-[#F6F8FC] px-4 text-sm font-semibold text-[#0B1220] transition-colors hover:bg-[#EDF1FA]"
        >
          <Send className="h-4 w-4 text-[#1338BE]" />
          <span>Telegram підтримка</span>
        </a>
      </div>
    </section>
  );
}

function OrderTrackingView({
  order,
  contacts,
}: {
  order: PublicOrderTracking;
  contacts: PublicShopContacts;
}) {
  const steps = getOrderTrackingSteps(order.status);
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

            <div className="mt-4 flex items-center justify-between border-t border-[#E6ECF5] pt-4">
              <span className="text-sm font-medium text-[#475569]">
                Разом до сплати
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
                  {order.delivery_method === "nova_poshta" ? (
                    <IconTruck size={16} className="shrink-0 text-[#1338BE]" />
                  ) : (
                    <IconBox size={16} className="shrink-0 text-[#1338BE]" />
                  )}
                  <span>{getDeliveryLabel(order.delivery_method)}</span>
                </p>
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
  const supabase = createAdminClient();
  const decodedToken = decodeURIComponent(token).trim();
  const lookup = parseTrackLookupQuery(decodedToken);

  if (lookup.kind === "empty") {
    notFound();
  }

  if (lookup.kind === "phone") {
    const { data: repairs, error: phoneError } = await supabase
      .from("repairs")
      .select(
        "id, tracking_token, public_token, device_name, status, created_at, customers!inner(phone)",
      )
      .ilike("customers.phone", `%${lookup.phoneLast9}%`)
      .order("created_at", { ascending: false });

    if (phoneError || !repairs || repairs.length === 0) notFound();

    // If only one repair found, redirect to its secret public token
    if (repairs.length === 1) {
      redirect(`/track/${repairs[0].public_token}`);
    }

    // If multiple repairs found, render a refined list + full-width Shop CTA
    return (
      <main className="mx-auto max-w-5xl space-y-8 px-4 py-8 sm:px-6 sm:py-12">
        <div className="mx-auto max-w-3xl space-y-6">
          <BackToTrackLink label="Новий пошук" />

          <div className="space-y-1.5">
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#0B1220] sm:text-3xl">
              Ваші ремонти
            </h1>
            <p className="text-sm text-[#475569]">
              Знайдено кілька заявок за вашим номером — оберіть потрібну.
            </p>
          </div>

          <div className="space-y-3">
            {repairs.map((r) => (
              <Link
                key={r.id}
                href={`/track/${r.public_token}`}
                className="group block rounded-[1.5rem] border border-[#DDE4F0] bg-white p-5 transition-colors hover:border-[#1338BE]/45 hover:bg-[#EEF3FF]/45"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="truncate font-display text-base font-bold text-[#0B1220] group-hover:text-[#1338BE]">
                      {r.device_name}
                    </h2>
                    <p className="mt-1 text-xs text-[#475569] tabular-nums">
                      Заявка #{r.tracking_token} · {formatDateUk(r.created_at)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2.5">
                    <StatusPill map={repairStatusPublic} value={r.status} dot />
                    <ArrowRight className="h-4 w-4 text-[#64748B] transition-transform group-hover:translate-x-0.5 group-hover:text-[#1338BE]" />
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>

        <TrackShopCta variant="showcase" />
      </main>
    );
  }

  // Order tokens start with 'o' (and have unguessable random bytes).
  if (lookup.kind === "order_token") {
    const order = await getPublicOrderByToken(lookup.token);
    if (order) {
      const contacts = await getPublicShopContacts();
      return <OrderTrackingView order={order} contacts={contacts} />;
    }
  }

  const lookupToken = lookup.token;

  const PUBLIC_REPAIR_SELECT =
    "id, tracking_token, public_token, status, device_name, device_imei, issue, price, estimated_completion, warranty_months, np_ttn, device_condition_photos, created_at, customers(name)";

  // Default behavior: try secret public_token first, then fallback to receipt tracking_token (e.g. 0146)
  const { data: byPublicToken } = await supabase
    .from("repairs")
    .select(PUBLIC_REPAIR_SELECT)
    .eq("public_token", lookupToken)
    .maybeSingle();

  let repair = byPublicToken;

  if (!repair) {
    const receiptCandidates = getReceiptTrackingCandidates(lookupToken);
    if (receiptCandidates.length > 0) {
      const { data: byTrackingToken } = await supabase
        .from("repairs")
        .select(PUBLIC_REPAIR_SELECT)
        .in("tracking_token", receiptCandidates)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      repair = byTrackingToken;
    }
  }

  if (!repair) {
    // Fallback check for order token if it didn't start with 'o'
    if (lookup.kind !== "order_token") {
      const order = await getPublicOrderByToken(lookupToken);
      if (order) {
        const contacts = await getPublicShopContacts();
        return <OrderTrackingView order={order} contacts={contacts} />;
      }
    }
    notFound();
  }

  const [npStatus, statusLogRes, contacts] = await Promise.all([
    repair.np_ttn ? trackTTN(repair.np_ttn) : Promise.resolve(null),
    supabase
      .from("repair_status_log")
      .select("*")
      .eq("repair_id", repair.id)
      .eq("is_customer_visible", true)
      .order("created_at"),
    getPublicShopContacts(),
  ]);

  const statusLog = (statusLogRes.data ?? []).map((log) => ({
    ...log,
    notes: sanitizePublicRepairLogNote(log.notes),
  }));
  const workshopMessages = statusLog
    .filter((log) => log.from_status === log.to_status && Boolean(log.notes))
    .slice()
    .reverse();
  const statusHistory = statusLog.filter(
    (log) => log.from_status !== log.to_status || !log.notes,
  );
  const repairSteps = getRepairTrackingSteps(repair.status);
  const stageHint = REPAIR_STAGE_HINTS[repair.status] ?? null;

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6 sm:py-10">
      {/* Light Double-Bezel Telemetry Hero */}
      <section className="mm-bezel">
        <div className="mm-bezel-core p-5 sm:p-7">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <BackToTrackLink label="Перевірити іншу заявку" />
            <span className="rounded-full bg-[#EDF1FA] px-3 py-1 text-xs font-semibold text-[#0B1220] tabular-nums">
              Квитанція #{repair.tracking_token}
            </span>
          </div>

          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div className="space-y-1">
              <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#0B1220] sm:text-3xl">
                {repair.device_name}
              </h1>
              <p className="text-xs text-[#475569] tabular-nums sm:text-sm">
                Прийнято {formatDateUk(repair.created_at)}
                {repair.customers?.name ? ` · ${repair.customers.name}` : ""}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 sm:flex-col sm:items-end sm:gap-1.5">
              <StatusPill map={repairStatusPublic} value={repair.status} dot />
              {repair.price > 0 && (
                <p className="font-display text-2xl font-extrabold text-[#0B1220] tabular-nums sm:text-3xl">
                  {uah(repair.price)}
                </p>
              )}
            </div>
          </div>

          {repair.status === "cancelled" ? (
            <div className="mt-6 flex items-start gap-3 rounded-2xl border border-[#DC2626]/25 bg-[#FEF2F2] p-4 text-[#DC2626]">
              <IconWarning size={20} className="mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-semibold">
                  Заявку на ремонт скасовано
                </p>
                <p className="mt-0.5 text-xs text-[#475569]">
                  Якщо маєте питання щодо пристрою або деталей, зв&apos;яжіться з
                  нашим сервісним центром.
                </p>
              </div>
            </div>
          ) : (
            <HeroStepper steps={repairSteps} ariaLabel="Етапи ремонту" />
          )}
        </div>
      </section>

      {/* Balanced 12-Column Body */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Primary Column */}
        <div className="flex flex-col gap-6 lg:col-span-7">
          {/* Workshop Messages — promoted to top inside double-bezel highlight */}
          {workshopMessages.length > 0 && (
            <section className="mm-bezel">
              <div className="mm-bezel-core p-5 sm:p-6">
                <div className="mb-4 flex items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EEF3FF] text-[#1338BE]">
                    <MessageSquare className="h-4 w-4" />
                  </span>
                  <h2 className="font-display text-base font-bold tracking-tight text-[#0B1220]">
                    Повідомлення від майстерні
                  </h2>
                </div>

                <div className="space-y-3">
                  {workshopMessages.map((msg, idx) => (
                    <div
                      key={msg.id}
                      className={cn(
                        "rounded-2xl border px-4 py-3",
                        idx === 0
                          ? "border-[#1338BE]/25 bg-[#EEF3FF]/60"
                          : "border-[#E6ECF5] bg-[#F6F8FC]",
                      )}
                    >
                      <p className="text-[11px] font-medium text-[#475569] tabular-nums">
                        {formatDateTimeUk(msg.created_at)}
                      </p>
                      <p className="mt-1 text-sm leading-relaxed text-[#0B1220]">
                        {msg.notes}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )}

          {/* Repair Specs Card — stretches cleanly when alone, includes stage hint */}
          <section className="flex flex-1 flex-col justify-between gap-4 rounded-[1.75rem] border border-[#DDE4F0] bg-white p-5 sm:p-6">
            <div>
              <div className="mb-4 flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EDF1FA] text-[#1338BE]">
                  <IconRepair className="h-4 w-4" />
                </span>
                <h2 className="font-display text-base font-bold tracking-tight text-[#0B1220]">
                  Деталі ремонту
                </h2>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div className="rounded-2xl border border-[#E6ECF5] bg-[#F6F8FC] p-3.5 sm:col-span-2">
                  <p className="text-xs text-[#475569]">Заявлена проблема</p>
                  <p className="mt-1 text-sm font-semibold text-[#0B1220]">
                    {repair.issue}
                  </p>
                </div>

                <div className="rounded-2xl border border-[#E6ECF5] bg-[#F6F8FC] p-3.5">
                  <p className="text-xs text-[#475569]">Дата приймання</p>
                  <p className="mt-1 text-sm font-semibold text-[#0B1220] tabular-nums">
                    {formatDateUk(repair.created_at)}
                  </p>
                </div>

                <div className="rounded-2xl border border-[#E6ECF5] bg-[#F6F8FC] p-3.5">
                  <p className="text-xs text-[#475569]">Вартість робіт</p>
                  <p className="mt-1 text-sm font-bold text-[#0B1220] tabular-nums">
                    {repair.price > 0
                      ? uah(repair.price)
                      : "Уточнюється після діагностики"}
                  </p>
                </div>

                {repair.device_imei && (
                  <div className="rounded-2xl border border-[#E6ECF5] bg-[#F6F8FC] p-3.5">
                    <p className="text-xs text-[#475569]">IMEI / Серійний</p>
                    <p className="mt-1 font-mono text-xs font-semibold text-[#0B1220]">
                      {repair.device_imei}
                    </p>
                  </div>
                )}

                {repair.estimated_completion && (
                  <div className="rounded-2xl border border-[#E6ECF5] bg-[#F6F8FC] p-3.5">
                    <p className="text-xs text-[#475569]">Орієнтовна дата</p>
                    <p className="mt-1 text-sm font-semibold text-[#0B1220] tabular-nums">
                      {formatDateUk(repair.estimated_completion)}
                    </p>
                  </div>
                )}

                {/* `completed` — архівний статус старих ремонтів, теж завершених. */}
                {shouldShowRepairWarranty(
                  repair.status,
                  repair.warranty_months,
                ) && (
                  <div className="rounded-2xl border border-[#16A34A]/25 bg-[#F1F8DC] p-3.5 sm:col-span-2">
                    <p className="text-xs text-[#475569]">Гарантія на ремонт</p>
                    <p className="mt-1 flex items-center gap-1.5 text-sm font-bold text-[#16A34A] tabular-nums">
                      <ShieldCheck className="h-4 w-4 shrink-0" />
                      <span>{repair.warranty_months} міс.</span>
                    </p>
                  </div>
                )}

                {repair.np_ttn && (
                  <div className="sm:col-span-2">
                    <NovaPoshtaWidget
                      ttn={repair.np_ttn}
                      initialStatus={npStatus}
                    />
                  </div>
                )}
              </div>
            </div>

            {stageHint && (
              <div className="flex items-start gap-3 rounded-2xl border border-[#DDE4F0] bg-[#EEF3FF]/65 p-4">
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white text-[#1338BE] ring-1 ring-[#DDE4F0]">
                  <Clock className="h-3.5 w-3.5" />
                </span>
                <p className="text-xs leading-relaxed text-[#475569]">
                  <span className="font-semibold text-[#0B1220]">
                    Що відбувається зараз:{" "}
                  </span>
                  {stageHint}
                </p>
              </div>
            )}
          </section>

          {/* Intake Photos */}
          {repair.device_condition_photos &&
            repair.device_condition_photos.length > 0 && (
              <section className="rounded-[1.75rem] border border-[#DDE4F0] bg-white p-5 sm:p-6">
                <div className="mb-4 flex items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EDF1FA] text-[#1338BE]">
                    <Camera className="h-4 w-4" />
                  </span>
                  <h2 className="font-display text-base font-bold tracking-tight text-[#0B1220]">
                    Фото пристрою на момент приймання
                  </h2>
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {repair.device_condition_photos.map(
                    (url: string, i: number) => (
                      <div
                        key={i}
                        className="aspect-square overflow-hidden rounded-2xl border border-[#E6ECF5] bg-[#F6F8FC]"
                      >
                        <img
                          src={url}
                          alt={`Фото пристрою при прийманні ${i + 1}`}
                          className="h-full w-full object-cover"
                        />
                      </div>
                    ),
                  )}
                </div>
              </section>
            )}

          {/* Status History Timeline */}
          {statusHistory.length > 0 && (
            <section className="rounded-[1.75rem] border border-[#DDE4F0] bg-white p-5 sm:p-6">
              <h2 className="mb-4 font-display text-base font-bold tracking-tight text-[#0B1220]">
                Історія статусів
              </h2>
              <div className="relative">
                <div className="absolute left-[7px] top-1.5 h-[calc(100%-12px)] w-px bg-[#DDE4F0]" />
                <div className="space-y-5">
                  {statusHistory.map((log) => (
                    <div key={log.id} className="flex gap-3">
                      <div className="relative z-10 mt-1.5 h-3.5 w-3.5 shrink-0 rounded-full border-2 border-[#1338BE] bg-white" />
                      <div>
                        <p className="text-xs text-[#475569] tabular-nums">
                          {formatDateTimeUk(log.created_at)}
                        </p>
                        <p className="text-sm font-semibold text-[#0B1220]">
                          {labelOf(repairStatusPublic, log.to_status).label}
                        </p>
                        {log.notes && (
                          <p className="mt-0.5 text-xs text-[#475569]">
                            {log.notes}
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

        {/* Right Balanced Column: Support */}
        <aside className="lg:col-span-5">
          <SupportCard
            title="Потрібна консультація щодо ремонту?"
            subtitle={`Зв'яжіться з менеджером нашого сервісного центру ${contacts.company_name}`}
            contacts={contacts}
            fillHeight={
              workshopMessages.length === 0 &&
              (!repair.device_condition_photos ||
                repair.device_condition_photos.length === 0) &&
              statusHistory.length === 0
            }
          />
        </aside>
      </div>

      {/* Full-width Shop CTA */}
      {repair.status !== "cancelled" && <TrackShopCta variant="showcase" />}
    </main>
  );
}
