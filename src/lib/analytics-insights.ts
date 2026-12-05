import { uah, signedPct } from "./utils/money";
import { pluralUk } from "./utils/plural";

export type InsightTone = "danger" | "warning" | "success" | "info";

export interface AnalyticsInsight {
  id: string;
  aspect: string;
  tone: InsightTone;
  title: string;
  metric: string;
  target?: string;
  description: string;
  href: string;
  ctaLabel: string;
}

export interface InsightsInput {
  revenue: number;
  grossProfit: number;
  netProfit: number;
  netMargin: number;
  netProfitDeltaPct: number | null;
  expenses: number;
  discountTotal: number;
  discountedSalesCount: number;
  salesCount: number;
  avgUpt: number;
  opexTopCategory: { name: string; amount: number; pct: number } | null;
  staleOver30Count: number;
  staleOver30Capital: number;
  devicesInStockValue: number;
  criticalStockoutsCount: number;
  anomaliesCount: number;
  overdueRepairsCount: number;
  warrantyRepairsCount: number;
  completedRepairsCount: number;
  refundCount: number;
  refundAmount: number;
  refundRatePct: number;
  unpaidRepairsCount: number;
  unpaidRepairsDebt: number;
  writeOffsValue: number;
  writeOffsCount: number;
  deferredPartsDebt: number;
  safeHalfDriftCount: number;
  profitFund: number;
  launchPaidTotal: number;
  launchPaybackPct: number;
}

const TONE_PRIORITY: Record<InsightTone, number> = {
  danger: 0,
  warning: 1,
  info: 2,
  success: 3,
};

