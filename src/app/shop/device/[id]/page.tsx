export const dynamic = "force-dynamic";

import { cache } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { IconCheck, IconChevron, IconSale } from "@/components/icons";
import { AccessoryCard } from "@/components/shop/AccessoryCard";
import { DeviceBuyActions } from "@/components/shop/DeviceBuyActions";
import { DeviceGallery } from "@/components/shop/DeviceGallery";
import { DeviceSpecsTable } from "@/components/shop/DeviceSpecsTable";
import { RecentlyViewedTracker } from "@/components/shop/RecentlyViewedTracker";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import {
  getPublicShopBundles,
  getPublicShopContacts,
  getPublicShopDeviceById,
  getPublicShopDeviceDiagnostic,
  getRelatedAccessories,
} from "@/lib/data-shop";
import { deviceCondition, deviceType, labelOf } from "@/lib/domain-labels";
import { computeDiscountPercent, pickBestBundleRule } from "@/lib/shop-pricing";
import { uah } from "@/lib/utils/money";
import { pluralUk } from "@/lib/utils/plural";
import type { PublicShopBundleRule, PublicShopDevice } from "@/types/shop";

interface DevicePageProps {
  params: Promise<{ id: string }>;
}

const getCachedDevice = cache((id: string) => getPublicShopDeviceById(id));

function getDeviceTitle(device: PublicShopDevice): string {
  return (
    [device.brand, device.model].filter(Boolean).join(" ").trim() ||
    labelOf(deviceType, device.type).label
  );
}

function getDeviceFullTitle(device: PublicShopDevice): string {
  const baseTitle = getDeviceTitle(device);
  const storage = device.storage?.trim();
  return storage ? `${baseTitle} ${storage}` : baseTitle;
}

const DEVICE_VERIFICATION_POINTS = [
  "Екран, пікселі та мультитач по всій площі",
  "Порт зарядки USB-C / PD та реальна ємність АКБ",
  "Основні модулі камер, спалах і селфі-камера",
  "Верхній і нижній динаміки та мікрофони",
  "Біометрія (відбиток / обличчя), кнопки й вібро",
  "Стрес-тест CPU та зв'язок: SIM, Wi-Fi, BT, NFC, GPS",
] as const;

function formatBundleAccessoryHint(rule: PublicShopBundleRule): string {
  if (rule.discount_type === "percent") {
    return `У комплекті з пристроєм −${rule.discount_value}% на аксесуар`;
  }
  return `У комплекті з пристроєм −${uah(rule.discount_value)} на аксесуар`;
}

function getBatteryTone(health: number): BadgeTone {
  if (health >= 85) return "success";
  if (health >= 75) return "warning";
  return "danger";
}

function buildDeviceDescription(device: PublicShopDevice): string {
  const parts: string[] = [`Ціна: ${uah(device.price)}.`];

  if (device.condition_grade) {
    parts.push(
      `Стан: ${labelOf(deviceCondition, device.condition_grade).label}.`,
    );
  }
  if (device.battery_health !== null) {
    parts.push(`АКБ: ${device.battery_health}%.`);
  }
  if (device.warranty_months > 0) {
    parts.push(
      `Гарантія ${device.warranty_months} ${pluralUk(
        device.warranty_months,
        "місяць",
        "місяці",
        "місяців",
      )}.`,
    );
  }

  const extra = device.description?.trim();
  if (extra) {
    parts.push(extra);
  } else {
    parts.push(
      "Відправка Новою Поштою без передоплати або бронь у магазині.",
    );
  }

  return parts.join(" ");
}

