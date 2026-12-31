import { createClient } from "./supabase/server";
import { filterActiveAccounts, isCashless, splitByKind } from "@/lib/utils/finance";
import { dayKey } from "./utils/day";
import { getSettings, type OwnerAccrualFreeze } from "./data-settings";
import { supabaseCast } from "./utils/supabase";
import { loadDataset, type LoadedDataset } from "./profit-dataset";
import {
  comparisonFor,
  computeAverages,
  dailySeries,
  datasetWindowStart,
  floorAtEpoch,
  resolveRange,
  sliceExpenses,
  sliceProfit,
  chartWindow,
  hourlyProfitSeries,
  itemCost,
  LEDGER_MAX_DAYS,
  type AveragesTotals,
  type Comparison,
  type DatedRepair,
  type DatedSale,
  type DayPoint,
  type HourlyPoint,
  type ProfitDataset,
  type ProfitResult,
  type RangePreset,
  PARTNER_SHARE,
} from "./profit";

export { PARTNER_SHARE };

/**
 * Вікно, за яким рахується щоденний темп витрат.
 *
 * Тридцять днів — компроміс: коротше вікно стрибає від однієї великої покупки,
 * довше не помічає, що витрати змінились. Магазин молодший за вікно —
 * `floorAtEpoch` обріже його до епохи, і темп рахуватиметься за фактичними
 * днями роботи, а не за вигаданими тридцятьма.
 */
const OPEX_WINDOW_DAYS = 30;

/**
 * Витрати, більші за це, у щоденний темп не входять.
 *
 * Купівля вітрини за 60 000 ₴ — не щоденна витрата, і розмазувати її по днях
 * означало б стверджувати, що магазин палить по дві тисячі на добу. Такі
 * покупки видно окремо в русі грошей і в містку «прибуток → гроші».
 */
const OPEX_BURST_CUTOFF = 50000;

export interface OwnerShare {
  id: string;
  name: string;
  /** Це рядок поточного користувача — UI підсвічує його. */
  isMe: boolean;
  /** Загальна нарахована частка цього власника. */
  accrued: number;
  withdrawn: number;
  /** Нараховано − вилучено. Від'ємне означає, що власник узяв наперед. */
  available: number;
  /** Чи заморожені нарахування цьому власнику. */
  isFrozen?: boolean;
}

export interface WithdrawalEntry {
  id: string;
  at: string;
  amount: number;
  ownerName: string;
  ownerId: string | null;
  isMe: boolean;
  /** Взято повз сейф ЧП — аванс. Див. `advances` у `PartnerLedger`. */
  isAdvance: boolean;
  sourceName: string;
  sourceType: "safe" | "cash_register" | "unknown";
  paymentMethod: "cash" | "cashless" | null;
  description: string | null;
}

export interface DistributionOwnerShare {
  ownerId: string;
  ownerName: string;
  isMe: boolean;
  shareAmount: number;
}

export interface DistributionHistoryEntry {
  id: string;
  at: string;
  /** Повна сума, яка пішла на розподіл із загальної каси (або в сейф ЧП). */
  totalFromRegister: number;
  /** Баланс каси-джерела ДО розподілу (якщо зафіксовано в транзакції). */
  registerBalanceBefore: number | null;
  /** Баланс каси-джерела ПІСЛЯ розподілу (якщо зафіксовано в транзакції). */
  registerBalanceAfter: number | null;
  /** Сума, що потрапила безпосередньо в касу/пул чистого прибутку (частки власників). */
  profitAmount: number | null;
  /** Сума, спрямована у фонд реінвесту (якщо був спліт-розподіл). */
  reinvestAmount: number | null;
  registerName: string;
  paymentMethod: "cash" | "cashless" | null;
  createdByName: string;
  description: string | null;
  /** Джерело запису: прямий переказ у сейф ЧП чи розподіл із каси. */
  kind: "safe_inflow" | "register_split";
  /** Кому яка частка нарахувалась із цього розподілу. */
  ownerShares: DistributionOwnerShare[];
}

export interface CheckProfitDistributionEntry {
  id: string;
  at: string;
  kind: "sale" | "repair";
  href: string;
  itemsCount: number;
  /** Повна сума чеку (обсяг грошей від клієнта). */
  checkAmount: number;
  /** Собівартість товарів/запчастин. */
  costAmount: number;
  /** Маржа (заробіток до поділу на реінвест і прибуток). */
  marginAmount: number;
  /** Частина, що пішла в оборот/реінвест (собівартість + % маржі). */
  reinvestAmount: number;
  /** Сума, яка пішла безпосередньо в касу прибутку. */
  profitPoolAmount: number;
  /** Який % від суми чеку пішов у касу прибутку (напр. 45%). */
  profitShareOfCheckPct: number;
  /** Який % від маржі йде в касу прибутку (налаштований). */
  profitShareOfMarginPct: number;
  /** Кому яка частка нарахувалась (50/50 від profitPoolAmount). */
  ownerShares: DistributionOwnerShare[];
}

export interface PartnerLedger {
  /**
   * База нарахування: усе, що зараз лежить у сейфі ЧП, плюс зняте З НЬОГО.
   * Тобто скільки чистого прибутку взагалі дійшло до сейфа й не витрачено
   * повз частки. Аванси (`advances`) сюди не входять — вони через сейф не
   * проходили.
   */
  accrualBase: number;
  /** 50% від бази. Однакова для обох власників. */
  accruedPerOwner: number;
  /** Обидва власники, поточний користувач першим. */
  owners: OwnerShare[];
  /** Історія зняттів частки, найновіші першими. */
  withdrawals: WithdrawalEntry[];
  /** Історія розподілів коштів із загальної каси у пул власників, найновіші першими. */
  distributions: DistributionHistoryEntry[];
  /** Детальна історія нарахувань у касу прибутку від кожного чеку (продажі/ремонти). */
  checkDistributions: CheckProfitDistributionEntry[];
  /** Поточні налаштовані відсотки розподілу маржі (Реінвест / Прибуток). */
  distributionRates: { reinvestPercent: number; profitPercent: number };
  /**
   * Історичні зняття частки просто з каси, повз сейф ЧП, разом. Такі гроші
   * ніколи не потрапляли в сейф, тож базу не збільшують, але проти власника
   * рахуються — це аванс, взятий наперед. Нових бути не може:
   * `withdraw_owner_share` тепер приймає джерелом лише сейф ЧП.
   */
  advances: number;
  /** Скільки грошей узагалі завели в сейф ЧП. Довідково. */
  totalDistributed: number;
  /**
   * Скільки лежить у сейфі зараз. Сума залишків обох власників дорівнює
   * `safeBalance − advances`.
   */
  safeBalance: number;
  /**
   * Зароблено чистими від епохи. Довідково — показує розрив між заробленим і
   * тим, що справді розподілили в сейф. У нарахування НЕ входить.
   */
  totalNet: number;
  /**
   * Вибірка не дотяглася до епохи (магазин працює довше за `LEDGER_MAX_DAYS`),
   * тож `totalNet` занижений. На нарахування не впливає.
   */
  approximate: boolean;
}