export function buildAnalyticsInsights(input: InsightsInput): AnalyticsInsight[] {
  const out: AnalyticsInsight[] = [];

  // 0. Критично: Розбіжність половин сейфу (готівка / безготівка)
  if (input.safeHalfDriftCount > 0) {
    out.push({
      id: "safe-drift",
      aspect: "Скарбниця",
      tone: "danger",
      title: "Розбіжність половин сейфу",
      metric: `${input.safeHalfDriftCount} ${pluralUk(input.safeHalfDriftCount, "сейф", "сейфи", "сейфів")}`,
      target: "Норма: 0 розбіжностей",
      description: "Баланс готівки або безготівки в сейфі не збігається з реєстром операцій.",
      href: "/admin/finance",
      ctaLabel: "Звірити каси →",
    });
  }

  // 1. Аспект: Анти-аномалії маржі та знижок
  if (input.anomaliesCount > 0) {
    out.push({
      id: "anomalies",
      aspect: "Маржа",
      tone: "danger",
      title: "Аномалії в чеках",
      metric: `${input.anomaliesCount} ${pluralUk(input.anomaliesCount, "чек", "чеки", "чеків")}`,
      target: "Ціль: 0",
      description: "Продажі зі збитком, маржею < 5% або знижкою від 15%.",
      href: "/admin/sales",
      ctaLabel: "Перевірити продажі →",
    });
  }

  // 2. Аспект: Дебіторка виданих ремонтів
  if (input.unpaidRepairsDebt > 0) {
    out.push({
      id: "unpaid-repairs",
      aspect: "Дебіторка",
      tone: "warning",
      title: "Неоплачені видані ремонти",
      metric: uah(input.unpaidRepairsDebt),
      target: "Норма: 0 ₴",
      description: `${input.unpaidRepairsCount} ${pluralUk(input.unpaidRepairsCount, "ремонт", "ремонти", "ремонтів")} вже видано клієнтам без повної оплати.`,
      href: "/admin/repairs",
      ctaLabel: "Перевірити борги →",
    });
  }

  // 3. Аспект: Повернення товарів
  if (input.refundCount > 0) {
    out.push({
      id: "refunds",
      aspect: "Якість",
      tone: input.refundRatePct >= 8 ? "danger" : input.refundRatePct >= 3 ? "warning" : "info",
      title: "Повернення продажів",
      metric: `${input.refundRatePct}% (${uah(input.refundAmount)})`,
      target: "Норма: < 3%",
      description: `${input.refundCount} ${pluralUk(input.refundCount, "повернення", "повернення", "повернень")} за обраний період.`,
      href: "/admin/sales",
      ctaLabel: "Дивитись причини →",
    });
  }

  // 4. Аспект: Завислий капітал > 30 днів
  if (input.staleOver30Count >= 2 && input.staleOver30Capital > 0) {
    const share =
      input.devicesInStockValue > 0
        ? Math.round((input.staleOver30Capital / input.devicesInStockValue) * 100)
        : 0;
    out.push({
      id: "stale-capital",
      aspect: "Капітал",
      tone: "warning",
      title: "Завислий склад > 30 дн",
      metric: uah(input.staleOver30Capital),
      target: "Норма: < 20% вітрини",
      description: `${input.staleOver30Count} ${pluralUk(input.staleOver30Count, "пристрій", "пристрої", "пристроїв")} (${share}% вітрини) чекають продажу понад місяць.`,
      href: "/admin/analytics?tab=inventory",
      ctaLabel: "Відкрити Aging →",
    });
  }

  // 5. Аспект: OPEX-навантаження на виторг
  if (input.expenses > 0 && input.revenue > 0) {
    const opexRatio = Math.round((input.expenses / input.revenue) * 100);
    const topHint = input.opexTopCategory
      ? ` Головна стаття: ${input.opexTopCategory.name} (${input.opexTopCategory.pct}%).`
      : "";
    out.push({
      id: "opex-ratio",
      aspect: "Витрати",
      tone: opexRatio >= 35 ? "warning" : "info",
      title: "Тиск OPEX на виторг",
      metric: `${opexRatio}% виторгу`,
      target: "Норма: < 30%",
      description: `Операційні витрати ${uah(input.expenses)} при чистій маржі ${input.netMargin}%.${topHint}`,
      href: "/admin/finance",
      ctaLabel: "Деталі витрат →",
    });
  }

  // 6. Аспект: Списання зі складу
  if (input.writeOffsValue > 0) {
    out.push({
      id: "write-offs",
      aspect: "Втрати",
      tone: input.writeOffsValue >= 2000 ? "warning" : "info",
      title: "Списання зі складу",
      metric: uah(input.writeOffsValue),
      target: "Ціль: 0 ₴",
      description: `Зафіксовано ${input.writeOffsCount} ${pluralUk(input.writeOffsCount, "операцію", "операції", "операцій")} списання або уцінки за період.`,
      href: "/admin/analytics?tab=inventory",
      ctaLabel: "Аналіз складу →",
    });
  }

  // 7. Аспект: Дефіцит складу (Stockout)
  if (input.criticalStockoutsCount > 0) {
    out.push({
      id: "stockout",
      aspect: "Склад",
      tone: "warning",
      title: "Критичний дефіцит SKU",
      metric: `${input.criticalStockoutsCount} ${pluralUk(input.criticalStockoutsCount, "позиція", "позиції", "позицій")}`,
      target: "Ціль: 0 критичних",
      description: "Запасів вистачить менш ніж на тиждень при поточному темпі попиту.",
      href: "/admin/analytics?tab=inventory",
      ctaLabel: "План закупівель →",
    });
  }

  // 8. Аспект: Сервіс / Гарантії та прострочення
  if (input.overdueRepairsCount > 0 || (input.completedRepairsCount >= 3 && input.warrantyRepairsCount > 0)) {
    const warrantyPct =
      input.completedRepairsCount > 0
        ? Math.round((input.warrantyRepairsCount / input.completedRepairsCount) * 100)
        : 0;
    out.push({
      id: "service-sla",
      aspect: "Сервіс",
      tone: input.overdueRepairsCount >= 3 || warrantyPct >= 15 ? "warning" : "info",
      title: input.overdueRepairsCount > 0 ? "Прострочені ремонти" : "Гарантійне навантаження",
      metric:
        input.overdueRepairsCount > 0
          ? `${input.overdueRepairsCount} в роботі`
          : `${warrantyPct}% гарантій`,
      target: input.overdueRepairsCount > 0 ? "Норма: 0 прострочень" : "Норма: < 10%",
      description:
        input.overdueRepairsCount > 0
          ? `Перевищили плановий термін видачі. Гарантійних за період: ${input.warrantyRepairsCount}.`
          : `${input.warrantyRepairsCount} гарантійних звернень за обраний період.`,
      href: "/admin/analytics?tab=repairs",
      ctaLabel: "Аналітика сервісу →",
    });
  }

  // 9. Аспект: Витік знижок або розмір кошика (UPT)
  if (input.salesCount >= 3 && input.discountTotal > 0 && input.grossProfit > 0) {
    const shareOfProfit = Math.round((input.discountTotal / input.grossProfit) * 100);
    if (shareOfProfit >= 5) {
      out.push({
        id: "discount-leak",
        aspect: "Продажі",
        tone: shareOfProfit >= 15 ? "warning" : "info",
        title: "Знижки з’їли маржу",
        metric: `−${uah(input.discountTotal)}`,
        target: "Норма: < 10% прибутку",
        description: `У ${input.discountedSalesCount} чеках (це ${shareOfProfit}% валового прибутку). Глибина чека: ${input.avgUpt.toFixed(1)} од.`,
        href: "/admin/sales",
        ctaLabel: "Перевірити чеки →",
      });
    }
  }

  // 10. Аспект: Борг постачальникам або окупність запуску
  if (input.deferredPartsDebt > 0) {
    out.push({
      id: "deferred-debt",
      aspect: "Зобов’язання",
      tone: "info",
      title: "Борг по запчастинах",
      metric: uah(input.deferredPartsDebt),
      description: "Відтерміновані платежі постачальникам, які треба закрити з обігових коштів.",
      href: "/admin/inventory/purchases",
      ctaLabel: "Закупівлі →",
    });
  } else if (input.launchPaidTotal > 0) {
    out.push({
      id: "launch-payback",
      aspect: "Окупність",
      tone: input.launchPaybackPct >= 100 ? "success" : "info",
      title: "Окупність інвестицій запуску",
      metric: `${input.launchPaybackPct}%`,
      target: "Ціль: 100%",
      description:
        input.profitFund > 0
          ? `У фонді власників доступно ${uah(input.profitFund)} до розподілу.`
          : `Сплачено інвестицій: ${uah(input.launchPaidTotal)}.`,
      href: "/admin/store-launch",
      ctaLabel: "Запуск магазину →",
    });
  }

  // 11. Аспект: Фінансовий моментум vs попередній період
  if (input.netProfitDeltaPct !== null) {
    const positive = input.netProfitDeltaPct >= 0;
    out.push({
      id: "momentum",
      aspect: "Динаміка",
      tone: positive ? "success" : "warning",
      title: positive ? "Приріст чистого прибутку" : "Просідання прибутку",
      metric: signedPct(input.netProfitDeltaPct),
      description: `Порівняно з попереднім аналогічним періодом. Чистий результат: ${uah(input.netProfit)}.`,
      href: "/admin/days",
      ctaLabel: "Розбір по днях →",
    });
  }

  if (out.length === 0 && input.revenue > 0) {
    out.push({
      id: "healthy",
      aspect: "Статус",
      tone: "success",
      title: "Показники в межах норми",
      metric: uah(input.netProfit),
      target: "Усі метрики в нормі",
      description: "Аномалій маржі та критичних відхилень за обраний період не виявлено.",
      href: "/admin/days",
      ctaLabel: "Звіти по днях →",
    });
  }

  return out
    .sort((a, b) => TONE_PRIORITY[a.tone] - TONE_PRIORITY[b.tone])
    .slice(0, 6);
}
