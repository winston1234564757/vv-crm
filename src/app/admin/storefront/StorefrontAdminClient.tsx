"use client";

import { useCallback, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { Input } from "@/components/ui/Input";
import { Tabs, type TabItem } from "@/components/ui/Tabs";
import {
  IconBox,
  IconCheck,
  IconRepair,
  IconRocket,
  IconSale,
  IconTruck,
  IconWarning,
} from "@/components/icons";
import { updateStorefrontSettingsAction } from "@/lib/actions/storefront";
import type { StorefrontAdminData } from "@/lib/data-storefront-admin";
import { uah } from "@/lib/utils/money";
import { BannersTab } from "./components/BannersTab";
import { BundlesTab } from "./components/BundlesTab";
import { PromosTab } from "./components/PromosTab";
import { Care365Tab } from "./components/Care365Tab";
import { ReviewsTab } from "./components/ReviewsTab";
import { TradeInTab } from "./components/TradeInTab";

export type StorefrontTabKey = "banners" | "promos" | "bundles" | "trade-in" | "reviews" | "care";

const LAST_NONZERO_THRESHOLD_FALLBACK = 3000;

export interface StorefrontAdminClientProps {
  initialData: StorefrontAdminData;
  initialTab?: StorefrontTabKey;
}

export function StorefrontAdminClient({
  initialData,
  initialTab = "banners",
}: StorefrontAdminClientProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<StorefrontTabKey>(initialTab);

  const [prevInitialData, setPrevInitialData] = useState(initialData);
  const [banners, setBanners] = useState(initialData.banners);
  const [promotions, setPromotions] = useState(initialData.promotions);
  const [bundles, setBundles] = useState(initialData.bundles);
  const [tradeInRequests, setTradeInRequests] = useState(
    initialData.tradeInRequests,
  );

  // Free shipping threshold controls
  const initialThreshold = initialData.settings.free_shipping_threshold;
  const [savedThreshold, setSavedThreshold] = useState<number>(initialThreshold);
  const [freeShippingEnabled, setFreeShippingEnabled] = useState<boolean>(
    initialThreshold > 0,
  );
  const [thresholdInput, setThresholdInput] = useState<string>(
    initialThreshold > 0
      ? String(initialThreshold)
      : String(LAST_NONZERO_THRESHOLD_FALLBACK),
  );
  const [keepDefaultHeroSlides, setKeepDefaultHeroSlides] = useState<boolean>(
    initialData.settings.keep_default_hero_slides ?? true,
  );
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [settingsSuccess, setSettingsSuccess] = useState<string | null>(null);
  const [settingsError, setSettingsError] = useState<string | null>(null);

  if (prevInitialData !== initialData) {
    setPrevInitialData(initialData);
    setBanners(initialData.banners);
    setPromotions(initialData.promotions);
    setBundles(initialData.bundles);
    setTradeInRequests(initialData.tradeInRequests);
    const nextThreshold = initialData.settings.free_shipping_threshold;
    setSavedThreshold(nextThreshold);
    setFreeShippingEnabled(nextThreshold > 0);
    if (nextThreshold > 0) {
      setThresholdInput(String(nextThreshold));
    }
    setKeepDefaultHeroSlides(
      initialData.settings.keep_default_hero_slides ?? true,
    );
  }

  const handleRefresh = useCallback(() => {
    router.refresh();
  }, [router]);

  const newTradeInCount = useMemo(
    () => tradeInRequests.filter((r) => r.status === "new").length,
    [tradeInRequests],
  );

  const tabs: TabItem<StorefrontTabKey>[] = useMemo(
    () => [
      {
        value: "banners",
        label: "Банери",
        icon: <IconRocket size={15} />,
        count: banners.length,
      },
      {
        value: "promos",
        label: "Промокоди",
        icon: <IconSale size={15} />,
        count: promotions.length,
      },
      {
        value: "bundles",
        label: "Комплекти",
        icon: <IconBox size={15} />,
        count: bundles.length,
      },
      {
        value: "trade-in",
        label: "Trade-In",
        icon: <IconRepair size={15} />,
        count: newTradeInCount,
      },
      {value:"care",label:"Care 365+"},
      {value:"reviews",label:"Відгуки",count:initialData.reviews?.filter(row=>row.visible).length},
    ],
    [initialData.reviews,banners.length, promotions.length, bundles.length, newTradeInCount],
  );

  const handleSaveShippingThreshold = async (
    e: React.FormEvent<HTMLFormElement>,
  ) => {
    e.preventDefault();
    setSettingsError(null);
    setSettingsSuccess(null);

    const nextThreshold = freeShippingEnabled ? Number(thresholdInput) : 0;
    if (
      freeShippingEnabled &&
      (!Number.isFinite(nextThreshold) || nextThreshold <= 0)
    ) {
      setSettingsError(
        "Вкажіть суму порогу більшу за 0 ₴ або вимкніть безкоштовну доставку.",
      );
      return;
    }

    setIsSavingSettings(true);
    const result = await updateStorefrontSettingsAction({
      free_shipping_threshold: nextThreshold,
      keep_default_hero_slides: keepDefaultHeroSlides,
    });
    setIsSavingSettings(false);

    if (!result.success) {
      setSettingsError(result.error ?? "Не вдалося зберегти налаштування.");
      return;
    }

    const confirmed = result.data?.free_shipping_threshold ?? 0;
    const confirmedKeepDefaults = result.data?.keep_default_hero_slides ?? true;
    setSavedThreshold(confirmed);
    setFreeShippingEnabled(confirmed > 0);
    setKeepDefaultHeroSlides(confirmedKeepDefaults);
    if (confirmed > 0) {
      setThresholdInput(String(confirmed));
    }
    setSettingsSuccess(
      confirmed > 0
        ? `Збережено: доставка від ${uah(confirmed)} · ${confirmedKeepDefaults ? "стандартні слайди збережено" : "лише кастомні Hero-банери"}`
        : `Збережено: доставку вимкнено · ${confirmedKeepDefaults ? "стандартні слайди збережено" : "лише кастомні Hero-банери"}`,
    );
    handleRefresh();
  };

  return (
    <div className="mx-auto w-full max-w-[1440px] space-y-6 pb-24 md:pb-8">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-ink text-balance">
            Вітрина і Промо
          </h1>
          <p className="text-sm text-muted">
            Керування банерами, маркетинговими промокодами, комплектами,
            заявками Trade-In та умовами доставки на{" "}
            <span className="font-mono text-xs text-ink">/shop</span>.
          </p>
        </div>

        <a
          href="/shop"
          target="_blank"
          rel="noopener noreferrer"
          className="btn-press inline-flex h-9 w-fit items-center gap-1.5 rounded-[var(--radius-md)] border border-border-strong bg-surface px-3.5 text-xs font-medium text-ink transition-colors hover:bg-hover"
        >
          Відкрити вітрину ↗
        </a>
      </div>

      {/* Storefront Settings Strip */}
      <form
        onSubmit={(e) => void handleSaveShippingThreshold(e)}
        className="rounded-[var(--radius-xl)] border border-border bg-surface p-4 shadow-[0_1px_2px_oklch(0%_0_0/0.03)] space-y-3"
      >
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-accent-subtle text-accent-ink">
              <IconTruck size={18} />
            </span>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-semibold text-ink">
                  Поріг безкоштовної доставки
                </h2>
                <Badge tone={savedThreshold > 0 ? "success" : "neutral"} dot>
                  {savedThreshold > 0
                    ? `Активно: від ${uah(savedThreshold)}`
                    : "Вимкнено (0 ₴)"}
                </Badge>
              </div>
              <p className="text-xs text-muted">
                Поріг діє після знижок для Нової пошти й кур’єра по Березівці. Без акції доставка по місту коштує 100 грн.
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="pb-2">
              <Checkbox
                checked={freeShippingEnabled}
                onChange={(e) => {
                  setSettingsSuccess(null);
                  setSettingsError(null);
                  setFreeShippingEnabled(e.target.checked);
                }}
                label={
                  freeShippingEnabled
                    ? "Увімкнено"
                    : "Вимкнено (0 ₴)"
                }
              />
            </div>

            <div className="w-full sm:w-44">
              <Input
                label="Поріг (₴)"
                type="number"
                min={1}
                max={1000000}
                step={50}
                disabled={!freeShippingEnabled}
                value={freeShippingEnabled ? thresholdInput : "0"}
                onChange={(e) => {
                  setSettingsSuccess(null);
                  setSettingsError(null);
                  setThresholdInput(e.target.value);
                }}
              />
            </div>

            <Button
              type="submit"
              variant="primary"
              size="md"
              isLoading={isSavingSettings}
              leadingIcon={<IconCheck size={15} />}
            >
              Зберегти
            </Button>
          </div>
        </div>

        {/* Hero Default Slides Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-3">
          <Checkbox
            checked={keepDefaultHeroSlides}
            onChange={(e) => {
              setSettingsSuccess(null);
              setSettingsError(null);
              setKeepDefaultHeroSlides(e.target.checked);
            }}
            label="Залишати стандартні Hero-слайди МобіМаркет разом із моїми кастомними банерами"
          />
          <span className="text-xs text-muted">
            {keepDefaultHeroSlides
              ? "Кастомні слайди йдуть першими + стандартні"
              : "Показуються лише ваші кастомні (якщо є)"}
          </span>
        </div>

        {(settingsSuccess || settingsError) && (
          <div className="border-t border-border-subtle pt-2.5">
            {settingsError && (
              <p className="inline-flex items-center gap-1.5 text-xs font-medium text-danger">
                <IconWarning size={14} />
                <span>{settingsError}</span>
              </p>
            )}
            {settingsSuccess && !settingsError && (
              <p className="inline-flex items-center gap-1.5 text-xs font-medium text-success">
                <IconCheck size={14} />
                <span>{settingsSuccess}</span>
              </p>
            )}
          </div>
        )}
      </form>

      {/* Tabs Strip */}
      <Tabs
        tabs={tabs}
        value={activeTab}
        onValueChange={setActiveTab}
        aria-label="Розділи керування вітриною"
      />

      {/* Tab Content */}
      <div>
        {activeTab === "banners" && (
          <BannersTab
            banners={banners}
            onBannersChange={setBanners}
            onRefresh={handleRefresh}
          />
        )}

        {activeTab === "promos" && (
          <PromosTab
            promotions={promotions}
            partners={initialData.partners}
            onPromotionsChange={setPromotions}
            onRefresh={handleRefresh}
          />
        )}

        {activeTab === "bundles" && (
          <BundlesTab
            bundles={bundles}
            onBundlesChange={setBundles}
            onRefresh={handleRefresh}
          />
        )}

        {activeTab === "care" && <Care365Tab />}
        {activeTab === "reviews" && <ReviewsTab rows={initialData.reviews} />}
        {activeTab === "trade-in" && (
          <TradeInTab
            requests={tradeInRequests}
            options={initialData.exchangeOptions}
            onRequestsChange={setTradeInRequests}
            onRefresh={handleRefresh}
          />
        )}
      </div>
    </div>
  );
}
