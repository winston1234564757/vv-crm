import { recommendationLabel } from "@/lib/shop-cross-sell";
import { formatCapacity } from "@/lib/shop-filters";
import { Care365Prices } from "@/components/shop/Care365Prices";
export const dynamic = "force-dynamic";

import { cache } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MarketIcon, deviceSymbol } from "@/components/shop/MarketIcon";
import { DiagnosticReport } from "@/components/shop/DiagnosticReport";
import { IconChevron } from "@/components/icons";
import { AccessoryCard } from "@/components/shop/AccessoryCard";
import { DeviceBuyActions } from "@/components/shop/DeviceBuyActions";
import { DeviceFindings } from "@/components/shop/DeviceFindings";
import { DeviceCard } from "@/components/shop/DeviceCard";
import { DeviceGallery } from "@/components/shop/DeviceGallery";
import { DeviceSpecsTable } from "@/components/shop/DeviceSpecsTable";
import { RecentlyViewedTracker } from "@/components/shop/RecentlyViewedTracker";
import { ProductTools } from "@/components/shop/ProductTools";
import { ProductSummary } from "@/components/shop/ProductSummary";
import styles from "@/components/shop/Product.module.css";
import {
  getPublicShopCatalog,
  getPublicShopBundles,
  getPublicShopContacts,
  getPublicShopDeviceById,
  getPublicShopDeviceDiagnostic,
  getRelatedAccessories,
} from "@/lib/data-shop";
import { shopConditionLabel } from "@/lib/shop-condition-label";
import { deviceType, labelOf } from "@/lib/domain-labels";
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
  const storage = formatCapacity(device.storage);
  return storage ? `${baseTitle} ${storage}` : baseTitle;
}


function formatBundleAccessoryHint(rule: PublicShopBundleRule): string {
  if (rule.discount_type === "percent") {
    return `У комплекті з пристроєм −${rule.discount_value}% на аксесуар`;
  }
  return `У комплекті з пристроєм −${uah(rule.discount_value)} на аксесуар`;
}