export interface TodayReceiptRow {
  id: string;
  at: string;
  amount: number;
  kind: "sale" | "repair";
  title: string;
  subtitle: string | null;
  paymentMethod: "cash" | "card" | "mixed" | "debt";
  href: string;
}

export interface DashboardMoney {
  profit: ProfitResult;
  /** Середні показники з фінансової епохи — рахуються з того самого датасету без дублювання запитів. */
  averages: AveragesTotals | null;
  /** Витрати за обраний період (`expenses.created_at`, той самий діапазон, що й profit). */
  expenses: number;
  /** Сума балансів усіх кас і сейфів (готівка + безготівка). */
  cashTotal: number;
  /**
   * Готівка на руках: готівкові каси плюс ГОТІВКОВІ половини сейфів.
   * Безготівка, розподілена в сейф, сюди не входить — у шухляді її немає.
   */
  cashOnHand: number;
  /** Картка й перекази: рахунок безготівки плюс безготівкові половини сейфів. */
  cashless: number;
  /**
   * На скільки днів вистачить сейфа OPEX при поточному темпі витрат.
   * `null` — витрат за вікном ще не було, тобто рахувати немає з чого.
   */
  runwayDays: number | null;
  /** Середні витрати на день за вікном. Без штучної підлоги: скільки є, стільки й є. */
  dailyOpex: number;
  /** Залишок сейфа OPEX — саме він ділиться, а не всі гроші магазину. */
  opexSafeBalance: number;
  /** Сума витрат, з якої порахований темп. Показується, щоб число можна було перевірити. */
  opexWindowTotal: number;
  /** Ширина вікна в днях — друга половина того самого пояснення. */
  opexWindowDays: number;
  /** Прибуток за поточний місяць — незалежно від обраного пресету. */
  monthProfit: number;
  /** Прибуток за сьогодні — незалежно від обраного пресету. */
  todayProfit: number;
  /** Витрати за поточний місяць — незалежно від обраного пресету. Для футера. */
  monthExpenses: number;
  /**
   * База порівняння для обраного пресету, або `null` коли бази бракує —
   * тоді UI не малює дельту взагалі. Див. `comparisonFor`.
   */
  comparison: Comparison | null;
  /**
   * Ряд під графік за вікном обраного періоду (`chartWindow`). Коротший, якщо
   * епоха ближча за початок вікна.
   */
  series: DayPoint[];
  /** Погодинний ряд прибутку та виторгу за сьогодні (24 години). */
  hourlySeries: HourlyPoint[];
  /** Весь вибраний період по днях. Дні без даних присутні з нулями. */
  daily: DayPoint[];
  /** Обрана дата для перегляду дня (YYYY-MM-DD). */
  selectedDate?: string;
  /**
   * Чеки за сьогодні. Виводяться з того самого датасету, тож окремого запиту
   * не коштують, а виторг тут той самий, що в hero — це один розрахунок.
   */
  todaySales: {
    /** Товарні чеки ПЛЮС видані сьогодні платні ремонти — усі операції дня. */
    count: number;
    /**
     * Виторг дня за всіма категоріями, включно з ремонтами — те саме число,
     * що в hero. Раніше картка ремонти виключала, і два числа на одному екрані
     * законно розходились; тепер розходитись нема чому.
     */
    revenue: number;
    /**
     * Розбивка виторгу дня: готівка, безготівка, борг.
     *
     * Джерел два, бо їх у базі два: у продажів це `payment_splits` чека, у
     * ремонтів — каса, в яку лягла оплата (`transactions.reference_type =
     * 'repair_payment'`), бо методу платежу в ремонті немає взагалі. Без
     * другого джерела ремонт, оплачений карткою, тихо їхав би в готівку —
     * рутинний випадок для сервісу, не крайній.
     *
     * Готівка продажів рахується залишком (`− cardRevenue`), щоб поглинути
     * розподілену знижку; готівка ремонтів — прямою сумою платежів у грошові
     * каси. Що не покрите ні тим, ні тим, — це `debt`.
     */
    cashRevenue: number;
    cardRevenue: number;
    /**
     * Виторг дня, за який гроші ще не прийшли: ремонт видали в борг. Нуль у
     * звичайний день. Не можна складати в готівку — каси за ним порожні.
     */
    debt: number;
    /**
     * Усі операції дня, найновіші першими — без обрізки. Раніше сюди їхали
     * лише чотири останні, і в завантажений день картка мовчки ховала решту
     * за «і ще N»; список коротший за день — це не картка дня.
     * `receipts.length === count` завжди.
     */
    receipts: TodayReceiptRow[];
  };
  /**
   * Частка співвласника — 50% чистого прибутку (маржа − витрати) за
   * фіксованими вікнами. Може бути від'ємною.
   */
  partnerShare: {
    today: { net: number; share: number };
    week: { net: number; share: number };
    month: { net: number; share: number };
  };
  partnerLedger: PartnerLedger;
  profitFund: number;
  cashRegisters: { id: string; name: string; type: string; balance: number }[];
  sources: { id: string; name: string; type: "safe" | "cash_register"; balance: number }[];
  /**
   * Сейфи з половинами балансу — для форми вилучення частки. Окремо від
   * `sources`: там сейфи змішані з касами, у яких поділу немає, а формі
   * половини потрібні, щоб порахувати, скільки покриє сейф ЧП, а скільки
   * доведеться брати авансом.
   */
  withdrawSafes: {
    id: string;
    name: string;
    type: string;
    balance: number;
    cashBalance: number;
    cardBalance: number;
  }[];
  /** Єдине дозволене джерело зняття частки. `null` — сейфа ЧП немає. */
  netProfitSafeId: string | null;
}

export interface RevenueSplit {
  cashRevenue: number;
  cardRevenue: number;
  /**
   * Виторг, за який гроші ще не прийшли: ремонт видали в борг. Нуль у
   * звичайний день. Не можна складати в готівку — каси за ним порожні.
   */
  debt: number;
}

/**
 * Розбивка виторгу вікна: готівка, безготівка, борг.
 *
 * Джерел два, бо їх у базі два: у продажів це `payment_splits` чека, у
 * ремонтів — каса, в яку лягла оплата (`transactions.reference_type =
 * 'repair_payment'`), бо методу платежу в ремонті немає взагалі. Без другого
 * джерела ремонт, оплачений карткою, тихо їхав би в готівку.
 *
 * Платежі ремонтів НЕ фільтруються по вікну навмисно. Ремонт визнається
 * виторгом на видачі, а передоплата могла зайти раніше — розбивка відповідає
 * на «чим за це заплатили», а не «скільки фізично впало в касу того дня». На
 * друге питання відповідає «Гроші в наявності», і воно рахується з кас.
 *
 * Готівка продажів — залишком, щоб поглинути розподілену знижку, якої в
 * спліт-оплатах немає. Готівка ремонтів — прямою сумою платежів.
 */
