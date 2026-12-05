export const dynamic = "force-dynamic";

import { cache } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { IconChevron, IconSale } from "@/components/icons";
import { AccessoryBuyActions } from "@/components/shop/AccessoryBuyActions";
import { AccessoryCard } from "@/components/shop/AccessoryCard";
import { AccessorySpecsTable } from "@/components/shop/AccessorySpecsTable";
import { DeviceCard } from "@/components/shop/DeviceCard";
import { DeviceGallery } from "@/components/shop/DeviceGallery";
import { RecentlyViewedTracker } from "@/components/shop/RecentlyViewedTracker";
import { Badge } from "@/components/ui/Badge";
import {
  getAccessoryDetailCrossSells,
  getPublicShopAccessoryById,
  getPublicShopBundles,
  getPublicShopContacts,
} from "@/lib/data-shop";
import {
  extractFullAccessorySpecs,
  formatMarketingAccessoryName,
} from "@/lib/accessories-specs";
import { accessoryType, deviceType, labelOf } from "@/lib/domain-labels";
import { computeDiscountPercent, pickBestBundleRule } from "@/lib/shop-pricing";
import { uah } from "@/lib/utils/money";
import { pluralUk } from "@/lib/utils/plural";
import type { PublicShopAccessory, PublicShopBundleRule } from "@/types/shop";

interface AccessoryPageProps {
  params: Promise<{ id: string }>;
}

const getCachedAccessory = cache((id: string) => getPublicShopAccessoryById(id));

function buildAccessoryBundleCallout(rule: PublicShopBundleRule): {
  text: string;
  href: string;
} {
  const discountLabel =
    rule.discount_type === "percent"
      ? `−${rule.discount_value}%`
      : `−${uah(rule.discount_value)}`;

  if (rule.trigger_device_type) {
    const targetLabel = labelOf(
      deviceType,
      rule.trigger_device_type,
    ).label.toLowerCase();
    return {
      text: `У комплекті з пристроєм (${targetLabel}) дешевше на ${discountLabel}`,
      href: `/shop/catalog?deviceType=${encodeURIComponent(rule.trigger_device_type)}`,
    };
  }

  return {
    text: `У комплекті з будь-яким пристроєм дешевше на ${discountLabel}`,
    href: "/shop/catalog",
  };
}

function buildAccessorySeoDescription(accessory: PublicShopAccessory): string {
  const parts: string[] = [`Ціна: ${uah(accessory.price)}.`];
  const typeLabel = labelOf(accessoryType, accessory.type).label;
  parts.push(`Категорія: ${typeLabel}.`);

  if (accessory.compatible_model?.trim()) {
    parts.push(`Сумісність: ${accessory.compatible_model.trim()}.`);
  }
  if (accessory.power_watts !== null && accessory.power_watts > 0) {
    parts.push(`Потужність: ${accessory.power_watts} Вт.`);
  }
  if (accessory.warranty_months > 0) {
    parts.push(
      `Гарантія ${accessory.warranty_months} ${pluralUk(
        accessory.warranty_months,
        "місяць",
        "місяці",
        "місяців",
      )}.`,
    );
  }
  const extra = accessory.description?.trim();
  if (extra) {
    parts.push(extra);
  } else {
    parts.push("Відправка Новою Поштою або самовивіз без передоплати.");
  }

  return parts.join(" ");
}

export async function generateMetadata({
  params,
}: AccessoryPageProps): Promise<Metadata> {
  const { id } = await params;
  const accessory = await getCachedAccessory(id);

  if (!accessory) {
    return {
      title: "Аксесуар не знайдено",
      description: "Запитаний аксесуар недоступний або знятий з продажу.",
    };
  }

  const marketingName = formatMarketingAccessoryName(accessory);
  const priceLabel = uah(accessory.price);
  const description = buildAccessorySeoDescription(accessory);
  const primaryPhoto = accessory.photo_urls[0];

  const ogImages = primaryPhoto
    ? [{ url: primaryPhoto, alt: marketingName }]
    : [{ url: "/shop/accessories/opengraph-image", width: 1200, height: 630, alt: marketingName }];

  return {
    title: `${marketingName} — ${priceLabel}`,
    description,
    alternates: { canonical: `/shop/accessory/${id}` },
    openGraph: {
      title: `${marketingName} — ${priceLabel}`,
      description,
      url: `/shop/accessory/${id}`,
      siteName: "МобіМаркет",
      type: "website",
      locale: "uk_UA",
      images: ogImages,
    },
    twitter: {
      card: "summary_large_image",
      title: `${marketingName} — ${priceLabel}`,
      description,
      images: [primaryPhoto || "/shop/accessories/opengraph-image"],
    },
  };
}