function buildDeviceDescription(device: PublicShopDevice): string {
  if (device.status === "sold") return "Цей пристрій продано. Перегляньте інші моделі в каталозі МобіМаркет.";
  const parts: string[] = [`Ціна: ${uah(device.price)}.`];

  if (device.condition_grade) {
    parts.push(
      `Стан: ${shopConditionLabel(device.condition_grade)}.`,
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
  const priceLabel = device.status === "sold" ? "Продано" : uah(device.price);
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

  const available = device.status === "in_stock";
  const [relatedAccessories, contacts, activeBundles, diagnosticReport] =
    await Promise.all([
      available ? getRelatedAccessories(device, 4) : [],
      getPublicShopContacts(),
      getPublicShopBundles(),
      available ? getPublicShopDeviceDiagnostic(device.id) : null,
    ]);

  const alternatives = available ? [] : (await getPublicShopCatalog()).devices
    .filter(item => item.id !== id && item.type === device.type && item.status === "in_stock")
    .sort((a, b) => Number(b.brand === device.brand) - Number(a.brand === device.brand) ||
      Math.abs(a.price - device.price) - Math.abs(b.price - device.price))
    .slice(0, 4);
  const galleryPhotos = device.photo_urls;
  const title = getDeviceTitle(device);
  const fullTitle = getDeviceFullTitle(device);
  const typeLabel = labelOf(deviceType, device.type).label;
  const condition = shopConditionLabel(device.condition_grade);
  const variants = [
    formatCapacity(device.storage).replace(/^(\d+)$/, "$1 ГБ"),
    device.ram && formatCapacity(device.ram).replace(/^(\d+)$/, "$1 ГБ") + " RAM",
    device.color,
  ].filter(Boolean).join(" · ");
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
      availability: available ? "https://schema.org/InStock" : "https://schema.org/SoldOut",
      itemCondition: "https://schema.org/UsedCondition",
      seller: {
        "@type": "Organization",
        name: contacts.shop_name,
      },
    },
  };

  return (
    <main className={styles.product}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />

      <ProductTools available={available} item={{
        id, kind: "device", title: fullTitle, price: device.price, href: `/shop/device/${id}`,
        photoUrl: galleryPhotos[0] ?? null, subtitle: typeLabel,
      }} />
      <div className={styles.layout}>
        {available ? <DeviceGallery photoUrls={galleryPhotos} title={fullTitle} fallbackLabel={typeLabel}
          symbol={deviceSymbol(device.type)} /> : (
          <div className="flex min-h-40 flex-col items-center justify-center gap-3 rounded-2xl bg-[#eef3ff] p-6 text-center text-[#1338BE] lg:min-h-80">
            <MarketIcon name={deviceSymbol(device.type)} size={54} /><strong>Цей пристрій уже продано</strong>
          </div>
        )}
        <div className={styles.summary}>
          <div className={styles.meta}><span>{typeLabel} · Вживаний</span>
            <strong data-stock={available}>{available ? "В наявності" : "Продано"}</strong>
          </div>
          <h1>{title}</h1>
          {variants && <p className={styles.variants}>{variants}</p>}
          <div className={styles.facts}>
            {available && condition && <span><MarketIcon name={deviceSymbol(device.type)} size={18} />{condition}</span>}
            {available && device.battery_health !== null && <span data-worn={device.battery_health < 80}>
              <MarketIcon name="battery" size={19} />АКБ {device.battery_health}%
            </span>}
            {diagnosticReport && <a href="#diagnostics"><MarketIcon name="diag" size={19} />Звіт Diag ↓</a>}
          </div>
          {available && (device.findings?.length || device.condition_description?.trim()) ? (
            <a className={styles.contact} href="#condition"><MarketIcon name="report" size={18} />Що варто знати про стан ↓</a>
          ) : null}
          <ProductSummary price={device.price} oldPrice={hasDiscount ? device.old_price : null}
            discount={discountPercent} promo={promoBadge} warranty={device.warranty_months}
            requestPhoto={!galleryPhotos.length} phone={contacts.phone} available={available} alternative="/shop/catalog">
            {available && <DeviceBuyActions device={device} related={relatedAccessories} />}
          </ProductSummary>
          {available && <Care365Prices id={device.id} />}
          {available && device.trade_in_enabled && (
            <Link className={styles.contact} href={"/shop/trade-in/evaluate?device=" + device.id}>
              <MarketIcon name="trade" size={18} />Обміняти свій пристрій на цей →
            </Link>
          )}
          {!!device.description?.trim() && <p className={styles.notes}>{device.description.trim()}</p>}
        </div>
      </div>

      <DeviceFindings device={device} />
      {alternatives.length > 0 && <section className="mt-8">
        <h2 className="mb-4 font-display text-xl font-bold">Схожі пристрої в наявності</h2>
        <div className="grid gap-4 md:grid-cols-2">{alternatives.map(item => <DeviceCard key={item.id} device={item} expanded />)}</div>
      </section>}
      {available && <DiagnosticReport report={diagnosticReport} />}

      {/* Specs Table */}
      {available && <div className="mt-8">
        <DeviceSpecsTable device={device} hasReport={Boolean(diagnosticReport)} />
      </div>}

      {/* Cross-Sell Accessories */}
      {relatedAccessories.length > 0 && (
        <section
          aria-labelledby="cross-sell-heading"
          className="mt-10 space-y-4 rounded-3xl bg-[#edf2ff] p-3 sm:p-6"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <div>
              <h2
                id="cross-sell-heading"
                className="font-display text-xl font-bold tracking-tight text-ink sm:text-2xl"
              >
                До покупки {title}
              </h2>
              <p className="mt-1 text-sm text-muted">
                {relatedAccessories.some(a => ["cable", "charger", "powerbank"].includes(a.type))
                  ? "Підбір за роз’ємом. Швидкість заряджання залежить від пристрою, кабелю та протоколу блока."
                  : "Додайте в кошик, щоб оформити разом."}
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
              <MarketIcon name="offer" size={16} className="shrink-0" />
              <span>{formatBundleAccessoryHint(highlightedBundle)}</span>
            </div>
          )}

          <div className={relatedAccessories.length === 1 ? "grid max-w-md grid-cols-1" : "grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3"}>
            {relatedAccessories.map((accessory) => (
              <AccessoryCard key={accessory.id} accessory={accessory}
                recommendation={recommendationLabel(accessory)} />
            ))}
          </div>
        </section>
      )}

      <RecentlyViewedTracker itemType="device" itemId={device.id} />
    </main>
  );
}