export async function revenueSplit(
  supabase: Awaited<ReturnType<typeof createClient>>,
  loaded: LoadedDataset,
  saleRows: DatedSale[],
  repairRows: DatedRepair[],
  totalRevenue: number,
  repairRevenue: number,
): Promise<RevenueSplit> {
  const salesCardRevenue = saleRows.reduce(
    (s, r) =>
      s +
      (loaded.paymentSplitsBySale.get(r.id) ?? [])
        .filter((p) => p.method !== "cash")
        .reduce((a, p) => a + p.amount, 0),
    0,
  );

  const cashlessRegisterIds = new Set(
    loaded.cashRegisters.filter((c) => isCashless(c.type)).map((c) => c.id),
  );
  let repairCardRevenue = 0;
  let repairCashRevenue = 0;
  if (repairRows.length > 0) {
    const { data: repairPayments } = await supabase
      .from("transactions")
      .select("amount, to_id")
      .eq("reference_type", "repair_payment")
      .in(
        "reference_id",
        repairRows.map((r) => r.id),
      );
    for (const p of repairPayments ?? []) {
      if (p.to_id && cashlessRegisterIds.has(p.to_id)) repairCardRevenue += p.amount;
      else repairCashRevenue += p.amount;
    }
  }

  const salesCashRevenue = Math.max(0, totalRevenue - repairRevenue - salesCardRevenue);
  const cardRevenue = salesCardRevenue + repairCardRevenue;
  const cashRevenue = salesCashRevenue + repairCashRevenue;

  return {
    cardRevenue,
    cashRevenue,
    debt: Math.max(0, totalRevenue - cardRevenue - cashRevenue),
  };
}