export default async function AccessoryDetailPage({
  params,
}: AccessoryPageProps) {
  const { id } = await params;
  const accessory = await getCachedAccessory(id);

  if (!accessory) {
    notFound();
  }

  const [{ complementaryAccessories, compatibleDevices }, contacts, activeBundles] =
    await Promise.all([
      getAccessoryDetailCrossSells(accessory),
      getPublicShopContacts(),
      getPublicShopBundles(),
    ]);

  const typeSpec = labelOf(accessoryType, accessory.type);
  const isInStock = accessory.stock > 0;
  const discountPercent = computeDiscountPercent(
    accessory.price,
    accessory.old_price,
  );
  const hasDiscount =
    accessory.old_price !== null && accessory.old_price > accessory.price;
  const promoBadge = accessory.promo_badge?.trim() || null;
  const matchingBundle = pickBestBundleRule(
    activeBundles.filter((rule) => rule.target_accessory_type === accessory.type),
  );
  const bundleCallout = matchingBundle
    ? buildAccessoryBundleCallout(matchingBundle)
    : null;
  const marketingName = formatMarketingAccessoryName(accessory);
  const fullSpecs = extractFullAccessorySpecs(accessory);
  const seoDescription = buildAccessorySeoDescription(accessory);
  const connectorLabel =
    fullSpecs.connector_in && fullSpecs.connector_out
      ? `${fullSpecs.connector_in} → ${fullSpecs.connector_out}`
      : fullSpecs.connector_out ?? fullSpecs.connector_in;

  const jsonLd: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: marketingName,
    description: seoDescription,
    sku: accessory.id,
    category: typeSpec.label,
    ...(accessory.photo_urls.length > 0 ? { image: accessory.photo_urls } : {}),
    offers: {
      "@type": "Offer",
      price: Math.round(accessory.price),
      priceCurrency: "UAH",
      availability: isInStock
        ? "https://schema.org/InStock"
        : "https://schema.org/OutOfStock",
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
              href="/shop/accessories"
              className="inline-flex items-center rounded-lg px-2 py-1 font-medium text-[#475569] transition-colors hover:bg-[#EEF3FF] hover:text-[#1338BE] hover:underline focus-visible:outline-2 focus-visible:outline-[#1338BE] focus-visible:outline-offset-2"
            >
              Аксесуари
            </Link>
          </li>
          <li aria-hidden="true" className="text-faint">
            <IconChevron size={13} />
          </li>
          <li>
            <Link
              href={`/shop/accessories?accType=${encodeURIComponent(accessory.type)}`}
              className="inline-flex items-center rounded-lg px-2 py-1 font-medium text-[#475569] transition-colors hover:bg-[#EEF3FF] hover:text-[#1338BE] hover:underline focus-visible:outline-2 focus-visible:outline-[#1338BE] focus-visible:outline-offset-2"
            >
              {typeSpec.label}
            </Link>
          </li>
          {fullSpecs.brand ? (
            <>
              <li aria-hidden="true" className="text-faint">
                <IconChevron size={13} />
              </li>
              <li>
                <Link
                  href={`/shop/accessories?accType=${encodeURIComponent(accessory.type)}&accBrand=${encodeURIComponent(fullSpecs.brand)}`}
                  className="inline-flex items-center rounded-lg px-2 py-1 font-medium text-[#475569] transition-colors hover:bg-[#EEF3FF] hover:text-[#1338BE] hover:underline focus-visible:outline-2 focus-visible:outline-[#1338BE] focus-visible:outline-offset-2"
                >
                  {fullSpecs.brand}
                </Link>
              </li>
            </>
          ) : null}
          <li aria-hidden="true" className="text-faint">
            <IconChevron size={13} />
          </li>
          <li
            aria-current="page"
            className="max-w-[240px] truncate px-1.5 py-1 font-semibold text-ink sm:max-w-md"
          >
            {marketingName}
          </li>
        </ol>
      </nav>

      {/* Main Product Section */}
      <div className="grid grid-cols-1 gap-6 sm:gap-8 lg:grid-cols-12 lg:items-start">
        <div className="lg:col-span-6">
          <DeviceGallery
            photoUrls={accessory.photo_urls}
            title={marketingName}
            fallbackLabel={typeSpec.label}
            fallbackKind="accessory"
            aspect="square"
          />
        </div>

        <div className="lg:col-span-6">
          <div className="card space-y-5 p-5 sm:p-6">
            {/* Badges */}
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={`/shop/accessories?accType=${encodeURIComponent(accessory.type)}`}
                className="transition-opacity hover:opacity-80"
              >
                <Badge tone={typeSpec.tone}>{typeSpec.label}</Badge>
              </Link>
              {accessory.warranty_months > 0 && (
                <Badge tone="info" className="tabular-nums">
                  Гарантія {accessory.warranty_months}{" "}
                  {pluralUk(
                    accessory.warranty_months,
                    "місяць",
                    "місяці",
                    "місяців",
                  )}
                </Badge>
              )}
              {isInStock ? (
                <Badge tone="success" dot className="tabular-nums">
                  У наявності ({accessory.stock} шт)
                </Badge>
              ) : (
                <Badge tone="danger" dot>
                  Немає в наявності
                </Badge>
              )}
            </div>

            {/* Title & spec chips */}
            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
                {marketingName}
              </h1>

              {(fullSpecs.brand ||
                fullSpecs.compat_model ||
                connectorLabel ||
                (fullSpecs.power_watts !== null && fullSpecs.power_watts > 0) ||
                (fullSpecs.capacity_mah !== null && fullSpecs.capacity_mah > 0) ||
                fullSpecs.cable_length ||
                (fullSpecs.ports_count !== null && fullSpecs.ports_count > 0)) && (
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                  {fullSpecs.brand && (
                    <Link
                      href={`/shop/accessories?accType=${encodeURIComponent(accessory.type)}&accBrand=${encodeURIComponent(fullSpecs.brand)}`}
                      className="rounded-[var(--radius-xs)] border border-[#1338BE]/20 bg-[#EEF3FF] px-2.5 py-0.5 text-xs font-semibold text-[#1338BE] transition-colors hover:bg-[#1338BE] hover:text-white"
                    >
                      {fullSpecs.brand}
                    </Link>
                  )}
                  {fullSpecs.compat_model && (
                    <Link
                      href={`/shop/accessories?compat=${encodeURIComponent(fullSpecs.compat_model)}`}
                      className="rounded-[var(--radius-xs)] border border-border-subtle bg-bg px-2.5 py-0.5 text-xs font-medium text-ink transition-colors hover:border-[#1338BE]/40 hover:bg-[#EEF3FF] hover:text-[#1338BE]"
                    >
                      {fullSpecs.compat_model}
                    </Link>
                  )}
                  {fullSpecs.power_watts !== null && fullSpecs.power_watts > 0 && (
                    <Link
                      href={`/shop/accessories?accType=${encodeURIComponent(accessory.type)}&powerTier=${encodeURIComponent(String(fullSpecs.power_watts))}`}
                      className="rounded-[var(--radius-xs)] border border-border-subtle bg-bg px-2.5 py-0.5 text-xs font-semibold text-ink tabular-nums transition-colors hover:border-[#1338BE]/40 hover:bg-[#EEF3FF] hover:text-[#1338BE]"
                    >
                      {fullSpecs.power_watts} Вт
                    </Link>
                  )}
                  {fullSpecs.capacity_mah !== null && fullSpecs.capacity_mah > 0 && (
                    <Link
                      href={`/shop/accessories?accType=${encodeURIComponent(accessory.type)}&capacityMah=${encodeURIComponent(String(fullSpecs.capacity_mah))}`}
                      className="rounded-[var(--radius-xs)] border border-border-subtle bg-bg px-2.5 py-0.5 text-xs font-semibold text-ink tabular-nums transition-colors hover:border-[#1338BE]/40 hover:bg-[#EEF3FF] hover:text-[#1338BE]"
                    >
                      {fullSpecs.capacity_mah.toLocaleString("uk-UA")} mAh
                    </Link>
                  )}
                  {connectorLabel && (
                    <Link
                      href={`/shop/accessories?accType=${encodeURIComponent(accessory.type)}${
                        fullSpecs.connector_out
                          ? `&connectorOut=${encodeURIComponent(fullSpecs.connector_out)}`
                          : fullSpecs.connector_in
                            ? `&connectorIn=${encodeURIComponent(fullSpecs.connector_in)}`
                            : ""
                      }`}
                      className="rounded-[var(--radius-xs)] border border-border-subtle bg-bg px-2.5 py-0.5 text-xs text-muted transition-colors hover:border-[#1338BE]/40 hover:bg-[#EEF3FF] hover:text-[#1338BE]"
                    >
                      {connectorLabel}
                    </Link>
                  )}
                  {fullSpecs.ports_count !== null && fullSpecs.ports_count > 0 && (
                    <Link
                      href={`/shop/accessories?accType=${encodeURIComponent(accessory.type)}&portsCount=${encodeURIComponent(String(fullSpecs.ports_count))}`}
                      className="rounded-[var(--radius-xs)] border border-border-subtle bg-bg px-2.5 py-0.5 text-xs text-muted tabular-nums transition-colors hover:border-[#1338BE]/40 hover:bg-[#EEF3FF] hover:text-[#1338BE]"
                    >
                      {fullSpecs.ports_count}{" "}
                      {pluralUk(
                        fullSpecs.ports_count,
                        "порт",
                        "порти",
                        "портів",
                      )}
                    </Link>
                  )}
                  {fullSpecs.cable_length && (
                    <Link
                      href={`/shop/accessories?accType=${encodeURIComponent(accessory.type)}&cableLength=${encodeURIComponent(fullSpecs.cable_length)}`}
                      className="rounded-[var(--radius-xs)] border border-border-subtle bg-bg px-2.5 py-0.5 text-xs text-muted transition-colors hover:border-[#1338BE]/40 hover:bg-[#EEF3FF] hover:text-[#1338BE]"
                    >
                      Довжина {fullSpecs.cable_length}
                    </Link>
                  )}
                </div>
              )}
            </div>

            {/* Price */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-y border-border-subtle py-4">
              <div className="space-y-1">
                {(hasDiscount || promoBadge) && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {hasDiscount && accessory.old_price !== null && (
                      <span className="text-sm text-faint line-through tabular-nums">
                        {uah(accessory.old_price)}
                      </span>
                    )}
                    {discountPercent > 0 && (
                      <Badge tone="accent" className="font-semibold tabular-nums">
                        −{discountPercent}%
                      </Badge>
                    )}
                    {promoBadge && (
                      <Badge tone="warning" className="font-semibold">
                        {promoBadge}
                      </Badge>
                    )}
                  </div>
                )}
                <span className="block font-display text-3xl font-bold tracking-tight text-ink tabular-nums">
                  {uah(accessory.price)}
                </span>
              </div>
              <span className="text-xs text-muted">
                Оплата при отриманні або бронь у магазині
              </span>
            </div>

            {bundleCallout && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-lg)] border border-accent/25 bg-accent-subtle px-3.5 py-2.5 text-xs text-accent-ink">
                <span className="flex items-center gap-2 font-medium">
                  <IconSale size={15} className="shrink-0" />
                  <span>{bundleCallout.text}</span>
                </span>
                <Link
                  href={bundleCallout.href}
                  className="inline-flex items-center gap-1 font-semibold underline-offset-2 hover:underline"
                >
                  <span>Обрати пристрій</span>
                  <IconChevron size={12} />
                </Link>
              </div>
            )}

            {accessory.description?.trim() && (
              <p className="whitespace-pre-line text-sm leading-relaxed text-muted">
                {accessory.description.trim()}
              </p>
            )}

            <AccessoryBuyActions accessory={accessory} />
          </div>
        </div>
      </div>

      {/* Specs Table */}
      <div className="mt-8">
        <AccessorySpecsTable accessory={accessory} />
      </div>

      {/* Cross-sell: Complementary accessories */}
      {complementaryAccessories.length > 0 && (
        <section
          aria-labelledby="acc-cross-sell-heading"
          className="mt-10 space-y-4 sm:mt-12 sm:space-y-5"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <div>
              <h2
                id="acc-cross-sell-heading"
                className="font-display text-xl font-bold tracking-tight text-ink sm:text-2xl"
              >
                Доповніть замовлення
              </h2>
              <p className="mt-1 text-sm text-muted">
                Аксесуари, які найчастіше купують разом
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

          <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
            {complementaryAccessories.map((item) => (
              <AccessoryCard key={item.id} accessory={item} />
            ))}
          </div>
        </section>
      )}

      {/* Cross-sell: Compatible in-stock devices */}
      {compatibleDevices.length > 0 && (
        <section
          aria-labelledby="acc-devices-heading"
          className="mt-10 space-y-4 sm:mt-12 sm:space-y-5"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <div>
              <h2
                id="acc-devices-heading"
                className="font-display text-xl font-bold tracking-tight text-ink sm:text-2xl"
              >
                Підійде до техніки в наявності
              </h2>
              <p className="mt-1 text-sm text-muted">
                Перевірені пристрої, сумісні з цим аксесуаром
              </p>
            </div>

            <Link
              href="/shop/catalog"
              className="inline-flex min-h-[40px] items-center gap-1 text-sm font-medium text-accent-ink transition-colors hover:text-accent"
            >
              <span>Уся техніка</span>
              <IconChevron size={14} />
            </Link>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
            {compatibleDevices.map((device) => (
              <DeviceCard key={device.id} device={device} />
            ))}
          </div>
        </section>
      )}

      <RecentlyViewedTracker itemType="accessory" itemId={accessory.id} />
    </main>
  );
}
