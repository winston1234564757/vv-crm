"use client";

import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { IconCheck, IconClose, IconDevice, IconSearch, IconRepair, IconTruck } from "@/components/icons";
import { useCart } from "@/components/shop/CartProvider";
import { ServiceCard } from "@/components/shop/ServiceCard";
import { labelOf, serviceCategory } from "@/lib/domain-labels";
import {
  REPAIR_DEVICE_CATEGORIES,
  REPAIR_MODELS,
  REPAIR_WORK_TYPES,
  estimateRepairWorkPrice,
  searchRepairModels,
  type PartQualityTier,
  type PriceEstimateResult,
  type RepairDeviceCategory,
  type RepairWorkTypeKey,
} from "@/lib/repair-price-engine";
import { cn } from "@/lib/utils/cn";
import { uah } from "@/lib/utils/money";
import type { PublicShopService } from "@/types/shop";

interface RepairPageClientProps {
  services: PublicShopService[];
  phone?: string;
}

const QUALITY_OPTIONS: ReadonlyArray<{
  key: PartQualityTier;
  label: string;
  hint: string;
}> = [
  {
    key: "standard",
    label: "Стандарт (Copy)",
    hint: "Бюджетний перевірений варіант",
  },
  {
    key: "optimal",
    label: "Оптимальний (Original PRC)",
    hint: "Збалансована якість та яскравість",
  },
  {
    key: "original",
    label: "Оригінал (100%)",
    hint: "Заводські характеристики",
  },
];

function formatPriceRange(minPrice: number, maxPrice: number): string {
  return `${minPrice.toLocaleString("uk-UA")} – ${uah(maxPrice)}`;
}