export async function getDashboardMoney(
  preset: RangePreset,
  userId?: string,
  targetDate?: string,
): Promise<DashboardMoney> {
  const supabase = await createClient();
  const now = new Date();
  const settings = await getSettings();
  const epoch = settings.finance_epoch;
  const capitalCategoryId = settings.capital_category_id;

  let targetDayStart: Date;
  let targetDayEnd: Date;
  let selectedDateKey = dayKey(now);

  if (targetDate && /^\d{4}-\d{2}-\d{2}$/.test(targetDate)) {
    const [y, m, d] = targetDate.split("-").map(Number);
    targetDayStart = new Date(y, m - 1, d, 0, 0, 0, 0);
    targetDayEnd = new Date(y, m - 1, d + 1, 0, 0, 0, 0);
    selectedDateKey = targetDate;
  } else {
    const todayRange = resolveRange("today", now);
    targetDayStart = todayRange.start;
    targetDayEnd = todayRange.end;
  }

  // Стадія 1: сейфи. Маленький запит (≤5 рядків), але `netProfitSafeId` з
  // нього потрібен трьом наступним розрахункам — фільтру витрат, OPEX
  // run-rate і леджеру, — тож він мусить бути першим.
  /* Половини `balance_cash` / `balance_cashless` є в базі під CHECK-обмеженням
     `balance = balance_cash + balance_cashless`, але у згенерованих типах їх
     немає — `database.ts` тут навмисно не перегенеровується. Тому каст. */
  const safesRaw = await supabase.from("safes").select("*");
  const safesRes = {
    data: supabaseCast<
      {
        id: string;
        name: string;
        type: string;
        balance: number;
        balance_cash: number | null;
        balance_cashless: number | null;
      }[]
    >(safesRaw.data ?? []),
    error: safesRaw.error,
  };
  const netProfitSafe = (safesRes.data ?? []).find((s) => s.type === "net_profit");
  const netProfitSafeId = netProfitSafe?.id ?? null;
  const netProfitSafeBalance = netProfitSafe?.balance ?? 0;

  // Вікно вибірки: найраніше з усього, що дашборд збирається спитати. Пресети
  // і бази порівняння дає `datasetWindowStart`, але леджер тягне глибше —
  // «нараховано» це 50% чистого прибутку від самої епохи, тож вибірка мусить
  // дотягтися до неї. Верхня межа — завтрашня північ, щоб «сьогодні» влізло
  // цілком.
  //
  // `LEDGER_MAX_DAYS` — стеля, за якою вибірка перестає рости: 400 днів
  // продажів цього магазину це кілька тисяч рядків, далі час відповіді почне
  // псуватись і правильною відповіддю стане денна rollup-таблиця, а не ще
  // ширший запит. Коли стеля спрацювала, леджер позначається `approximate`.
  const todayRange = resolveRange("today", now);
  const anchorNow = targetDate ? targetDayStart : now;
  const capStart = new Date(todayRange.start);
  capStart.setDate(capStart.getDate() - LEDGER_MAX_DAYS);

  const epochDate = epoch ? new Date(epoch) : null;
  const epochValid = epochDate && !Number.isNaN(epochDate.getTime()) ? epochDate : null;
  const ledgerApproximate = !!epochValid && epochValid.getTime() < capStart.getTime();
  const ledgerStart = epochValid
    ? new Date(Math.max(epochValid.getTime(), capStart.getTime()))
    : capStart;

  const rawStart = new Date(
    Math.min(datasetWindowStart(preset, anchorNow).getTime(), ledgerStart.getTime()),
  );
  const window = floorAtEpoch(rawStart, todayRange.end, epoch);

  // Стадія 2 і 3: датасет (одна паралельна пачка + добір собівартостей) разом
  // із транзакціями та власниками для леджера, яким датасет не потрібен.
  //
  // Вилучення частки тягнемо ПО ВСІХ власниках, не лише по поточному: обидва
  // мають бачити, хто скільки і коли взяв.
  //
  // Беремо ВСЕ, що виходить назовні як `distribution`, і не фільтруємо за
  // джерелом. Розділяє форми `buildLedger`: зняття з сейфа ЧП — нормальне,
  // воно й зменшило баланс сейфа; будь-яке інше джерело — аванс, тобто гроші,
  // взяті наперед повз сейф. Вони бази нарахування не збільшують, але проти
  // власника рахуються повністю.
  //
  // Раніше тут стояв фільтр `from_type=cash_register OR from_id=ЧП` — під нього
  // підпадали лише історичні зняття з каси. Аванс, узятий із сейфа OPEX чи
  // Growth, у леджер не потрапляв би взагалі, і «знято власником» показувало б
  // МЕНШЕ, ніж власник насправді взяв. Саме навпаки до того, для чого аванси
  // існують.
  //
  // `reference_type=distribution` відсікає витрати, оплачені з сейфа ЧП: вони
  // теж виходять «назовні», але це не чиясь частка. На базу нарахування вони
  // все одно впливають — через баланс сейфа, який вони зменшили.
  const withdrawalCols =
    "id, created_at, amount, from_id, from_type, reference_type, created_by, description, payment_method, from_balance_before, from_balance_after";

  const [loaded, npInflowsRes, withdrawalsRes, ownersRes, npBizExpensesRes] = await Promise.all([
    loadDataset(supabase, window.start, window.end),
    netProfitSafeId
      ? supabase
          .from("transactions")
          .select(withdrawalCols)
          .eq("to_type", "safe")
          .eq("to_id", netProfitSafeId)
          .eq("reference_type", "distribution")
      : Promise.resolve({ data: [] as WithdrawalRow[] }),
    supabase
      .from("transactions")
      .select(withdrawalCols)
      .eq("to_type", "external")
      .eq("reference_type", "distribution"),
    supabase.from("profiles").select("id, full_name").eq("role", "owner"),
    // Бізнес-витрати та закупки, оплачені БЕЗПОСЕРЕДНЬО з сейфу ЧП.
    // Вони зменшують баланс сейфа, але не є особистими вилученнями власників,
    // тому повертаємо їх у базу нарахування: «все завезене в ЧП мінус витрачене
    // на бізнес — ось пул для розподілу».
    netProfitSafeId
      ? supabase
          .from("transactions")
          .select("amount")
          .eq("from_type", "safe")
          .eq("from_id", netProfitSafeId)
          .in("reference_type", ["expense", "inventory"])
      : Promise.resolve({ data: [] as { amount: number }[] }),
  ]);

  const ds = loaded.dataset;

  const sliceMoney = (start: Date, end: Date) => {
    const w = floorAtEpoch(start, end, epoch);
    return {
      profit: sliceProfit(ds, w.start, w.end),
      expenses: sliceExpenses(ds, w.start, w.end, capitalCategoryId, netProfitSafeId),
    };
  };

  const mainRange = resolveRange(preset, anchorNow);
  const main = sliceMoney(mainRange.start, mainRange.end);
  const today = sliceMoney(targetDayStart, targetDayEnd);
  const week = sliceMoney(resolveRange("7d", now).start, resolveRange("7d", now).end);
  const monthRange = resolveRange("month", now);
  const month = sliceMoney(monthRange.start, monthRange.end);

  const net = (s: { profit: ProfitResult; expenses: number }) => s.profit.profit - s.expenses;
  const liveShareRate = (ownersRes.data?.length ?? 0) === 1 ? 1 : PARTNER_SHARE;
  const partnerShare = {
    today: { net: net(today), share: Math.round(net(today) * liveShareRate) },
    week: { net: net(week), share: Math.round(net(week) * liveShareRate) },
    month: { net: net(month), share: Math.round(net(month) * liveShareRate) },
  };

  // Денний ряд по всьому вікну — з нього живе леджер. Дні до епохи в датасет
  // не потрапили, тож ряд коротшає сам, окремої обрізки не треба.
  const daily = dailySeries(ds, window.start, window.end, {
    capitalCategoryId,
    netProfitSafeId,
  });

  const averages =
    epochValid && now.getTime() - epochValid.getTime() >= 24 * 60 * 60 * 1000
      ? computeAverages(ds, window.start, now, capitalCategoryId, netProfitSafeId)
      : null;

  // Графік показує вікно ОБРАНОГО періоду, а не незмінні останні тридцять днів.
  // Ріжемо вже порахований `daily` за ключами днів: другий прохід по датасету
  // дав би ті самі числа, лише повільніше.
  const rawChart = chartWindow(preset, anchorNow);
  const chartWin = floorAtEpoch(rawChart.start, rawChart.end, epoch);
  const fromKey = dayKey(chartWin.start);
  const toKey = dayKey(new Date(chartWin.end.getTime() - 1));
  const series = chartWin.empty ? [] : daily.filter((p) => p.day >= fromKey && p.day <= toKey);

  const activeRegisters = filterActiveAccounts(loaded.cashRegisters);
  const registerKinds = splitByKind(activeRegisters);

  const cashless = registerKinds.cashless;
  const cashOnHand = registerKinds.cash;
  const cashTotal = registerKinds.total;

  /* OPEX run-rate: 30 повних календарних днів, без вилучень прибутку і без
     одноразових бурстів (> 50k), які інакше вдавали б щоденні витрати.
     Вікно календарне, а не ковзне, щоб узгоджуватись із рештою розрахунків.

     ПІДЛОГИ 500 ₴/ДЕНЬ ТУТ БІЛЬШЕ НЕМАЄ, і це не косметика. На реальних даних
     справжній темп був 342 ₴/день, а підлога піднімала його до 500 — тобто
     завищувала витрати на 46%. Запас через це показувався як 9 днів замість
     14 і перетинав поріг попередження: константа сама вигадувала тривогу,
     якої дані не підтверджували. Показник, що вигадує тривогу, гірший за його
     відсутність — йому перестають вірити рівно тоді, коли він знадобиться.

     Витрат немає взагалі — `dailyOpex = 0` і запас нерахований (`null`).
     Ділити на нуль, підставляючи вигадане число, — це те саме, від чого щойно
     позбулись. */
  const opexFrom = new Date(targetDayStart);
  opexFrom.setDate(opexFrom.getDate() - (OPEX_WINDOW_DAYS - 1));
  const opexWindow = floorAtEpoch(opexFrom, targetDayEnd, epoch);
  const regularOpexTotal = ds.expenses
    .filter((e) => {
      const t = new Date(e.created_at).getTime();
      return t >= opexWindow.start.getTime() && t < opexWindow.end.getTime();
    })
    .filter((e) => e.amount < OPEX_BURST_CUTOFF && e.paid_from_safe_id !== netProfitSafeId)
    .reduce((s, e) => s + e.amount, 0);
  const dailyOpex = Math.round(regularOpexTotal / OPEX_WINDOW_DAYS);

  const opexSafeBalance = settings.finance_reinvest_fund;
  const runwayDays = dailyOpex > 0 ? Math.max(0, Math.round(opexSafeBalance / dailyOpex)) : null;

  const sources = [
    ...(safesRes.data ?? []).map((s) => ({
      id: s.id,
      name: s.name,
      type: "safe" as const,
      balance: s.balance,
    })),
    ...loaded.cashRegisters.map((c) => ({
      id: c.id,
      name: c.name,
      type: "cash_register" as const,
      balance: c.balance,
    })),
  ];

  /* Сейфи для форми вилучення частки — окремо від `sources`, бо їй потрібні
     половини балансу, а `sources` змішує сейфи з касами, у яких поділу немає.
     Половини тут не косметика: знімають або готівку, або безготівку, і саме
     обрана половина вирішує, скільки покриє сейф ЧП, а скільки доведеться
     брати авансом. */
  const withdrawSafes = (safesRes.data ?? []).map((s) => ({
    id: s.id,
    name: s.name,
    type: s.type,
    balance: s.balance,
    cashBalance: s.balance_cash ?? s.balance,
    cardBalance: s.balance_cashless ?? 0,
  }));

  const inToday = (iso: string) => {
    const t = new Date(iso).getTime();
    return t >= targetDayStart.getTime() && t < targetDayEnd.getTime();
  };

  const todaySaleRows = ds.sales.filter((s) => inToday(s.created_at));
  const todayRepairRows = ds.repairs.filter((r) => inToday(r.settled_at));
  const paidTodayRepairs = todayRepairRows.filter((r) => r.price > 0);

  // Збираємо ID позицій тільки для чеків обраного дня (0–30 операцій),
  // щоб показати в картці дня конкретні назви товарів і моделей ремонтів.
  const dayDeviceIds = new Set<string>();
  const dayAccessoryIds = new Set<string>();
  const dayPartIds = new Set<string>();
  const dayServiceIds = new Set<string>();

  for (const s of todaySaleRows) {
    for (const item of s.items) {
      if (!item.item_id) continue;
      if (item.item_type === "device") dayDeviceIds.add(item.item_id);
      else if (item.item_type === "accessory") dayAccessoryIds.add(item.item_id);
      else if (item.item_type === "part") dayPartIds.add(item.item_id);
      else if (item.item_type === "service") dayServiceIds.add(item.item_id);
    }
  }

  // Виторг — усі категорії, як у hero: картка називається «Продажі сьогодні»,
  // але відповідає на «скільки сьогодні заробили», а не «скільки з них не
  // ремонтами».
  const todayRevenue = today.profit.revenue;
  const repairRevenue =
    today.profit.byCategory.find((c) => c.category === "repair")?.revenue ?? 0;

  const [
    split,
    dayDevicesRes,
    dayAccessoriesRes,
    dayPartsRes,
    dayServicesRes,
    dayRepairsMetaRes,
    dayRepairPaymentsRes,
  ] = await Promise.all([
    revenueSplit(
      supabase,
      loaded,
      todaySaleRows,
      todayRepairRows,
      todayRevenue,
      repairRevenue,
    ),
    dayDeviceIds.size > 0
      ? supabase.from("devices").select("id, brand, model").in("id", [...dayDeviceIds])
      : Promise.resolve({ data: [] as { id: string; brand: string; model: string }[] }),
    dayAccessoryIds.size > 0
      ? supabase.from("accessories").select("id, name").in("id", [...dayAccessoryIds])
      : Promise.resolve({ data: [] as { id: string; name: string }[] }),
    dayPartIds.size > 0
      ? supabase.from("parts").select("id, name").in("id", [...dayPartIds])
      : Promise.resolve({ data: [] as { id: string; name: string }[] }),
    dayServiceIds.size > 0
      ? supabase.from("services").select("id, name").in("id", [...dayServiceIds])
      : Promise.resolve({ data: [] as { id: string; name: string }[] }),
    paidTodayRepairs.length > 0
      ? supabase
          .from("repairs")
          .select("id, device_name, issue, payment_status, customers(name)")
          .in(
            "id",
            paidTodayRepairs.map((r) => r.id),
          )
      : Promise.resolve({
          data: [] as {
            id: string;
            device_name: string;
            issue: string | null;
            payment_status: string | null;
            customers: { name: string } | null;
          }[],
        }),
    paidTodayRepairs.length > 0
      ? supabase
          .from("transactions")
          .select("reference_id, amount, to_id")
          .eq("reference_type", "repair_payment")
          .in(
            "reference_id",
            paidTodayRepairs.map((r) => r.id),
          )
      : Promise.resolve({
          data: [] as { reference_id: string | null; amount: number; to_id: string | null }[],
        }),
  ]);

  const itemNameMap = new Map<string, string>();
  for (const d of dayDevicesRes.data ?? []) {
    itemNameMap.set(d.id, `${d.brand} ${d.model}`.trim());
  }
  for (const a of dayAccessoriesRes.data ?? []) itemNameMap.set(a.id, a.name);
  for (const p of dayPartsRes.data ?? []) itemNameMap.set(p.id, p.name);
  for (const sv of dayServicesRes.data ?? []) itemNameMap.set(sv.id, sv.name);

  const repairMetaMap = new Map<
    string,
    { deviceName: string; issue: string | null; customerName: string | null; paymentStatus: string | null }
  >();
  for (const r of supabaseCast<
    {
      id: string;
      device_name: string;
      issue: string | null;
      payment_status: string | null;
      customers: { name: string } | null;
    }[]
  >(dayRepairsMetaRes.data ?? [])) {
    repairMetaMap.set(r.id, {
      deviceName: r.device_name,
      issue: r.issue,
      customerName: r.customers?.name ?? null,
      paymentStatus: r.payment_status,
    });
  }

  const cashlessRegIds = new Set(
    loaded.cashRegisters.filter((c) => isCashless(c.type)).map((c) => c.id),
  );
  const repairPaidByMethod = new Map<string, { cash: number; card: number }>();
  for (const p of dayRepairPaymentsRes.data ?? []) {
    if (!p.reference_id) continue;
    const prev = repairPaidByMethod.get(p.reference_id) ?? { cash: 0, card: 0 };
    if (p.to_id && cashlessRegIds.has(p.to_id)) prev.card += p.amount;
    else prev.cash += p.amount;
    repairPaidByMethod.set(p.reference_id, prev);
  }

  // Усі операції дня в одному списку: товарний чек і виданий ремонт для
  // касира — те саме «пробили», і сторінка Продажів їх уже показує разом,
  // тепер тим самим днем видачі (`settled_at`, див. `repairSettledAt`).
  const todayReceipts: TodayReceiptRow[] = [
    ...todaySaleRows.map((s) => {
      const names: string[] = [];
      let totalQty = 0;
      for (const it of s.items) {
        const q = it.quantity ?? 1;
        totalQty += q;
        const rawName = (it.item_id && itemNameMap.get(it.item_id)) || null;
        if (rawName) {
          names.push(q > 1 ? `${rawName} ×${q}` : rawName);
        }
      }
      const title =
        names.length > 0
          ? names.slice(0, 2).join(", ") + (names.length > 2 ? ` +${names.length - 2}` : "")
          : "Товарний чек";
      const subtitle = totalQty > 1 ? `${totalQty} од.` : null;

      const splits = loaded.paymentSplitsBySale.get(s.id) ?? [];
      const hasCash = splits.some((p) => p.method === "cash" && p.amount > 0);
      const hasCard = splits.some((p) => p.method !== "cash" && p.amount > 0);
      const paymentMethod: TodayReceiptRow["paymentMethod"] =
        hasCash && hasCard ? "mixed" : hasCard ? "card" : "cash";

      return {
        id: s.id,
        at: s.created_at,
        amount: s.total_amount,
        kind: "sale" as const,
        title,
        subtitle,
        paymentMethod,
        href: `/admin/sales?q=${encodeURIComponent(s.id.slice(0, 8))}`,
      };
    }),
    ...paidTodayRepairs.map((r) => {
      const meta = repairMetaMap.get(r.id);
      const title = meta?.deviceName || "Ремонт пристрою";
      const subtitle = meta?.issue || meta?.customerName || "Ремонт";
      const paid = repairPaidByMethod.get(r.id) ?? { cash: 0, card: 0 };
      const totalPaid = paid.cash + paid.card;
      let paymentMethod: TodayReceiptRow["paymentMethod"] = "cash";
      if (totalPaid < r.price && meta?.paymentStatus !== "paid") {
        paymentMethod = "debt";
      } else if (paid.cash > 0 && paid.card > 0) {
        paymentMethod = "mixed";
      } else if (paid.card > 0) {
        paymentMethod = "card";
      }

      return {
        id: r.id,
        at: r.settled_at,
        amount: r.price,
        kind: "repair" as const,
        title,
        subtitle,
        paymentMethod,
        href: `/admin/repairs/${r.id}`,
      };
    }),
  ].sort((a, b) => b.at.localeCompare(a.at));

  const partnerLedger = buildLedger({
    // Чистими від епохи: денний ряд уже покриває саме це вікно. Довідково —
    // нарахування рахується з сейфа, а не звідси.
    totalNet: daily.reduce((s, d) => s + d.net, 0),
    npInflows: (npInflowsRes as { data: WithdrawalRow[] | null }).data ?? [],
    withdrawals: (withdrawalsRes as { data: WithdrawalRow[] | null }).data ?? [],
    owners: ownersRes.data ?? [],
    safes: safesRes.data ?? [],
    cashRegisters: loaded.cashRegisters,
    dataset: ds,
    distributionShares: settings.finance_distribution_shares,
    ownerFreeze: settings.owner_accrual_freeze,
    userId,
    netProfitSafeId,
    safeBalance: netProfitSafeBalance,
    profitFund: settings.finance_profit_fund,
    approximate: ledgerApproximate,
    businessExpensesFromSafe: ((npBizExpensesRes as { data: { amount: number }[] | null }).data ?? []).reduce(
      (s, t) => s + t.amount,
      0,
    ),
  });

  const hourlySeries = hourlyProfitSeries(
    ds.sales,
    ds.repairs,
    ds.devices,
    targetDayStart,
    targetDayEnd,
  );

  return {
    profit: main.profit,
    averages,
    expenses: main.expenses,
    cashTotal,
    cashOnHand,
    cashless,
    runwayDays,
    dailyOpex,
    opexSafeBalance,
    opexWindowTotal: regularOpexTotal,
    opexWindowDays: OPEX_WINDOW_DAYS,
    monthProfit: month.profit.profit,
    todayProfit: today.profit.profit,
    monthExpenses: month.expenses,
    comparison: comparisonFor(ds, preset, anchorNow, epoch),
    series,
    hourlySeries,
    daily,
    selectedDate: selectedDateKey,
    todaySales: {
      count: todayReceipts.length,
      revenue: todayRevenue,
      cardRevenue: split.cardRevenue,
      cashRevenue: split.cashRevenue,
      debt: split.debt,
      receipts: todayReceipts,
    },
    partnerShare,
    partnerLedger,
    profitFund: settings.finance_profit_fund,
    cashRegisters: activeRegisters.map((r) => ({
      id: r.id,
      name: r.name,
      type: r.type,
      balance: r.balance,
    })),
    sources,
    withdrawSafes,
    netProfitSafeId,
  };
}