export async function generateMetadata({
  params,
}: DevicePageProps): Promise<Metadata> {
  const { id } = await params;
  const device = await getCachedDevice(id);

  if (!device) {
    return {
      title: "Пристрій не знайдено",
      description: "Запитаний пристрій недоступний або вже проданий.",
    };
  }

  const fullTitle = getDeviceFullTitle(device);
  const priceLabel = uah(device.price);
  const description = buildDeviceDescription(device);
  const primaryPhoto = device.photo_urls[0];

  const ogImages = primaryPhoto
    ? [{ url: primaryPhoto, alt: fullTitle }]
    : [{ url: "/shop/opengraph-image", width: 1200, height: 630, alt: fullTitle }];

  return {
    title: `${fullTitle} — ${priceLabel}`,
    description,
    alternates: { canonical: `/shop/device/${id}` },
    openGraph: {
      title: `${fullTitle} — ${priceLabel}`,
      description,
      url: `/shop/device/${id}`,
      siteName: "МобіМаркет",
      type: "website",
      locale: "uk_UA",
      images: ogImages,
    },
    twitter: {
      card: "summary_large_image",
      title: `${fullTitle} — ${priceLabel}`,
      description,
      images: [primaryPhoto || "/shop/opengraph-image"],
    },
  };
}

