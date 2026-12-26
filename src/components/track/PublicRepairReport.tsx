import Image from "next/image";
import { RepairProgress } from "./RepairProgress";
import { repairUpdate } from "@/lib/repair-followup";
import { maskRepairOwner, maskRepairSerial } from "@/lib/repair-tracking";
import { notFound } from "next/navigation";
import { Camera, Clock, MessageSquare, ShieldCheck } from "lucide-react";
import { IconRepair, IconWarning } from "@/components/icons";
import { RepairDeviceIllustration } from "@/components/track/RepairDeviceIllustration";
import { TrackShopCta } from "@/components/track/TrackShopCta";
import {
  BackToTrackLink,
  formatDateTimeUk,
  formatDateUk,
  HeroStepper,
  SupportCard,
} from "@/components/track/TrackingPresentation";
import NovaPoshtaWidget from "@/components/ui/NovaPoshtaWidget";
import { StatusPill } from "@/components/ui/StatusPill";
import { getPublicShopContacts } from "@/lib/data-shop";
import { labelOf, repairStatusPublic } from "@/lib/domain-labels";
import {
  revokedRepairIds,
  applyActiveCarePromotion,
  READY_REPAIR_STATUSES,
} from "@/lib/client-passport";
import {
  buildMarketingOffers,
  extractReplacedModules,
} from "@/lib/repair-modules";
import {
  getRepairTrackingSteps,
  isCareRepairToken,
  sanitizePublicRepairLogNote,
  shouldShowRepairWarranty,
} from "@/lib/repair-tracking";
import { trackTTN } from "@/lib/services/nova-poshta";
import { createAdminClient } from "@/lib/supabase/admin";
import { cn } from "@/lib/utils/cn";
import { uah } from "@/lib/utils/money";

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
  completed: "Ремонт успішно завершено та видано власнику. Дякуємо за довіру!",
};

export async function PublicRepairReport({
  token,
  care = false,
}: {
  token: string;
  care?: boolean;
}) {
  if (!isCareRepairToken(token)) notFound();

  const supabase = createAdminClient();
  const { data: repair, error } = await supabase
    .from("repairs")
    .select(
      "id, source, tracking_token, status, device_name, device_imei, issue, issue_nodes, diagnosis_result, price, estimated_completion, warranty_months, np_ttn, device_condition_photos, created_at, customers(name)",
    )
    .eq("public_token", token)
    .maybeSingle();

  if (error) throw error;
  if (!repair) notFound();

  if ((await revokedRepairIds(supabase, [repair.id])).has(repair.id))
    notFound();

  const [npStatus, statusLogRes, contacts, repairPartsRes, followup] =
    await Promise.all([
      repair.np_ttn ? trackTTN(repair.np_ttn) : Promise.resolve(null),
      supabase
        .from("repair_status_log")
        .select("id, from_status, to_status, notes, created_at")
        .eq("repair_id", repair.id)
        .eq("is_customer_visible", true)
        .order("created_at"),
      getPublicShopContacts(),
      supabase
        .from("repair_parts")
        .select("quantity, parts(name, type, origin_type)")
        .eq("repair_id", repair.id),
      supabase
        .from("repair_followups")
        .select(
          "revision, next_contact_at, waiting_part, approval_channel, approved_price, approved_at, received_at",
        )
        .eq("repair_id", repair.id)
        .maybeSingle(),
    ]);

  const replacedModules = extractReplacedModules({
    partsRows: repairPartsRes.data ?? [],
    issueNodes: repair.issue_nodes,
    issueText: repair.issue,
  });

  const baseMarketing = buildMarketingOffers({
    passportType: "repair",
    deviceTitle: repair.device_name,
    replacedNodes: replacedModules.filter((m) => !m.reportedOnly).map((m) => m.node),
  });
  const repairMarketing = await applyActiveCarePromotion(
    supabase,
    baseMarketing,
    {
      passportType: "repair",
      hasCompletedRepair: READY_REPAIR_STATUSES.has(repair.status),
    },
  );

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
  const update = repairUpdate(repair, followup.data, new Date().getTime());
  const repairSteps = getRepairTrackingSteps(repair.status);
  const stageHint = update.booked
    ? null
    : (REPAIR_STAGE_HINTS[repair.status] ?? null);

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6 sm:py-10">
      {/* Light Double-Bezel Telemetry Hero */}
      <section className="mm-bezel">
        <div className="mm-bezel-core p-5 sm:p-7">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            {care ? (
              <BackToTrackLink label="MobiMarket Care" href="/care" />
            ) : (
              <BackToTrackLink label="Перевірити іншу заявку" />
            )}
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
                {repair.source === "site_booking" ? "Заявка від" : "Прийнято"}{" "}
                {formatDateUk(repair.created_at)}
                {repair.customers?.name
                  ? ` · ${maskRepairOwner(repair.customers.name)}`
                  : ""}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 sm:flex-col sm:items-end sm:gap-1.5">
              {update.booked ? (
                <span className="text-sm font-semibold text-[#1338BE]">
                  Запис на ремонт
                </span>
              ) : (
                <StatusPill
                  map={repairStatusPublic}
                  value={repair.status}
                  dot
                />
              )}
              {repair.price > 0 && (
                <p className="font-display text-2xl font-extrabold text-[#0B1220] tabular-nums sm:text-3xl">
                  {uah(repair.price)}
                </p>
              )}
            </div>
          </div>

          <RepairProgress update={update} />
          {repair.status === "cancelled" ? (
            <div className="mt-6 flex items-start gap-3 rounded-2xl border border-[#DC2626]/25 bg-[#FEF2F2] p-4 text-[#DC2626]">
              <IconWarning size={20} className="mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-semibold">
                  Заявку на ремонт скасовано
                </p>
                <p className="mt-0.5 text-xs text-[#475569]">
                  Якщо маєте питання щодо пристрою або деталей, зв&apos;яжіться
                  з нашим сервісним центром.
                </p>
              </div>
            </div>
          ) : (
            !update.booked && (
              <HeroStepper steps={repairSteps} ariaLabel="Етапи ремонту" />
            )
          )}
        </div>
      </section>

      {/* Balanced 12-Column Body */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Primary Column */}
        <div className="flex flex-col gap-6 lg:col-span-7">
          {(care
            ? READY_REPAIR_STATUSES.has(repair.status)
            : !update.booked && repair.status !== "cancelled") &&
            (replacedModules.length > 0 ||
              Boolean(repair.diagnosis_result)) && (
              <RepairDeviceIllustration
                deviceName={repair.device_name}
                trackingToken={repair.tracking_token}
                modules={replacedModules}
                diagnosisResult={repair.diagnosis_result}
              />
            )}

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
                      {maskRepairSerial(repair.device_imei)}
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
                        className="relative aspect-square overflow-hidden rounded-2xl border border-[#E6ECF5] bg-[#F6F8FC]"
                      >
                        <Image
                          fill
                          unoptimized
                          referrerPolicy="no-referrer"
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
      {repair.status !== "cancelled" && (
        <TrackShopCta
          variant="showcase"
          deviceName={repair.device_name}
          isFinished={READY_REPAIR_STATUSES.has(repair.status)}
          marketing={repairMarketing}
        />
      )}
    </main>
  );
}