interface WithdrawalRow {
  id: string;
  created_at: string;
  amount: number;
  from_id: string | null;
  from_type: string | null;
  reference_type: string | null;
  created_by: string | null;
  description?: string | null;
  payment_method?: "cash" | "cashless" | null;
  from_balance_before?: number | null;
  from_balance_after?: number | null;
}

/**
 * Спільний рахунок часток обох власників.
 *
 * Нарахування рахується ЛИШЕ з сейфа «Чистий прибуток»: база — те, що зараз у
 * сейфі, плюс усе, що з нього вже зняли на частки. Зароблене (`totalNet`)
 * лишається довідковим числом і в нарахування не входить.
 *
 * Звідси інваріант, який можна перевірити руками: сума залишків обох власників
 * дорівнює балансу сейфа. Він тримається тільки тому, що знімати частку можна
 * виключно з цього сейфа — це вбито в `withdraw_owner_share` (міграція
 * 20260727160000).
 *
 * Виняток — аванси: вилучення частки повз сейф ЧП. Ті гроші сейфа не бачили,
 * тож у базу їх не повертаємо (інакше вона виросла б на суму, якої в сейфі
 * ніколи не було), але проти власника рахуємо повністю: він узяв наперед і
 * його залишок від'ємний, доки розподіл не наздожене. З ними інваріант
 * читається як `сума залишків = баланс сейфа − аванси`.
 *
 * Саме через ці зняття повз сейф нарахування якийсь час рахувалось від
 * заробленого: база «скільки завели в сейф» їх не бачила, і залишок ішов у
 * мінус при цілком здоровому бізнесі. Тепер вони не ламають модель, а є її
 * явною частиною.
 *
 * Форм авансу дві. Історична — зняття прямо з каси, доки `withdraw_owner_share`
 * приймала касу джерелом; таких більше не з'явиться. Чинна — зняття з сейфа
 * OPEX або Growth, коли в ЧП забракло: без неї власнику, який хоче взяти гроші
 * наперед, лишався б тільки шлях повз систему, і сейфи знову почали б брехати.
 *
 * Витрата, оплачена з сейфа ЧП, зменшує базу обом порівну — і це правильно:
 * її оплатили спільними грошима, які вже були відкладені як прибуток.
 *
 * Ще раніша версія рахувала нарахування за поточний МІСЯЦЬ, а вилучення за весь
 * час — першого числа залишок обвалювався сам собою.
 *
 * Модель припускає рівно двох власників із рівними частками (`PARTNER_SHARE`
 * = 0.5). Третій співвласник зламає арифметику, і це навмисно: краще явна
 * поломка, ніж тихо занижена частка.
 */