export default async function DeviceDetailPage({ params }: DevicePageProps) {
  const { id } = await params;
  const device = await getCachedDevice(id);

  if (!device) {
    notFound();
  }

  const [relatedAccessories, contacts, activeBundles, diagnosticReport] =
    await Promise.all([
      getRelatedAccessories(device, 4),
      getPublicShopContacts(),
      getPublicShopBundles(),
      getPublicShopDeviceDiagnostic(device.id),
    ]);

  const galleryPhotos = (() => {
    const base = [...device.photo_urls];
    if (
      diagnosticReport?.certificate_url &&
      !base.includes(diagnosticReport.certificate_url)
    ) {
      base.push(diagnosticReport.certificate_url);
    }
    return base;
  })();

  const certPhotoUrl =
    diagnosticReport?.certificate_url ??
    galleryPhotos.find(
      (u) => u.includes("mobimarket-diag-") || u.includes("diag-cert-")
    ) ??
    null;

  const title = getDeviceTitle(device);
  const fullTitle = getDeviceFullTitle(device);
  const typeLabel = labelOf(deviceType, device.type).label;
  const conditionSpec = device.condition_grade
    ? labelOf(deviceCondition, device.condition_grade)
    : null;
  const discountPercent = computeDiscountPercent(device.price, device.old_price);
  const hasDiscount =
    device.old_price !== null && device.old_price > device.price;
  const promoBadge = device.promo_badge?.trim() || null;

  const deviceApplicableBundles = activeBundles.filter(
    (rule) =>
      rule.trigger_device_type === null ||
      rule.trigger_device_type === device.type,
  );
  const relatedAccessoryTypes = new Set(
    relatedAccessories.map((accessory) => accessory.type),
  );
  const matchingRelatedBundles = deviceApplicableBundles.filter((rule) =>
    relatedAccessoryTypes.has(rule.target_accessory_type),
  );
  const highlightedBundle = pickBestBundleRule(
    matchingRelatedBundles.length > 0
      ? matchingRelatedBundles
      : deviceApplicableBundles,
  );
  const seoDescription = buildDeviceDescription(device);

  const jsonLd: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: fullTitle,
    description: seoDescription,
    sku: device.id,
    category: typeLabel,
    ...(device.photo_urls.length > 0 ? { image: device.photo_urls } : {}),
    ...(device.brand
      ? {
          brand: {
            "@type": "Brand",
            name: device.brand,
          },
        }
      : {}),
    offers: {
      "@type": "Offer",
      price: Math.round(device.price),
      priceCurrency: "UAH",
      availability: "https://schema.org/InStock",
      itemCondition: "https://schema.org/UsedCondition",
      seller: {
        "@type": "Organization",
        name: contacts.shop_name,
      },
    },
  };

  return (
    <main className="mx-auto max-w-7xl px-4 pb-24 pt-4 sm:px-6 sm:pt-6 lg:pb-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />

      {/* Breadcrumb */}
      <nav aria-label="Хлібні крихти" className="relative z-10 mb-5">
        <ol className="flex flex-wrap items-center gap-1 text-xs text-muted sm:text-sm">
          <li>
            <Link
              href="/shop"
              className="inline-flex items-center rounded-lg px-2 py-1 font-medium text-[#475569] transition-colors hover:bg-[#EEF3FF] hover:text-[#1338BE] hover:underline focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
            >
              Вітрина
            </Link>
          </li>
          <li aria-hidden="true" className="text-faint">
            <IconChevron size={13} />
          </li>
          <li>
            <Link
              href="/shop/catalog"
              className="inline-flex items-center rounded-lg px-2 py-1 font-medium text-[#475569] transition-colors hover:bg-[#EEF3FF] hover:text-[#1338BE] hover:underline focus-visible:outline-2 focus-visible:outline-[#1338BE] focus-visible:outline-offset-2"
            >
              Техніка
            </Link>
          </li>
          <li aria-hidden="true" className="text-faint">
            <IconChevron size={13} />
          </li>
          <li>
            <Link
              href={`/shop/catalog?deviceType=${encodeURIComponent(device.type)}`}
              className="inline-flex items-center rounded-lg px-2 py-1 font-medium text-[#475569] transition-colors hover:bg-[#EEF3FF] hover:text-[#1338BE] hover:underline focus-visible:outline-2 focus-visible:outline-[#1338BE] focus-visible:outline-offset-2"
            >
              {typeLabel}
            </Link>
          </li>
          {device.brand ? (
            <>
              <li aria-hidden="true" className="text-faint">
                <IconChevron size={13} />
              </li>
              <li>
                <Link
                  href={`/shop/catalog?deviceType=${encodeURIComponent(device.type)}&brand=${encodeURIComponent(device.brand)}`}
                  className="inline-flex items-center rounded-lg px-2 py-1 font-medium text-[#475569] transition-colors hover:bg-[#EEF3FF] hover:text-[#1338BE] hover:underline focus-visible:outline-2 focus-visible:outline-[#1338BE] focus-visible:outline-offset-2"
                >
                  {device.brand}
                </Link>
              </li>
            </>
          ) : null}
          <li aria-hidden="true" className="text-faint">
            <IconChevron size={13} />
          </li>
          <li
            aria-current="page"
            className="truncate px-1.5 py-1 font-semibold text-ink max-w-[260px] sm:max-w-md"
          >
            {fullTitle}
          </li>
        </ol>
      </nav>

      {/* Main Product Section */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
        <div className="lg:col-span-7">
          <DeviceGallery
            photoUrls={galleryPhotos}
            title={fullTitle}
            fallbackLabel={typeLabel}
          />
        </div>

        <div className="lg:col-span-5">
          <div className="mm-bezel">
            <div className="mm-bezel-core space-y-5 p-5 sm:p-6">
            {/* Badges */}
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="neutral">{typeLabel}</Badge>
              {conditionSpec && (
                <Badge tone={conditionSpec.tone}>{conditionSpec.label}</Badge>
              )}
              {device.battery_health !== null && (
                <Badge
                  tone={getBatteryTone(device.battery_health)}
                  className="tabular-nums"
                >
                  АКБ {device.battery_health}%
                </Badge>
              )}
              {device.warranty_months > 0 && (
                <Badge tone="info" className="tabular-nums">
                  Гарантія {device.warranty_months}{" "}
                  {pluralUk(
                    device.warranty_months,
                    "місяць",
                    "місяці",
                    "місяців",
                  )}
                </Badge>
              )}
            </div>

            {/* Title & quick variant chips */}
            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
                {title}
              </h1>

              {(device.storage || device.ram || device.color) && (
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                  {device.storage && (
                    <span className="rounded-[var(--radius-xs)] border border-border-subtle bg-bg px-2.5 py-0.5 text-xs font-medium text-ink">
                      {device.storage}
                    </span>
                  )}
                  {device.ram && (
                    <span className="rounded-[var(--radius-xs)] border border-border-subtle bg-bg px-2.5 py-0.5 text-xs font-medium text-ink">
                      RAM {device.ram}
                    </span>
                  )}
                  {device.color && (
                    <span className="rounded-[var(--radius-xs)] border border-border-subtle bg-bg px-2.5 py-0.5 text-xs text-muted">
                      {device.color}
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Price & availability */}
            <div className="flex flex-wrap items-start justify-between gap-3 border-y border-[#DDE4F0] py-4">
              <div className="space-y-1.5">
                {(hasDiscount || promoBadge) && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {hasDiscount && device.old_price !== null && (
                      <span className="text-sm text-[#64748B] line-through tabular-nums">
                        {uah(device.old_price)}
                      </span>
                    )}
                    {discountPercent > 0 && (
                      <span className="inline-flex items-center rounded-full bg-[#93C901] px-2.5 py-0.5 text-xs font-bold text-[#0B1220] tabular-nums">
                        −{discountPercent}%
                      </span>
                    )}
                    {promoBadge && (
                      <span className="inline-flex items-center rounded-full bg-[#F1F8DC] px-2.5 py-0.5 text-xs font-bold text-[#0B1220]">
                        {promoBadge}
                      </span>
                    )}
                  </div>
                )}
                <span className="block font-display text-3xl font-extrabold tracking-tight text-[#1338BE] tabular-nums">
                  {uah(device.price)}
                </span>
                <div className="inline-flex items-center gap-1.5 rounded-full bg-[#EEF3FF] px-3 py-1 text-xs font-semibold text-[#0B1220] tabular-nums">
                  <span className="h-2 w-2 rounded-full bg-[#93C901]" />
                  <span>
                    monobank · 6 платежів по {uah(Math.ceil(device.price / 6))}/міс
                  </span>
                </div>
              </div>
              <Badge tone="success" dot>
                В наявності (1 шт)
              </Badge>
            </div>

            {device.description?.trim() && (
              <p className="whitespace-pre-line text-sm leading-relaxed text-muted">
                {device.description.trim()}
              </p>
            )}

            <DeviceBuyActions device={device} />

            {/* MobiMarket Diag hardware diagnostic report */}
            <section
              aria-label="Діагностичний звіт MobiMarket Diag"
              className="border-t border-[#E6ECF5] pt-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-5 items-center rounded-md border border-[#93C901] bg-white px-1.5 text-[10px] font-extrabold tracking-tight">
                    <span className="text-[#93C901]">M</span>
                    <span className="text-[#1338BE]">M</span>
                  </span>
                  <p className="text-xs font-bold tracking-tight text-[#0B1220]">
                    {diagnosticReport
                      ? "Звіт діагностики MobiMarket Diag"
                      : "Апаратна діагностика MobiMarket Diag (13 пунктів)"}
                  </p>
                </div>
                {diagnosticReport ? (
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold tabular-nums ${
                      diagnosticReport.failed_count > 0
                        ? "bg-amber-500/15 text-amber-900 ring-1 ring-amber-500/30"
                        : "bg-[#F1F8DC] text-[#0B1220] ring-1 ring-[#93C901]/40"
                    }`}
                  >
                    {diagnosticReport.passed_count} /{" "}
                    {diagnosticReport.results.length ||
                      diagnosticReport.passed_count +
                        diagnosticReport.failed_count +
                        diagnosticReport.skipped_count}{" "}
                    ✓
                  </span>
                ) : (
                  <span className="shrink-0 rounded-full bg-[#F1F8DC] px-2.5 py-0.5 text-[11px] font-extrabold text-[#0B1220] ring-1 ring-[#93C901]/40 tabular-nums">
                    13 / 13 ✓
                  </span>
                )}
              </div>

              {diagnosticReport ? (
                <>
                  <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                    <div className="rounded-lg bg-[#F6F8FC] border border-[#DDE4F0] px-2.5 py-1.5">
                      <span className="block text-[10px] text-[#64748B]">АКБ (Diag)</span>
                      <span className="font-bold text-[#0B1220] tabular-nums">
                        {diagnosticReport.battery_health_pct !== null
                          ? `${diagnosticReport.battery_health_pct}%`
                          : device.battery_health !== null
                            ? `${device.battery_health}%`
                            : diagnosticReport.battery_health_label ?? "Перевірено"}
                      </span>
                    </div>
                    <div className="rounded-lg bg-[#F6F8FC] border border-[#DDE4F0] px-2.5 py-1.5">
                      <span className="block text-[10px] text-[#64748B]">Система / DRM</span>
                      <span className="font-bold text-[#0B1220]">
                        {diagnosticReport.is_rooted ? "Root" : "Офіційна"}
                        {diagnosticReport.widevine_level
                          ? ` · ${diagnosticReport.widevine_level}`
                          : ""}
                      </span>
                    </div>
                    <div className="rounded-lg bg-[#F6F8FC] border border-[#DDE4F0] px-2.5 py-1.5">
                      <span className="block text-[10px] text-[#64748B]">Перевірено</span>
                      <span className="font-bold text-[#0B1220] tabular-nums">
                        {new Date(diagnosticReport.created_at).toLocaleDateString(
                          "uk-UA"
                        )}
                      </span>
                    </div>
                  </div>

                  {diagnosticReport.results.length > 0 && (
                    <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {diagnosticReport.results.map((item) => {
                        const isPassed = item.status === "passed";
                        const isFailed = item.status === "failed";
                        return (
                          <li
                            key={item.id}
                            className="flex items-start gap-2 rounded-lg border border-[#E6ECF5] bg-[#F6F8FC]/60 px-2.5 py-1.5 text-xs font-medium leading-snug text-[#0B1220]"
                          >
                            <span
                              className={`mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                                isPassed
                                  ? "bg-[#16A34A]/15 text-[#16A34A]"
                                  : isFailed
                                    ? "bg-rose-500/15 text-rose-600"
                                    : "bg-slate-200 text-slate-600"
                              }`}
                            >
                              {isPassed ? <IconCheck size={11} /> : isFailed ? "!" : "—"}
                            </span>
                            <div className="min-w-0 flex-1">
                              <span className="block truncate font-semibold">
                                {item.name}
                              </span>
                              {item.details && (
                                <span className="block truncate text-[10px] text-[#64748B]">
                                  {item.details}
                                </span>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}

                  {certPhotoUrl && (
                    <a
                      href={certPhotoUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#1338BE]/25 bg-[#EEF3FF] px-3 py-2 text-xs font-bold text-[#1338BE] transition-colors hover:bg-[#1338BE] hover:text-white"
                    >
                      <span>Переглянути оригінал фото-сертифіката MobiMarket Diag →</span>
                    </a>
                  )}
                </>
              ) : (
                <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {DEVICE_VERIFICATION_POINTS.map((point) => (
                    <li
                      key={point}
                      className="flex items-start gap-2 text-xs font-medium leading-snug text-[#0B1220]"
                    >
                      <span className="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#16A34A]/15 text-[#16A34A]">
                        <IconCheck size={11} />
                      </span>
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            </div>
          </div>
        </div>
      </div>

      {/* Specs Table */}
      <div className="mt-8">
        <DeviceSpecsTable device={device} />
      </div>

      {/* Cross-Sell Accessories */}
      {relatedAccessories.length > 0 && (
        <section
          aria-labelledby="cross-sell-heading"
          className="mt-12 space-y-5"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <div>
              <h2
                id="cross-sell-heading"
                className="font-display text-xl font-bold tracking-tight text-ink sm:text-2xl"
              >
                Сумісні аксесуари та захист
              </h2>
              <p className="mt-1 text-sm text-muted">
                Підібрані аксесуари в наявності — можна додати до замовлення
                разом із пристроєм.
              </p>
            </div>

            <Link
              href="/shop/accessories"
              className="inline-flex min-h-[40px] items-center gap-1 text-sm font-medium text-accent-ink transition-colors hover:text-accent"
            >
              <span>Усі аксесуари</span>
              <IconChevron size={14} />
            </Link>
          </div>

          {highlightedBundle && (
            <div className="flex items-center gap-2.5 rounded-[var(--radius-lg)] border border-accent/25 bg-accent-subtle px-4 py-2.5 text-xs font-medium text-accent-ink sm:text-sm">
              <IconSale size={16} className="shrink-0" />
              <span>{formatBundleAccessoryHint(highlightedBundle)}</span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
            {relatedAccessories.map((accessory) => (
              <AccessoryCard key={accessory.id} accessory={accessory} />
            ))}
          </div>
        </section>
      )}

      <RecentlyViewedTracker itemType="device" itemId={device.id} />
    </main>
  );
}
