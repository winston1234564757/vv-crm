"use client";

import { parseTrackLookupQuery } from "@/lib/repair-tracking";
import { MarketIcon, deviceSymbol } from "./MarketIcon";
import { useMemo, useState, type FormEvent } from "react";
import { useShopDraft } from "./useShopDraft";
import { useRouter } from "next/navigation";
import { IconCheck, IconClose } from "@/components/icons";
import { useCart } from "@/components/shop/CartProvider";
import { ServiceCard } from "@/components/shop/ServiceCard";
import Image from "next/image";
import { ArrowDown } from "lucide-react";
import landing from "./ServiceLanding.module.css";
import { labelOf, serviceCategory } from "@/lib/domain-labels";
import {
  REPAIR_DEVICE_CATEGORIES,
  REPAIR_MODELS,
  REPAIR_WORK_TYPES,
  repairTiming,
  estimateRepairWorkPrice,
  searchRepairModels,
  type PartQualityTier,
  type PriceEstimateResult,
  type RepairDeviceCategory,
  type RepairWorkTypeKey,
} from "@/lib/repair-price-engine";
import { cn } from "@/lib/utils/cn";
import { uah } from "@/lib/utils/money";
import { formatPhoneUk } from "@/lib/utils/phone";
import type { PublicShopService } from "@/types/shop";

interface RepairPageClientProps {
  services: PublicShopService[];
  extraModels: (typeof REPAIR_MODELS)[number][];
  phone?: string;
}

const QUALITY_OPTIONS: ReadonlyArray<{
  key: PartQualityTier;
  label: string;
  hint: string;
}> = [
  {
    key: "standard",
    label: "Стандарт",
    hint: "Доступна сумісна деталь",
  },
  {
    key: "optimal",
    label: "Оптимальний",
    hint: "Баланс ціни та ресурсу",
  },
  {
    key: "original",
    label: "Оригінал",
    hint: "Заводська деталь за наявності",
  },
];

function formatPriceRange(minPrice: number, maxPrice: number): string {
  return `${minPrice.toLocaleString("uk-UA")} – ${uah(maxPrice)}`;
}