function parseSplitAmounts(description: string | null | undefined): {
  reinvest: number | null;
  profit: number | null;
} {
  if (!description) return { reinvest: null, profit: null };
  const reinvestMatch = description.match(/Реінвест\s*\+?([\d\s]+)\s*₴/i);
  const profitMatch = description.match(/Прибуток\s*\+?([\d\s]+)\s*₴/i);
  const reinvest = reinvestMatch ? Number(reinvestMatch[1].replace(/\s+/g, "")) : null;
  const profit = profitMatch ? Number(profitMatch[1].replace(/\s+/g, "")) : null;
  return {
    reinvest: reinvest !== null && Number.isFinite(reinvest) ? reinvest : null,
    profit: profit !== null && Number.isFinite(profit) ? profit : null,
  };
}

function buildOwnerSharesForProfit(
  profitAmount: number | null,
  owners: OwnerShare[],
  txAt?: string,
  ownerFreeze?: OwnerAccrualFreeze | null,
): DistributionOwnerShare[] {
  if (profitAmount === null || owners.length === 0) {
    return owners.map((o) => ({
      ownerId: o.id,
      ownerName: o.name,
      isMe: o.isMe,
      shareAmount: 0,
    }));
  }

  const isAfterFreeze =
    !!ownerFreeze &&
    !!txAt &&
    new Date(txAt).getTime() > new Date(ownerFreeze.frozen_at).getTime();

  const eligibleOwners = isAfterFreeze
    ? owners.filter((o) => o.id !== ownerFreeze.frozen_owner_id)
    : owners;
  const activeSet = new Set(
    (eligibleOwners.length > 0 ? eligibleOwners : owners).map((o) => o.id),
  );

  let allocated = 0;
  let activeSeen = 0;
  return owners.map((o) => {
    if (!activeSet.has(o.id)) {
      return {
        ownerId: o.id,
        ownerName: o.name,
        isMe: o.isMe,
        shareAmount: 0,
      };
    }
    activeSeen += 1;
    const isLastActive = activeSeen === activeSet.size;
    const shareAmount = isLastActive
      ? profitAmount - allocated
      : Math.round(profitAmount * (1 / activeSet.size));
    allocated += shareAmount;
    return {
      ownerId: o.id,
      ownerName: o.name,
      isMe: o.isMe,
      shareAmount,
    };
  });
}