export function RepairPageClient({ services, phone }: RepairPageClientProps) {
  const router = useRouter();
  const { openServiceBooking } = useCart();

  // 1. Live Tracker Widget state
  const [trackTokenInput, setTrackTokenInput] = useState("");

  // 2. Interactive Calculator state: Category -> Brand -> Series -> Exact Model
  const [deviceCategory, setDeviceCategory] =
    useState<RepairDeviceCategory>("phone");
  const [selectedBrand, setSelectedBrand] = useState<string>("Samsung");
  const [selectedSeries, setSelectedSeries] = useState<string>("");
  const [selectedModelId, setSelectedModelId] = useState<string>("");
  const [modelInput, setModelInput] = useState<string>("");
  const [showAllModels, setShowAllModels] = useState(false);
  const [partQuality, setPartQuality] = useState<PartQualityTier>("optimal");
  const [selectedWorkKeys, setSelectedWorkKeys] = useState<RepairWorkTypeKey[]>([
    "display",
  ]);

  // 3. Fixed Services Catalog category filter
  const [activeServiceCat, setActiveServiceCat] = useState<string>("");

  // Available brands for selected device category
  const brandPills = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const m of REPAIR_MODELS) {
      if (m.deviceCategory !== deviceCategory) continue;
      if (!seen.has(m.brand)) {
        seen.add(m.brand);
        list.push(m.brand);
      }
    }
    return list;
  }, [deviceCategory]);

  // Available series for selected category + brand
  const seriesPills = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const m of REPAIR_MODELS) {
      if (m.deviceCategory !== deviceCategory) continue;
      if (selectedBrand !== "" && m.brand !== selectedBrand) continue;
      if (!seen.has(m.series)) {
        seen.add(m.series);
        list.push(m.series);
      }
    }
    return list;
  }, [deviceCategory, selectedBrand]);

  // Exact models filtered by category, brand, series and smart search input
  const filteredModels = useMemo(() => {
    const q = modelInput.trim();
    if (q !== "") {
      return searchRepairModels(q, deviceCategory);
    }
    return REPAIR_MODELS.filter((m) => {
      if (m.deviceCategory !== deviceCategory) return false;
      if (selectedBrand !== "" && m.brand !== selectedBrand) return false;
      if (selectedSeries !== "" && m.series !== selectedSeries) return false;
      return true;
    });
  }, [deviceCategory, modelInput, selectedBrand, selectedSeries]);

  const MODEL_COLLAPSE_LIMIT = 12;
  const visibleModels = useMemo(() => {
    if (modelInput.trim() !== "" || selectedSeries !== "" || showAllModels) {
      return filteredModels;
    }
    return filteredModels.slice(0, MODEL_COLLAPSE_LIMIT);
  }, [filteredModels, modelInput, selectedSeries, showAllModels]);

  const activeModel = useMemo(() => {
    if (!selectedModelId) return null;
    return REPAIR_MODELS.find((m) => m.id === selectedModelId) ?? null;
  }, [selectedModelId]);

  // Work types applicable to the active device category with calculated price ranges
  const workEstimates = useMemo<PriceEstimateResult[]>(() => {
    const applicable = REPAIR_WORK_TYPES.filter((w) =>
      w.deviceCategories.includes(deviceCategory),
    );
    return applicable.map((w) =>
      estimateRepairWorkPrice(w.key, {
        deviceCategory,
        brand: selectedBrand,
        series: selectedSeries,
        modelQuery: modelInput,
        modelId: selectedModelId || undefined,
        partQuality,
      }),
    );
  }, [
    deviceCategory,
    modelInput,
    partQuality,
    selectedBrand,
    selectedModelId,
    selectedSeries,
  ]);

  const selectedEstimates = useMemo(() => {
    const activeSet = new Set(selectedWorkKeys);
    const picked = workEstimates.filter((e) => activeSet.has(e.workType));
    return picked.length > 0 ? picked : workEstimates.slice(0, 1);
  }, [selectedWorkKeys, workEstimates]);

  const hasQualitySensitiveWork = useMemo(
    () =>
      selectedEstimates.some(
        (e) => e.workType === "display" || e.workType === "battery",
      ),
    [selectedEstimates],
  );

  const totalEstimateSummary = useMemo(() => {
    let minTotal = 0;
    let maxTotal = 0;

    for (const est of selectedEstimates) {
      minTotal += est.minPrice;
      maxTotal += est.maxPrice;
    }

    return {
      minTotal,
      maxTotal,
      priceLabel: formatPriceRange(minTotal, maxTotal),
    };
  }, [selectedEstimates]);

  // Fixed services category filter
  const serviceCategoriesList = useMemo(() => {
    const set = new Set<string>();
    for (const s of services) {
      if (s.category) set.add(s.category);
    }
    return Array.from(set);
  }, [services]);

  const filteredServices = useMemo(() => {
    if (!activeServiceCat) return services;
    return services.filter((s) => s.category === activeServiceCat);
  }, [activeServiceCat, services]);

  function handleDeviceCategoryChange(nextCat: RepairDeviceCategory) {
    setDeviceCategory(nextCat);
    const firstBrand =
      REPAIR_MODELS.find((m) => m.deviceCategory === nextCat)?.brand ?? "";
    setSelectedBrand(firstBrand);
    setSelectedSeries("");
    setSelectedModelId("");
    setModelInput("");
    setShowAllModels(false);
    const firstWork =
      REPAIR_WORK_TYPES.find((w) => w.deviceCategories.includes(nextCat))
        ?.key ?? "display";
    setSelectedWorkKeys([firstWork]);
  }

  function handleBrandChange(nextBrand: string) {
    setSelectedBrand(nextBrand);
    setSelectedSeries("");
    setSelectedModelId("");
    setModelInput("");
    setShowAllModels(false);
  }

  function handleSeriesChange(nextSeries: string) {
    setSelectedSeries(nextSeries);
    setSelectedModelId("");
  }

  function toggleWorkKey(key: RepairWorkTypeKey) {
    setSelectedWorkKeys((prev) => {
      if (prev.includes(key)) {
        if (prev.length === 1) return prev;
        return prev.filter((k) => k !== key);
      }
      return [...prev, key];
    });
  }

  function handleOpenCalculatorBooking() {
    const catLabel =
      REPAIR_DEVICE_CATEGORIES.find((c) => c.key === deviceCategory)?.label ??
      "Пристрій";
    const resolvedModel =
      activeModel?.label ||
      modelInput.trim() ||
      selectedSeries ||
      selectedBrand ||
      catLabel;
    const qualityLabel = hasQualitySensitiveWork
      ? QUALITY_OPTIONS.find((q) => q.key === partQuality)?.label
      : undefined;
    const workLabels = selectedEstimates.map((e) => e.workLabel);
    const primaryWorkSpec = REPAIR_WORK_TYPES.find(
      (w) => w.key === selectedEstimates[0]?.workType,
    );

    openServiceBooking(null, {
      deviceCategoryLabel: catLabel,
      brand: selectedBrand || undefined,
      deviceModel: resolvedModel,
      workLabels,
      estimatedPriceLabel: totalEstimateSummary.priceLabel,
      estimatedDurationLabel: selectedEstimates[0]?.durationLabel,
      issueDetails: qualityLabel
        ? `Клас якості деталі: ${qualityLabel}`
        : undefined,
      serviceCategoryKey: primaryWorkSpec?.serviceCategoryKey,
    });
  }

  function handleTrackSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const cleaned = trackTokenInput.trim();
    if (!cleaned) {
      router.push("/track");
      return;
    }
    router.push(`/track/${encodeURIComponent(cleaned)}`);
  }

  const activeDeviceDisplayName =
    activeModel?.label ||
    modelInput.trim() ||
    selectedSeries ||
    selectedBrand ||
    REPAIR_DEVICE_CATEGORIES.find((c) => c.key === deviceCategory)?.label;

  return (
    <main className="mx-auto max-w-7xl px-4 pb-20 pt-4 sm:px-6 sm:pt-6">
      {/* Breadcrumb */}
      <nav
        aria-label="Навігація"
        className="relative z-10 mb-3 flex flex-wrap items-center gap-1 text-xs font-medium text-[#475569] sm:text-sm"
      >
        <Link
          href="/shop"
          className="inline-flex min-h-[40px] items-center rounded-lg px-2 py-1 text-[#475569] transition-colors hover:bg-[#EEF3FF] hover:text-[#1338BE] sm:min-h-[34px]"
        >
          Вітрина
        </Link>
        <span aria-hidden="true" className="text-[#94A3B8]">
          /
        </span>
        <span className="inline-flex min-h-[40px] items-center px-2 py-1 font-semibold text-[#0B1220] sm:min-h-[34px]">
          Сервіс і ремонт
        </span>
      </nav>

      {/* 1. Deep Cobalt Hero Banner + Live Status Tracker Widget */}
      <section className="mm-bezel bg-[#0B1D6B]/15">
        <div className="overflow-hidden rounded-[1.125rem] bg-[#0B1D6B] p-5 text-white shadow-[0_20px_50px_-15px_rgba(11,29,107,0.45)] sm:rounded-[1.1875rem] sm:p-9 lg:p-11">
        <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <h1 className="font-display text-3xl font-bold leading-tight text-white sm:text-4xl lg:text-5xl">
              Ремонт смартфонів, ноутбуків і планшетів із чесною ціною
            </h1>

            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-white/80 sm:text-base">
              Оберіть модель і поломку, щоб побачити орієнтовну вартість роботи й деталі.
              Майстер безкоштовно проведе діагностику за 13 пунктами та назве точну суму до початку ремонту.
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-3 sm:mt-7">
              <a
                href="#repair-calculator"
                className="inline-flex min-h-[46px] items-center gap-2 rounded-full bg-[#93C901] px-6 py-3 text-sm font-extrabold text-[#0B1220] transition-colors hover:bg-[#A4DC0B]"
              >
                <span>Порахувати вартість</span>
                <span aria-hidden="true">↓</span>
              </a>

              <button
                type="button"
                onClick={() => openServiceBooking(null)}
                className="inline-flex min-h-[46px] items-center gap-2 rounded-full bg-white/14 px-5 py-3 text-sm font-bold text-white ring-1 ring-white/20 transition-colors hover:bg-white/22 cursor-pointer"
              >
                <span>Записатися на ремонт</span>
                <span aria-hidden="true">↗</span>
              </button>
            </div>

            <div className="mt-7 grid grid-cols-3 gap-2 border-t border-white/12 pt-5 text-xs sm:gap-3 sm:text-sm">
              <div className="min-w-0">
                <p className="font-display text-base font-extrabold text-[#93C901] sm:text-xl tabular-nums whitespace-nowrap">
                  0 ₴
                </p>
                <p className="text-white/75">Огляд і діагностика</p>
              </div>
              <div className="min-w-0">
                <p className="font-display text-base font-extrabold text-white sm:text-xl tabular-nums whitespace-nowrap">
                  40–60 хв*
                </p>
                <p className="text-white/75">
                  Якщо деталь на місці · під замовлення 1–3 дні
                </p>
              </div>
              <div className="min-w-0">
                <p className="font-display text-base font-extrabold text-white sm:text-xl tabular-nums whitespace-nowrap">
                  до 3 міс
                </p>
                <p className="text-white/75">Гарантія на роботу і деталь</p>
              </div>
            </div>
          </div>

          {/* Right Widget: Quick Status Tracker + How It Works */}
          <div className="space-y-4 rounded-2xl bg-white/8 p-5 ring-1 ring-white/14 lg:col-span-5 sm:p-6">
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                Вже здали пристрій у ремонт?
              </h2>
              <p className="mt-1 text-xs text-white/75">
                Введіть персональний код із квитанції або перейдіть на сторінку
                живого трекінгу /track.
              </p>

              <form onSubmit={handleTrackSubmit} className="mt-3 flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  value={trackTokenInput}
                  onChange={(e) => setTrackTokenInput(e.target.value)}
                  placeholder="Код із квитанції…"
                  name="tracking-code"
                  autoComplete="off"
                  spellCheck={false}
                  aria-label="Код квитанції для перевірки статусу ремонту"
                  className="h-11 min-w-0 w-full flex-1 rounded-xl border border-white/20 bg-white/10 px-3.5 text-base font-semibold text-white placeholder:text-white/70 outline-none focus:border-[#93C901] focus:bg-white/15 sm:text-xs"
                />
                <button
                  type="submit"
                  className="inline-flex h-11 w-full shrink-0 items-center justify-center rounded-xl bg-[#93C901] px-4 text-sm font-extrabold text-[#0B1220] transition-colors hover:bg-[#A4DC0B] active:scale-[0.98] cursor-pointer sm:w-auto sm:text-xs"
                >
                  Перевірити →
                </button>
              </form>
            </div>

            <div className="border-t border-white/12 pt-4">
              <p className="font-display text-xs font-bold text-[#93C901]">
                Як працює наш сервіс
              </p>
              <ul className="mt-2.5 space-y-2 text-xs text-white/85 sm:text-sm">
                <li className="flex items-start gap-2.5">
                  <span className="mt-0.5 shrink-0 text-[#93C901]">
                    <IconCheck size={15} />
                  </span>
                  <span>
                    Приймаємо особисто в майстерні або{" "}
                    <strong className="font-semibold text-white">
                      Новою Поштою з усієї України
                    </strong>
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="mt-0.5 shrink-0 text-[#93C901]">
                    <IconCheck size={15} />
                  </span>
                  <span>
                    Погоджуємо точну вартість і якість деталі до початку робіт
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="mt-0.5 shrink-0 text-[#93C901]">
                    <IconCheck size={15} />
                  </span>
                  <span>
                    Після ремонту тестуємо пристрій за 13 пунктами й видаємо гарантію
                  </span>
                </li>
              </ul>
            </div>
          </div>
        </div>
        </div>
      </section>

      {/* 2. INTERACTIVE REPAIR PRICE CALCULATOR */}
      <section
        id="repair-calculator"
        className="mm-bezel mt-8 scroll-mt-20 sm:mt-10"
      >
        <div className="mm-bezel-core p-5 sm:p-8">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E6ECF5] pb-5">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EEF3FF] px-3 py-1 text-xs font-bold text-[#1338BE]">
              <IconRepair size={13} />
              <span>Онлайн-калькулятор вартості ремонту</span>
            </span>
            <h2 className="mt-2.5 font-display text-2xl font-extrabold tracking-tight text-[#0B1220] sm:text-3xl">
              Підберіть модель та дізнайтесь орієнтовний бюджет
            </h2>
            <p className="mt-1 text-sm text-[#475569]">
              Оберіть бренд, лінійку та конкретну модель — ціна автоматично
              адаптується під ваш пристрій.
            </p>
          </div>

          {(selectedSeries !== "" ||
            selectedModelId !== "" ||
            modelInput.trim() !== "") && (
            <button
              type="button"
              onClick={() => {
                setSelectedSeries("");
                setSelectedModelId("");
                setModelInput("");
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#DDE4F0] bg-[#F6F8FC] px-3.5 py-2 text-xs font-semibold text-[#1338BE] transition-colors hover:bg-[#EEF3FF] cursor-pointer"
            >
              <IconClose size={12} />
              <span>Скинути вибір моделі</span>
            </button>
          )}
        </div>

        <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
          {/* Left 8 cols: 3-Step Configurator */}
          <div className="space-y-7 lg:col-span-8">
            {/* STEP 1: Device Category */}
            <div>
              <div className="mb-3 flex items-start gap-2.5 sm:items-center">
                <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#1338BE] text-xs font-extrabold text-white">
                  1
                </span>
                <h3 className="font-display text-base font-bold text-[#0B1220]">
                  Оберіть тип вашої техніки
                </h3>
              </div>

              <div className="grid grid-cols-2 gap-2.5 xl:grid-cols-4">
                {REPAIR_DEVICE_CATEGORIES.map((cat) => {
                  const active = deviceCategory === cat.key;
                  return (
                    <button
                      key={cat.key}
                      type="button"
                      onClick={() => handleDeviceCategoryChange(cat.key)}
                      className={cn(
                        "flex flex-col justify-between rounded-2xl border p-3.5 text-left transition-all cursor-pointer",
                        active
                          ? "border-[#1338BE] bg-[#EEF3FF] ring-2 ring-[#1338BE]/25 shadow-xs"
                          : "border-[#DDE4F0] bg-[#F6F8FC]/60 hover:border-[#1338BE]/40 hover:bg-white",
                      )}
                    >
                      <span
                        className={cn(
                          "flex h-8 w-8 items-center justify-center rounded-xl",
                          active
                            ? "bg-[#1338BE] text-white"
                            : "bg-white text-[#1338BE] ring-1 ring-[#DDE4F0]",
                        )}
                      >
                        <IconDevice size={16} />
                      </span>
                      <div className="mt-3">
                        <p className="font-display text-sm font-bold text-[#0B1220]">
                          {cat.label}
                        </p>
                        <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-[#475569]">
                          {cat.subtitle}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* STEP 2: Brand -> Series -> Exact Model */}
            <div className="space-y-4 rounded-2xl border border-[#E6ECF5] bg-[#F6F8FC] p-4 sm:p-5">
              <div className="flex items-start gap-2.5 sm:items-center">
                <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#1338BE] text-xs font-extrabold text-white">
                  2
                </span>
                <h3 className="font-display text-base font-bold text-[#0B1220]">
                  Оберіть бренд, лінійку та точну модель
                </h3>
              </div>

              {/* 2.1 Brand Pills */}
              {brandPills.length > 0 && (
                <div>
                  <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                    Марка (бренд)
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {brandPills.map((brand) => {
                      const active = selectedBrand === brand;
                      return (
                        <button
                          key={brand}
                          type="button"
                          onClick={() => handleBrandChange(brand)}
                          className={cn(
                            "rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer",
                            active
                              ? "border-[#1338BE] bg-[#1338BE] text-white"
                              : "border-[#DDE4F0] bg-white text-[#0B1220] hover:border-[#1338BE]/40 hover:bg-[#EEF3FF]",
                          )}
                        >
                          {brand}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 2.2 Series Pills */}
              {seriesPills.length > 1 && (
                <div>
                  <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                    Лінійка моделей
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleSeriesChange("")}
                      className={cn(
                        "rounded-full border px-3 py-1 text-xs font-semibold transition-colors cursor-pointer",
                        selectedSeries === ""
                          ? "border-[#0B1D6B] bg-[#0B1D6B] text-[#93C901]"
                          : "border-[#DDE4F0] bg-white text-[#475569] hover:bg-[#EEF3FF]",
                      )}
                    >
                      Усі лінійки
                    </button>
                    {seriesPills.map((series) => {
                      const active = selectedSeries === series;
                      return (
                        <button
                          key={series}
                          type="button"
                          onClick={() =>
                            handleSeriesChange(active ? "" : series)
                          }
                          className={cn(
                            "rounded-full border px-3 py-1 text-xs font-semibold transition-colors cursor-pointer",
                            active
                              ? "border-[#0B1D6B] bg-[#0B1D6B] text-[#93C901]"
                              : "border-[#DDE4F0] bg-white text-[#0B1220] hover:border-[#1338BE]/40 hover:bg-[#EEF3FF]",
                          )}
                        >
                          {series}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 2.3 Search input + Exact Models */}
              <div className="space-y-2.5">
                <div className="relative">
                  <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-[#64748B]">
                    <IconSearch size={15} />
                  </span>
                  <input
                    type="text"
                    value={modelInput}
                    onChange={(e) => {
                      setModelInput(e.target.value);
                      setSelectedModelId("");
                    }}
                    placeholder="Швидкий пошук або введіть свою модель (напр. Samsung A15, Redmi Note 13, Pixel 8, iPhone 13)..."
                    aria-label="Модель пристрою для розрахунку вартості ремонту"
                    className="h-11 w-full rounded-xl border border-[#DDE4F0] bg-white pl-10 pr-10 text-base font-semibold text-[#0B1220] placeholder:font-normal placeholder:text-[#64748B] outline-none transition-colors focus:border-[#1338BE] sm:text-xs"
                  />
                  {modelInput !== "" && (
                    <button
                      type="button"
                      onClick={() => setModelInput("")}
                      aria-label="Очистити модель"
                      className="absolute inset-y-0 right-2 my-auto flex h-7 w-7 items-center justify-center rounded-full text-[#64748B] hover:bg-[#EEF3FF] hover:text-[#1338BE] cursor-pointer"
                    >
                      <IconClose size={14} />
                    </button>
                  )}
                </div>

                {visibleModels.length > 0 && (
                  <div>
                    <p className="mb-1.5 text-[11px] font-semibold text-[#475569]">
                      Конкретна модель:
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {visibleModels.map((m) => {
                        const active = selectedModelId === m.id;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => {
                              if (active) {
                                setSelectedModelId("");
                              } else {
                                setSelectedBrand(m.brand);
                                setSelectedSeries(m.series);
                                setSelectedModelId(m.id);
                                setModelInput("");
                              }
                            }}
                            className={cn(
                              "rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-all cursor-pointer",
                              active
                                ? "border-[#1338BE] bg-[#1338BE] text-white shadow-xs"
                                : "border-[#DDE4F0] bg-white text-[#0B1220] hover:border-[#1338BE]/40 hover:bg-[#EEF3FF] hover:text-[#1338BE]",
                            )}
                          >
                            {m.label}
                          </button>
                        );
                      })}
                      {modelInput.trim() === "" &&
                        selectedSeries === "" &&
                        filteredModels.length > MODEL_COLLAPSE_LIMIT && (
                          <button
                            type="button"
                            onClick={() => setShowAllModels((prev) => !prev)}
                            className="rounded-lg border border-dashed border-[#1338BE]/40 bg-[#EEF3FF]/60 px-2.5 py-1.5 text-xs font-bold text-[#1338BE] transition-colors hover:bg-[#EEF3FF] cursor-pointer"
                          >
                            {showAllModels
                              ? "Згорнути"
                              : `Ще ${filteredModels.length - MODEL_COLLAPSE_LIMIT} моделей ↓`}
                          </button>
                        )}
                    </div>
                  </div>
                )}
              </div>

              {/* 2.4 Part Quality Selector */}
              {(deviceCategory === "phone" ||
                deviceCategory === "tablet" ||
                deviceCategory === "laptop") && (
                <div className="border-t border-[#DDE4F0] pt-3.5">
                  <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                    Якість комплектуючої (для заміни дисплея та АКБ)
                  </p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {QUALITY_OPTIONS.map((opt) => {
                      const active = partQuality === opt.key;
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => setPartQuality(opt.key)}
                          className={cn(
                            "rounded-xl border px-3 py-2 text-left transition-all cursor-pointer",
                            active
                              ? "border-[#1338BE] bg-white ring-2 ring-[#1338BE]/25"
                              : "border-[#DDE4F0] bg-white/70 hover:bg-white",
                          )}
                        >
                          <p className="text-xs font-bold text-[#0B1220]">
                            {opt.label}
                          </p>
                          <p className="text-[11px] text-[#475569]">
                            {opt.hint}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* STEP 3: Select Work Types */}
            <div>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-start gap-2.5 sm:items-center">
                  <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#1338BE] text-xs font-extrabold text-white sm:mt-0">
                    3
                  </span>
                  <h3 className="font-display text-base font-bold text-[#0B1220]">
                    Оберіть вид ремонту або симптом (можна декілька)
                  </h3>
                </div>
                <span className="text-xs font-medium text-[#475569]">
                  Орієнтир для:{" "}
                  <strong className="font-bold text-[#1338BE]">
                    {activeDeviceDisplayName}
                  </strong>
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {workEstimates.map((est) => {
                  const spec = REPAIR_WORK_TYPES.find(
                    (w) => w.key === est.workType,
                  )!;
                  const active = selectedWorkKeys.includes(est.workType);
                  const priceText = formatPriceRange(
                    est.minPrice,
                    est.maxPrice,
                  );

                  return (
                    <button
                      key={est.workType}
                      type="button"
                      onClick={() => toggleWorkKey(est.workType)}
                      className={cn(
                        "flex flex-col justify-between rounded-2xl border p-4 text-left transition-all active:scale-[0.99] cursor-pointer",
                        active
                          ? "border-[#1338BE] bg-[#EEF3FF]/85 ring-2 ring-[#1338BE]/25 shadow-xs"
                          : "border-[#DDE4F0] bg-white hover:border-[#1338BE]/40 hover:bg-[#F6F8FC]",
                      )}
                    >
                      <div>
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                          <div className="flex min-w-0 items-start gap-2.5 sm:items-center">
                            <span
                              className={cn(
                                "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border text-xs sm:mt-0",
                                active
                                  ? "border-[#1338BE] bg-[#1338BE] text-white"
                                  : "border-[#C5D1E5] bg-white text-transparent",
                              )}
                            >
                              <IconCheck size={12} />
                            </span>
                            <span className="font-display text-sm font-bold leading-snug text-[#0B1220]">
                              {spec.label}
                            </span>
                          </div>

                          <span
                            className={cn(
                              "self-start shrink-0 rounded-lg px-2.5 py-0.5 font-display text-sm font-extrabold tabular-nums whitespace-nowrap sm:px-2",
                              active
                                ? "bg-[#1338BE] text-white"
                                : "bg-[#F6F8FC] text-[#1338BE]",
                            )}
                          >
                            {priceText}
                          </span>
                        </div>

                        <p className="mt-1.5 text-xs leading-relaxed text-[#475569]">
                          {spec.description}
                        </p>
                      </div>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-1.5 border-t border-[#DDE4F0]/80 pt-2.5 text-[11px]">
                        <span className="font-medium text-[#16A34A]">
                          {est.warrantyLabel}
                        </span>
                        <span className="text-[#64748B] tabular-nums">
                          Час: {est.durationLabel}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              <p className="mt-3 rounded-xl border border-[#DDE4F0] bg-[#F6F8FC] px-3.5 py-2.5 text-xs leading-relaxed text-[#475569]">
                <strong className="font-bold text-[#0B1220]">* 40–90 хв</strong>{" "}
                — якщо потрібна деталь уже є в майстерні. Якщо ж замовляємо
                запчастину спеціально для вашого пристрою, ремонт займає{" "}
                <strong className="font-semibold text-[#1338BE]">
                  від 1 до 3 днів залежно від моделі
                </strong>
                .
              </p>
            </div>
          </div>

          {/* Right 4 cols: Sticky Live Estimate Summary & 1-Click Booking */}
          <div className="lg:sticky lg:top-24 lg:col-span-4">
            <div className="overflow-hidden rounded-[1.75rem] bg-[#0B1D6B] p-6 text-white shadow-xl">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1 text-xs font-bold text-[#93C901]">
                  <span>Підсумок розрахунку</span>
                </span>
                <span className="text-xs text-white/70">Діагностика 0 ₴</span>
              </div>

              <div className="mt-4 space-y-3 border-b border-white/12 pb-4">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-white/60">
                    Пристрій
                  </p>
                  <p className="mt-0.5 font-display text-lg font-extrabold text-white">
                    {activeDeviceDisplayName}
                  </p>
                  {selectedEstimates.some((e) => e.isFallbackEstimate) && (
                    <p className="mt-1 inline-flex items-center rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-medium text-white/85">
                      Орієнтир за класом пристрою · точну суму узгодить майстер
                    </p>
                  )}
                  {hasQualitySensitiveWork && (
                    <p className="mt-0.5 text-xs text-[#93C901]">
                      Якість:{" "}
                      {
                        QUALITY_OPTIONS.find((q) => q.key === partQuality)
                          ?.label
                      }
                    </p>
                  )}
                </div>

                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-white/60">
                    Обрані види робіт ({selectedEstimates.length})
                  </p>
                  <ul className="mt-1.5 space-y-1.5">
                    {selectedEstimates.map((est) => (
                      <li
                        key={est.workType}
                        className="flex items-center justify-between gap-2 rounded-xl bg-white/8 px-3 py-2 text-xs"
                      >
                        <span className="font-medium text-white">
                          {est.workLabel}
                        </span>
                        <span className="shrink-0 font-bold text-[#93C901] tabular-nums whitespace-nowrap">
                          {formatPriceRange(est.minPrice, est.maxPrice)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="mt-4">
                <p className="text-xs text-white/75">
                  Орієнтовна вартість під ключ:
                </p>
                <p className="mt-1 font-display text-3xl font-extrabold tracking-tight text-[#93C901] tabular-nums">
                  {totalEstimateSummary.priceLabel}
                </p>
                <p className="mt-2 text-[11px] leading-relaxed text-white/70">
                  У суму вже входить деталь обраної якості, її доставка та
                  робота майстра з гарантією. Точну цифру узгодимо після огляду.
                </p>
                <p className="mt-2 rounded-xl bg-white/8 px-3 py-2 text-[11px] leading-relaxed text-white/85">
                  <strong className="text-[#93C901]">* Термін:</strong> 40–90 хв,
                  якщо деталь є на місці. Якщо замовляємо її під вашу модель —
                  від 1 до 3 днів.
                </p>
              </div>

              <button
                type="button"
                onClick={handleOpenCalculatorBooking}
                className="mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#93C901] px-5 text-sm font-extrabold text-[#0B1220] shadow-lg transition-all hover:bg-[#A4DC0B] active:scale-[0.99] cursor-pointer"
              >
                <span>Записатися з цим розрахунком</span>
                <span aria-hidden="true">↗</span>
              </button>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-[11px] text-white/70">
                <span className="inline-flex items-center gap-1">
                  <IconTruck size={13} className="text-[#93C901]" />
                  Візит у магазин або Нова Пошта
                </span>
                {phone && (
                  <a
                    href={`tel:${phone.replace(/[^\d+]/g, "")}`}
                    className="font-bold text-white hover:text-[#93C901] tabular-nums"
                  >
                    {phone}
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
        </div>
      </section>

      {/* 3. Services Price List Catalog */}
      <section className="mt-12">
        <div className="mb-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <h2 className="font-display text-2xl font-extrabold text-[#0B1220]">
              Стандартні сервісні послуги та тарифи
            </h2>
            <p className="mt-1 text-sm text-[#475569]">
              Натисніть «Записатися» на потрібній послузі — ми зафіксуємо модель
              і зручний час візиту або відправки Новою Поштою.
            </p>
          </div>

          {serviceCategoriesList.length > 1 && (
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setActiveServiceCat("")}
                className={cn(
                  "rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer",
                  activeServiceCat === ""
                    ? "border-[#1338BE] bg-[#1338BE] text-white"
                    : "border-[#DDE4F0] bg-white text-[#475569] hover:bg-[#EEF3FF]",
                )}
              >
                Усі ({services.length})
              </button>
              {serviceCategoriesList.map((cat) => {
                const active = activeServiceCat === cat;
                const spec = labelOf(serviceCategory, cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setActiveServiceCat(active ? "" : cat)}
                    className={cn(
                      "rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer",
                      active
                        ? "border-[#1338BE] bg-[#1338BE] text-white"
                        : "border-[#DDE4F0] bg-white text-[#0B1220] hover:bg-[#EEF3FF]",
                    )}
                  >
                    {spec.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {filteredServices.length > 0 ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredServices.map((service) => (
              <ServiceCard key={service.id} service={service} />
            ))}
          </div>
        ) : (
          <div className="rounded-3xl border border-[#DDE4F0] bg-white p-8 text-center">
            <p className="font-display text-lg font-bold text-[#0B1220]">
              Індивідуальний ремонт будь-якої складності
            </p>
            <p className="mt-2 text-sm text-[#475569]">
              Опишіть несправність у заявці — майстер зорієнтує по термінах та
              вартості.
            </p>
            <button
              type="button"
              onClick={() => openServiceBooking(null)}
              className="mt-5 mm-btn-pill text-sm cursor-pointer"
            >
              <span>Залишити заявку на ремонт</span>
              <span className="mm-btn-pill-arrow" aria-hidden="true">
                ↗
              </span>
            </button>
          </div>
        )}
      </section>
    </main>
  );
}