export function RepairPageClient({ services, phone, extraModels }: RepairPageClientProps) {
  const models = useMemo(()=>[...REPAIR_MODELS,...extraModels],[extraModels]);
  const router = useRouter();
  const { openServiceBooking } = useCart();

  // 1. Live Tracker Widget state
  const [showTracking, setShowTracking] = useState(false);
  const [trackTokenInput, setTrackTokenInput] = useState("");

  const scope = "repair-calculator";
  const [deviceCategory, setDeviceCategory] =
    useShopDraft<RepairDeviceCategory>(scope, "category", "phone");
  const [selectedBrand, setSelectedBrand] = useShopDraft(scope, "brand", "");
  const [selectedSeries, setSelectedSeries] = useShopDraft(scope, "series", "");
  const [selectedModelId, setSelectedModelId] = useShopDraft(scope, "model", "");
  const [modelInput, setModelInput] = useShopDraft(scope, "query", "");
  const [showAllModels, setShowAllModels] = useState(false);
  const [partQuality, setPartQuality] = useShopDraft<PartQualityTier>(scope, "quality", "optimal");
  const [selectedWorkKeys, setSelectedWorkKeys] = useShopDraft<RepairWorkTypeKey[]>(scope, "work", []);

  // 3. Fixed Services Catalog category filter
  const [activeServiceCat, setActiveServiceCat] = useState<string>("");

  // Available brands for selected device category
  const brandPills = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const m of models) {
      if (m.deviceCategory !== deviceCategory) continue;
      if (!seen.has(m.brand)) {
        seen.add(m.brand);
        list.push(m.brand);
      }
    }
    return deviceCategory === "phone"
      ? [...list.filter(name => /Samsung|Redmi|Xiaomi/.test(name)), ...list.filter(name => !/Samsung|Redmi|Xiaomi/.test(name))]
      : list;
  }, [deviceCategory, models]);

  // Available series for selected category + brand
  const seriesPills = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const m of models) {
      if (m.deviceCategory !== deviceCategory) continue;
      if (selectedBrand !== "" && m.brand !== selectedBrand) continue;
      if (!seen.has(m.series)) {
        seen.add(m.series);
        list.push(m.series);
      }
    }
    return list;
  }, [deviceCategory, selectedBrand, models]);

  // Exact models filtered by category, brand, series and smart search input
  const filteredModels = useMemo(() => {
    const q = modelInput.trim();
    if (q !== "") {
      return searchRepairModels(q, deviceCategory, models);
    }
    return models.filter((m) => {
      if (m.deviceCategory !== deviceCategory) return false;
      if (selectedBrand !== "" && m.brand !== selectedBrand) return false;
      if (selectedSeries !== "" && m.series !== selectedSeries) return false;
      return true;
    });
  }, [deviceCategory, modelInput, selectedBrand, selectedSeries, models]);

  const MODEL_COLLAPSE_LIMIT = 12;
  const visibleModels = useMemo(() => {
    if (modelInput.trim() !== "" || selectedSeries !== "" || showAllModels) {
      return filteredModels;
    }
    return filteredModels.slice(0, MODEL_COLLAPSE_LIMIT);
  }, [filteredModels, modelInput, selectedSeries, showAllModels]);

  const activeModel = useMemo(() => {
    if (!selectedModelId) return null;
    return models.find((m) => m.id === selectedModelId) ?? null;
  }, [selectedModelId, models]);

  // Work types applicable to the active device category with calculated price ranges
  const workEstimates = useMemo<PriceEstimateResult[]>(() => {
    const applicable = REPAIR_WORK_TYPES.filter((w) =>
      w.deviceCategories.includes(deviceCategory),
    );
    return applicable.map((w) =>
      estimateRepairWorkPrice(w.key, {
        deviceCategory,
        brand: modelInput.trim() ? undefined : selectedBrand,
        series: modelInput.trim() ? undefined : selectedSeries,
        modelQuery: modelInput,
        modelId: selectedModelId || undefined,
        partQuality, models,
      }),
    );
  }, [
    deviceCategory, models,
    modelInput,
    partQuality,
    selectedBrand,
    selectedModelId,
    selectedSeries,
  ]);

  const selectedEstimates = useMemo(() => {
    const activeSet = new Set(selectedWorkKeys);
    const picked = workEstimates.filter((e) => activeSet.has(e.workType));
    return picked;
  }, [selectedWorkKeys, workEstimates]);

  const timing = repairTiming(selectedEstimates.map(est => est.workType));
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
    if (nextCat === deviceCategory) return;
    setDeviceCategory(nextCat);
    setSelectedBrand("");
    setSelectedSeries("");
    setSelectedModelId("");
    setModelInput("");
    setShowAllModels(false);
    setSelectedWorkKeys([]);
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
        return prev.filter((k) => k !== key);
      }
      return [...prev, key];
    });
  }

  function handleOpenCalculatorBooking() {
    if (!selectedEstimates.length) return;
    const catLabel =
      REPAIR_DEVICE_CATEGORIES.find((c) => c.key === deviceCategory)?.label ??
      "Пристрій";
    const resolvedModel =
      activeModel?.label ||
      modelInput.trim() ||
      selectedSeries ||
      selectedBrand ||
      catLabel;
    const workLabels = selectedEstimates.map((e) => e.workLabel);
    const primaryWorkSpec = REPAIR_WORK_TYPES.find(
      (w) => w.key === selectedEstimates[0]?.workType,
    );

    openServiceBooking(null, {
      deviceCategoryLabel: catLabel,
      brand: activeModel?.brand || (modelInput.trim() ? undefined : selectedBrand || undefined),
      deviceModel: activeModel || modelInput.trim() ? resolvedModel : "",
      workLabels,
      estimatedPriceLabel: totalEstimateSummary.priceLabel,
      estimatedDurationLabel: timing.duration,
      calculator: {
        category: deviceCategory,
        quality: partQuality,
        works: selectedEstimates.map(row => row.workType),
        modelId: activeModel?.id,
      },
      serviceCategoryKey: primaryWorkSpec?.serviceCategoryKey,
    });
  }

  function handleTrackSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const lookup = parseTrackLookupQuery(trackTokenInput);
    router.push(lookup.kind === "empty" ? "/track" : "/track/" + lookup.token);
  }

  const activeDeviceDisplayName =
    activeModel?.label ||
    modelInput.trim() ||
    selectedSeries ||
    selectedBrand ||
    REPAIR_DEVICE_CATEGORIES.find((c) => c.key === deviceCategory)?.label;

  return (
    <main className={landing.page}>
      <section className={landing.repair}>
        <Image src="/images/shop/workshop.webp" alt="" fill sizes="(min-width:1160px) 1100px, 100vw" loading="eager" />
        <h1>Ремонт<br />техніки</h1>
        <p>У нашій майстерні діагностика безкоштовна. Ціну погодимо до ремонту.</p>
        <a href="#repair-calculator">Розрахувати ціну <ArrowDown size={18} /></a>
      </section>
      <div className={landing.serviceLinks}>
        <button type="button" onClick={() => openServiceBooking(null)}>
          <MarketIcon name="repair" size={21} />Записатися
        </button>
        <button type="button" aria-expanded={showTracking} aria-controls="track-form"
          onClick={() => setShowTracking(!showTracking)}>
          <MarketIcon name="diag" size={21} />Статус ремонту
        </button>
      </div>
      <div hidden={!showTracking} id="track-form" className={landing.tracking}>
        <form onSubmit={handleTrackSubmit}>
          <input type="text" required value={trackTokenInput} onChange={e => setTrackTokenInput(e.target.value)}
            placeholder="Код із квитанції" name="tracking-code" autoComplete="off" spellCheck={false}
            aria-label="Код квитанції для перевірки статусу ремонту" />
          <button type="submit">Перевірити →</button>
        </form>
      </div>
      <p className="mt-3 text-sm leading-relaxed text-[#475569]">
        Потрібен ремонт годинника чи навушників?{" "}
        <button type="button" onClick={() => openServiceBooking(null)} className="font-bold text-[#1338BE] underline">Запитайте майстра</button>
      </p>
      <p className="mt-3 text-sm leading-relaxed text-[#475569]">Якщо пристрій передаємо партнерському сервісу й ви відмовляєтеся від ремонту, діагностика може коштувати до 500 грн.</p>

      {/* 2. INTERACTIVE REPAIR PRICE CALCULATOR */}
      <section
        id="repair-calculator"
        className="mt-5 scroll-mt-24 sm:mt-8"
      >
        <div className="rounded-[20px] border border-[#dde4f0] bg-white p-4 sm:p-8">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E6ECF5] pb-5">
          <div>
            <h2 className="font-display text-xl font-bold tracking-tight sm:text-3xl">Калькулятор ремонту</h2>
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
              className="hidden items-center gap-1.5 rounded-full border border-[#DDE4F0] bg-[#F6F8FC] lg:inline-flex px-3.5 py-2 text-xs font-semibold text-[#1338BE] transition-colors hover:bg-[#EEF3FF] cursor-pointer"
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
                  Який у вас пристрій?
                </h3>
              </div>

              <div className="grid grid-cols-2 gap-2.5 xl:grid-cols-4">
                {REPAIR_DEVICE_CATEGORIES.map((cat) => {
                  const active = deviceCategory === cat.key;
                  return (
                    <button
                      key={cat.key}
                      type="button"
                      aria-pressed={active}
                      onClick={() => handleDeviceCategoryChange(cat.key)}
                      className={cn(
                        "flex min-w-0 items-center gap-1.5 rounded-2xl border p-2 lg:flex-col lg:items-start lg:p-2.5 text-left transition-all cursor-pointer",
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
                        <MarketIcon name={deviceSymbol(cat.key)} size={22} />
                      </span>
                      <span className="text-xs font-bold text-[#0B1220] lg:text-sm">{cat.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* STEP 2: Brand -> Series -> Exact Model */}
            <div className="space-y-3 rounded-2xl border border-[#E6ECF5] bg-[#F6F8FC] p-3 sm:p-5">
              <div className="flex items-start gap-2.5 sm:items-center">
                <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#1338BE] text-xs font-extrabold text-white">
                  2
                </span>
                <h3 className="font-display text-base font-bold text-[#0B1220]">
                  <span className="lg:hidden">Яка модель?</span><span className="hidden lg:inline">Оберіть бренд, лінійку та точну модель</span>
                </h3>
              </div>

              <div className="hidden space-y-4 lg:block">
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
                    <MarketIcon name="search" size={15} />
                  </span>
                  <input
                    type="text"
                    value={modelInput}
                    onChange={(e) => {
                      setModelInput(e.target.value);
                      setSelectedBrand("");
                      setSelectedSeries("");
                      setSelectedModelId("");
                    }}
                    placeholder="Samsung A15, Redmi Note 13…"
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

              </div>
              <div className="space-y-3 lg:hidden">
                {activeModel ? (
                  <button type="button" onClick={() => handleBrandChange("")}
                    className="flex min-h-12 w-full items-center gap-2 rounded-xl bg-white px-3 text-left text-sm font-bold text-[#1338be] ring-1 ring-[#d6e0fa]">
                    <MarketIcon name={deviceSymbol(deviceCategory)} size={20} />
                    <span className="min-w-0 flex-1 break-words">{activeModel.label}</span>
                    <span className="text-xs underline">Змінити</span>
                  </button>
                ) : (
                  <>
                    <label className="flex min-h-12 items-center gap-2 rounded-xl bg-white px-3 text-[#1338be] ring-1 ring-[#c6d4ef] focus-within:ring-2 focus-within:ring-[#1338be]">
                      <MarketIcon name="search" size={20}/>
                      <input type="search" autoComplete="off" value={modelInput}
                        className="min-w-0 flex-1 bg-transparent text-base text-[#0b1220] outline-none"
                        onChange={e => {
                          setModelInput(e.target.value);
                          setSelectedBrand("");
                          setSelectedSeries("");
                          setShowAllModels(false);
                        }}
                        aria-label="Знайти модель пристрою"
                        placeholder={{phone:"Redmi Note 13, Galaxy A15",tablet:"iPad, Galaxy Tab",laptop:"Lenovo, Asus, MacBook",printer:"Epson, Canon"}[deviceCategory]} />
                    </label>
                    {!modelInput.trim() && brandPills.length > 0 && (
                      <select aria-label="Знайти за брендом" value={selectedBrand}
                        onChange={e => handleBrandChange(e.target.value)}
                        className="min-h-11 w-full rounded-xl border border-[#d6e0fa] bg-white px-3 text-sm font-semibold text-[#1338be]">
                        <option value="">Або виберіть бренд</option>
                        {brandPills.map(brand => <option key={brand}>{brand}</option>)}
                      </select>
                    )}
                    {!!(modelInput.trim() || selectedBrand) && (filteredModels.length ? (
                      <div className="max-h-52 divide-y divide-[#e6ecf5] overflow-y-auto rounded-xl border border-[#dde4f0] bg-white">
                        {filteredModels.map(m => (
                          <button key={m.id} type="button" onClick={() => {
                            setSelectedBrand(m.brand);
                            setSelectedSeries(m.series);
                            setSelectedModelId(m.id);
                            setModelInput("");
                          }} className="flex min-h-11 w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm font-semibold active:bg-[#eef3ff]">
                            {m.label}<span aria-hidden="true" className="text-[#1338be]">→</span>
                          </button>
                        ))}
                      </div>
                    ) : <p className="text-sm text-[#475569]">Цієї моделі немає в списку. Покажемо орієнтовну ціну, майстер уточнить її до ремонту.</p>)}
                  </>
                )}
              </div>

              {/* 2.4 Part Quality Selector */}
              {(deviceCategory === "phone" ||
                deviceCategory === "tablet" ||
                deviceCategory === "laptop") && (
                <div className={cn("border-t border-[#DDE4F0] pt-3.5", !hasQualitySensitiveWork && "hidden lg:block")}>
                  <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                    Клас деталі <span className="hidden lg:inline">(для заміни дисплея та АКБ)</span>
                  </p>
                  <div className="flex flex-wrap gap-1.5 lg:grid lg:grid-cols-3">
                    {QUALITY_OPTIONS.map((opt) => {
                      const active = partQuality === opt.key;
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          aria-pressed={active} onClick={() => setPartQuality(opt.key)}
                          className={cn(
                            "grow rounded-xl border px-2 py-3 text-center lg:text-left transition-all cursor-pointer",
                            active
                              ? "border-[#1338BE] bg-white ring-2 ring-[#1338BE]/25"
                              : "border-[#DDE4F0] bg-white/70 hover:bg-white",
                          )}
                        >
                          <p className="text-xs font-bold text-[#0B1220]">
                            {opt.label}
                          </p>
                          <p className="hidden text-[11px] text-[#475569] lg:block">
                            {opt.hint}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                  <p className="mt-2 text-xs text-[#475569] lg:hidden">{QUALITY_OPTIONS.find(q => q.key === partQuality)?.hint}</p>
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
                    Що відремонтувати?
                  </h3>
                </div>
                <span className="hidden text-xs font-medium text-[#475569] lg:inline">
                  Орієнтир для:{" "}
                  <strong className="font-bold text-[#1338BE]">
                    {activeDeviceDisplayName}
                  </strong>
                </span>
              </div>

              {selectedEstimates.length > 0 ? <a href="#repair-result" className="mb-3 flex min-h-14 flex-wrap items-center justify-between gap-1 rounded-2xl bg-[#0b1d6b] px-4 py-3 text-sm font-semibold text-white lg:hidden">
                <span>До підсумку ↓</span>
                <strong aria-live="polite" className="text-[#c1f944] tabular-nums">{totalEstimateSummary.priceLabel}</strong>
              </a> : <p className="mb-3 text-sm text-[#475569]">Виберіть одну або кілька робіт, щоб побачити суму.</p>}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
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
                      aria-pressed={active} onClick={() => toggleWorkKey(est.workType)}
                      className={cn(
                        "flex flex-col justify-between rounded-2xl border p-3 lg:p-4 text-left transition-all active:scale-[0.99] cursor-pointer",
                        active
                          ? "border-[#1338BE] bg-[#EEF3FF]/85 ring-2 ring-[#1338BE]/25 shadow-xs"
                          : "border-[#DDE4F0] bg-white hover:border-[#1338BE]/40 hover:bg-[#F6F8FC]",
                      )}
                    >
                      <div>
                        <div className="flex flex-wrap items-start justify-between gap-2 lg:flex-nowrap">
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
                            <span className="text-sm font-bold leading-snug text-[#0B1220] lg:font-display">
                              <span className="lg:hidden">{spec.shortLabel}</span><span className="hidden lg:inline">{spec.label}</span>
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

                        <p className={cn("mt-1.5 text-xs leading-relaxed text-[#475569]", !active && "hidden lg:block")}>
                          {spec.description}
                        </p>
                      </div>

                      <div className={cn("mt-3 flex-wrap items-center justify-between gap-1.5 border-t border-[#DDE4F0]/80 pt-2.5 text-[11px]", active ? "flex" : "hidden lg:flex")}>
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

              <p className="mt-3 hidden lg:block rounded-xl border border-[#DDE4F0] bg-[#F6F8FC] px-3.5 py-2.5 text-xs leading-relaxed text-[#475569]">
                * Час вказано за наявності деталі в майстерні. Якщо її потрібно замовити, майстер уточнить строк.
              </p>
            </div>
          </div>

          {/* Right 4 cols: Sticky Live Estimate Summary & 1-Click Booking */}
          <div id="repair-result" className="scroll-mt-24 lg:sticky lg:top-24 lg:col-span-4">
            {!selectedEstimates.length ? <div className="hidden rounded-3xl bg-[#0B1D6B] p-6 text-white lg:block">
              <MarketIcon name="repair" size={28} />
              <h3 className="mt-4 font-display text-lg font-bold">Підсумок розрахунку</h3>
              <p className="mt-2 text-sm">Оберіть роботи для розрахунку вартості ремонту.</p>
            </div> : <div className="overflow-hidden rounded-[1.75rem] bg-[#0B1D6B] p-6 text-white shadow-xl">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1 text-xs font-bold text-[#93C901]">
                  <span>Підсумок розрахунку</span>
                </span>
                <span className="text-xs text-white/70">{timing.partner ? "Партнерський сервіс" : "Діагностика в нас 0 ₴"}</span>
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
                <p className="mt-1 font-display text-xl sm:text-3xl font-extrabold tracking-tight text-[#bcf333] tabular-nums">
                  {totalEstimateSummary.priceLabel}
                </p>
                <p className="mt-2 text-[11px] leading-relaxed text-white/70">
                  {hasQualitySensitiveWork && "Враховано обраний клас деталі. "}Точну ціну узгодимо після огляду.
                </p>
                <p className="mt-2 rounded-xl bg-white/8 px-3 py-2 text-[11px] leading-relaxed text-white/85">
                  <strong className="text-[#bcf333]">{timing.duration}</strong>
                  {timing.needsPart && " за наявності деталі. Строк постачання уточнить майстер."}
                  {timing.partner && <span className="mt-2 block text-sm">Складну пайку виконує партнерський сервіс. Якщо відмовитеся від ремонту, діагностика в партнера може коштувати до 500 грн. У нас вона безкоштовна.</span>}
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
                  <MarketIcon name="delivery" size={13} className="text-[#93C901]" />
                  Візит у магазин або Нова Пошта
                </span>
                {phone && (
                  <a
                    href={`tel:${phone.replace(/[^\d+]/g, "")}`}
                    className="font-bold text-white hover:text-[#93C901] tabular-nums"
                  >
                    {formatPhoneUk(phone)}
                  </a>
                )}
              </div>
            </div>}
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
      <section className={landing.conditions}>
        <h2>Перед ремонтом</h2>
        <details className={landing.faq}>
          <summary>Як передати пристрій?</summary>
          <p>Приносьте його в магазин у Березівці або надсилайте Новою поштою. Відправлення до нас оплачуєте ви. Якщо для накладної доступне «Легке повернення», повернемо безкоштовно. В інших випадках зворотну доставку теж оплачуєте ви.</p>
        </details>
        <details className={landing.faq}>
          <summary>Коли залучаєте партнерський сервіс?</summary>
          <p>Для складної пайки на платі можемо передати пристрій партнерам. Попередимо про це й погодимо умови. У нашій майстерні діагностика безкоштовна. У партнерів у разі відмови від ремонту вона може коштувати до 500 грн.</p>
        </details>
        <details className={landing.faq}>
          <summary>Чи потрібен пароль?</summary>
          <p>Щоб перевірити замінену деталь, зазвичай потрібно розблокувати пристрій. Фото й файли нам не потрібні. Пароль у заявці не вказуйте. Як надати доступ, домовтеся з майстром.</p>
        </details>
        <details className={landing.faq}>
          <summary>Яка гарантія на ремонт?</summary>
          <p>Зазвичай від 3 місяців. Строк залежить від деталі. Після потрапляння вологи чи попереднього ремонту в іншому сервісі він може бути коротшим. Умови погодимо до початку робіт.</p>
        </details>
      </section>
    </main>
  );
}