function buildLedger(input: {
  totalNet: number;
  npInflows: WithdrawalRow[];
  withdrawals: WithdrawalRow[];
  owners: { id: string; full_name: string | null }[];
  safes?: { id: string; name: string; type: string }[];
  cashRegisters?: { id: string; name: string; type: string }[];
  dataset?: ProfitDataset;
  distributionShares?: { reinvest_percent: number; profit_percent: number };
  ownerFreeze?: OwnerAccrualFreeze | null;
  userId?: string;
  netProfitSafeId: string | null;
  safeBalance: number;
  profitFund: number;
  approximate: boolean;
  /**
   * Витрати та закупки, оплачені прямо з сейфу ЧП.
   * Вони зменшили баланс сейфа, але не є особистими вилученнями власників.
   * Повертаємо їх у базу нарахування, щоб бізнес-витрати не "їли" частку.
   */
  businessExpensesFromSafe: number;
}): PartnerLedger {
  const isAdvance = (t: WithdrawalRow) => {
    if (t.from_type === "safe" && !!input.netProfitSafeId && t.from_id === input.netProfitSafeId) {
      return false;
    }
    if (
      t.from_type === "cash_register" &&
      (t.description ?? "").includes("Вилучення чистого прибутку")
    ) {
      return false;
    }
    return true;
  };

  const safeMap = new Map<string, string>();
  for (const s of input.safes ?? []) {
    safeMap.set(s.id, s.name);
  }
  const registerMap = new Map<string, string>();
  for (const r of input.cashRegisters ?? []) {
    registerMap.set(r.id, r.name);
  }

  const freeze = input.ownerFreeze;
  const hasLiveFrozenOwner =
    !!freeze && input.owners.some((o) => o.id === freeze.frozen_owner_id);
  const hasExitedFrozenOwner =
    !!freeze?.exited && !hasLiveFrozenOwner;
  const hasFrozenOwner = hasLiveFrozenOwner || hasExitedFrozenOwner;
  const exitedWithdrawalIds = new Set(
    hasExitedFrozenOwner ? freeze?.exited_withdrawal_ids ?? [] : [],
  );

  const withdrawnBy = new Map<string, number>();
  let fromSafeTotal = 0;
  let advances = 0;
  for (const t of input.withdrawals) {
    const isExitedOwnerTx =
      hasExitedFrozenOwner && exitedWithdrawalIds.has(t.id);
    const key = isExitedOwnerTx
      ? freeze!.frozen_owner_id
      : (t.created_by ?? "unknown");
    withdrawnBy.set(key, (withdrawnBy.get(key) ?? 0) + t.amount);
    if (isAdvance(t)) advances += t.amount;
    else fromSafeTotal += t.amount;
  }

  // Зберігаємо історичну базу сейфа ЧП (`safeBalance + fromSafeTotal + businessExpensesFromSafe`)
  // і додаємо поточний `finance_profit_fund` (авторозподіл із продажів і ремонтів).
  // Якщо було виконано обнулення нарахувань, `accrual_reset_offset` знімає старий
  // негрошовий залишок (`businessExpensesFromSafe − advances`), щоб `available`
  // стартував чесно з 0 ₴ і збігався з `finance_profit_fund` 1:1.
  const accrualResetOffset = Math.max(0, Math.round(freeze?.accrual_reset_offset ?? 0));
  const accrualBase =
    input.safeBalance +
    fromSafeTotal +
    input.businessExpensesFromSafe +
    input.profitFund -
    accrualResetOffset;
  const accruedPerOwner =
    !hasFrozenOwner && input.owners.length === 1
      ? accrualBase
      : Math.round(accrualBase * PARTNER_SHARE);

  const frozenOwnerAccrued = hasFrozenOwner
    ? Math.min(freeze!.frozen_accrued, accrualBase)
    : 0;
  const activeOwnersCount = hasLiveFrozenOwner
    ? Math.max(1, input.owners.length - 1)
    : Math.max(1, input.owners.length);
  const activePool = hasFrozenOwner ? accrualBase - frozenOwnerAccrued : accrualBase;

  const nameOf = (id: string | null) =>
    input.owners.find((o) => o.id === id)?.full_name ?? "Невідомо";

  const owners: OwnerShare[] = input.owners
    .map((o) => {
      const withdrawn = withdrawnBy.get(o.id) ?? 0;
      const isFrozen = hasLiveFrozenOwner && o.id === freeze!.frozen_owner_id;
      const accrued = isFrozen
        ? frozenOwnerAccrued
        : hasFrozenOwner
          ? Math.round(activePool / activeOwnersCount)
          : accruedPerOwner;
      return {
        id: o.id,
        name: o.full_name ?? "Без імені",
        isMe: o.id === input.userId,
        accrued,
        withdrawn,
        available: accrued - withdrawn,
        isFrozen,
      };
    })
    // Свій рядок першим — далі за іменем, щоб порядок не стрибав між рендерами.
    .sort((a, b) => Number(b.isMe) - Number(a.isMe) || a.name.localeCompare(b.name, "uk"));

  const withdrawals: WithdrawalEntry[] = [...input.withdrawals]
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((t) => {
      const advance = isAdvance(t);
      const isExitedOwnerTx =
        hasExitedFrozenOwner && exitedWithdrawalIds.has(t.id);
      const exitedOwnerLabel = freeze?.frozen_owner_name ?? "Колишній власник";
      let sourceName = "Невідоме джерело";
      let sourceType: "safe" | "cash_register" | "unknown" = "unknown";

      if (t.from_type === "safe") {
        sourceType = "safe";
        if (t.from_id && safeMap.has(t.from_id)) {
          sourceName = `Сейф «${safeMap.get(t.from_id)}»`;
        } else if (!advance) {
          sourceName = "Сейф «Чистий прибуток»";
        } else {
          sourceName = "Сейф (аванс)";
        }
      } else if (t.from_type === "cash_register") {
        sourceType = "cash_register";
        sourceName = advance
          ? "Каса (історичний аванс)"
          : t.payment_method === "cashless"
            ? "Каса «Безготівка»"
            : "Каса «Готівка»";
      }

      return {
        id: t.id,
        at: t.created_at,
        amount: t.amount,
        ownerName: isExitedOwnerTx ? exitedOwnerLabel : nameOf(t.created_by),
        ownerId: isExitedOwnerTx ? freeze!.frozen_owner_id : t.created_by,
        isMe: isExitedOwnerTx ? false : t.created_by === input.userId,
        isAdvance: advance,
        sourceName,
        sourceType,
        paymentMethod: t.payment_method ?? null,
        description: t.description ?? null,
      };
    });

  const registerSplits = input.withdrawals.filter((t) => {
    if (t.from_type !== "cash_register") return false;
    const desc = (t.description ?? "").toLowerCase();
    return !desc.includes("вилучення") && !desc.includes("аванс");
  });

  const distributions: DistributionHistoryEntry[] = [
    ...input.npInflows.map((t): DistributionHistoryEntry => {
      const registerName =
        t.from_type === "cash_register" && t.from_id && registerMap.has(t.from_id)
          ? registerMap.get(t.from_id)!
          : t.from_type === "safe" && t.from_id && safeMap.has(t.from_id)
            ? `Сейф «${safeMap.get(t.from_id)}»`
            : "Загальна каса";

      return {
        id: t.id,
        at: t.created_at,
        totalFromRegister: t.amount,
        registerBalanceBefore: t.from_balance_before ?? null,
        registerBalanceAfter: t.from_balance_after ?? null,
        profitAmount: t.amount,
        reinvestAmount: 0,
        registerName,
        paymentMethod: t.payment_method ?? null,
        createdByName: nameOf(t.created_by),
        description: t.description ?? null,
        kind: "safe_inflow",
        ownerShares: buildOwnerSharesForProfit(t.amount, owners, t.created_at, freeze),
      };
    }),
    ...registerSplits.map((t): DistributionHistoryEntry => {
      const parsed = parseSplitAmounts(t.description);
      const registerName =
        t.from_id && registerMap.has(t.from_id)
          ? registerMap.get(t.from_id)!
          : t.payment_method === "cashless"
            ? "Безготівкова каса"
            : "Готівкова каса";

      return {
        id: t.id,
        at: t.created_at,
        totalFromRegister: t.amount,
        registerBalanceBefore: t.from_balance_before ?? null,
        registerBalanceAfter: t.from_balance_after ?? null,
        profitAmount: parsed.profit,
        reinvestAmount: parsed.reinvest,
        registerName,
        paymentMethod: t.payment_method ?? null,
        createdByName: nameOf(t.created_by),
        description: t.description ?? null,
        kind: "register_split",
        ownerShares: buildOwnerSharesForProfit(parsed.profit, owners, t.created_at, freeze),
      };
    }),
  ].sort((a, b) => b.at.localeCompare(a.at));

  const reinvestPct = input.distributionShares?.reinvest_percent ?? 40;
  const profitPct = input.distributionShares?.profit_percent ?? 60;

  const checkDistributions: CheckProfitDistributionEntry[] = [];
  if (input.dataset) {
    for (const s of input.dataset.sales) {
      const checkAmount = Math.max(0, Math.round(s.total_amount));
      if (checkAmount <= 0) continue;
      let rawCost = 0;
      let itemsCount = 0;
      for (const it of s.items) {
        rawCost += itemCost(it, input.dataset.devices);
        itemsCount += it.quantity ?? 1;
      }
      const costAmount = Math.min(checkAmount, Math.max(0, Math.round(rawCost)));
      const marginAmount = Math.max(0, checkAmount - costAmount);
      const marginReinvest = Math.round(marginAmount * (reinvestPct / 100));
      const profitPoolAmount = marginAmount - marginReinvest;
      const reinvestAmount = costAmount + marginReinvest;
      const profitShareOfCheckPct =
        checkAmount > 0 ? Math.round((profitPoolAmount / checkAmount) * 1000) / 10 : 0;

      checkDistributions.push({
        id: `sale-${s.id}`,
        at: s.created_at,
        kind: "sale",
        href: `/admin/sales/${s.id}`,
        itemsCount: Math.max(1, itemsCount),
        checkAmount,
        costAmount,
        marginAmount,
        reinvestAmount,
        profitPoolAmount,
        profitShareOfCheckPct,
        profitShareOfMarginPct: profitPct,
        ownerShares: buildOwnerSharesForProfit(profitPoolAmount, owners),
      });
    }

    for (const r of input.dataset.repairs) {
      const checkAmount = Math.max(0, Math.round(r.price));
      if (checkAmount <= 0) continue;
      const rawCost = (r.cost ?? 0) + (r.external_sc_cost ?? 0);
      const costAmount = Math.min(checkAmount, Math.max(0, Math.round(rawCost)));
      const marginAmount = Math.max(0, checkAmount - costAmount);
      const marginReinvest = Math.round(marginAmount * (reinvestPct / 100));
      const profitPoolAmount = marginAmount - marginReinvest;
      const reinvestAmount = costAmount + marginReinvest;
      const profitShareOfCheckPct =
        checkAmount > 0 ? Math.round((profitPoolAmount / checkAmount) * 1000) / 10 : 0;

      checkDistributions.push({
        id: `repair-${r.id}`,
        at: r.settled_at,
        kind: "repair",
        href: `/admin/repairs/${r.id}`,
        itemsCount: 1,
        checkAmount,
        costAmount,
        marginAmount,
        reinvestAmount,
        profitPoolAmount,
        profitShareOfCheckPct,
        profitShareOfMarginPct: profitPct,
        ownerShares: buildOwnerSharesForProfit(profitPoolAmount, owners),
      });
    }

    checkDistributions.sort((a, b) => b.at.localeCompare(a.at));
  }

  return {
    accrualBase,
    accruedPerOwner,
    owners,
    withdrawals,
    distributions,
    checkDistributions,
    distributionRates: { reinvestPercent: reinvestPct, profitPercent: profitPct },
    advances,
    totalDistributed: input.npInflows.reduce((s, t) => s + t.amount, 0),
    safeBalance: input.safeBalance,
    totalNet: input.totalNet,
    approximate: input.approximate,
  };
}
