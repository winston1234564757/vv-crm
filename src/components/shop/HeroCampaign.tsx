"use client";

import Link from "next/link";
import { ArrowRight, ArrowUpRight, Check } from "lucide-react";
import { ShopImage } from "@/components/shop/ShopImage";
import {
  BannerPromoButton,
  sanitizeBannerHref,
  sanitizeBannerImageUrl,
  shouldBypassImageOptimization,
} from "@/components/shop/PromoBannerCard";
import type { PublicShopBanner } from "@/types/shop";
import home from "./StorefrontHome.module.css";
import styles from "./HeroCampaign.module.css";

export type CampaignContent = Pick<
  PublicShopBanner,
  | "title"
  | "subtitle"
  | "badge_text"
  | "theme"
  | "image_url"
  | "mobile_image_url"
  | "cta_label"
  | "cta_href"
  | "secondary_cta_label"
  | "secondary_cta_href"
  | "promo_code"
>;

interface HeroCampaignProps {
  banner: CampaignContent;
  priority?: boolean;
  preview?: "desktop" | "mobile";
  heading?: "h1" | "h2" | "h3";
}

export function HeroCampaign({
  banner,
  priority = false,
  preview,
  heading = "h1",
}: HeroCampaignProps) {
  const Heading = heading;
  const desktopImage = sanitizeBannerImageUrl(banner.image_url);
  const mobileImage =
    sanitizeBannerImageUrl(banner.mobile_image_url) || desktopImage;
  const image =
    preview === "mobile" ? mobileImage : desktopImage || mobileImage;
  const imageSource = image || "/images/shop/bento-devices.jpg";

  // Only use full-bleed art when the campaign fits the photo's text-safe area.
  // CRM uploads, longer copy and promo codes retain the flexible campaign layout.
  const lime = image === "/images/shop/redmi.webp";
  const href = sanitizeBannerHref(banner.cta_href);
  if (
    (lime || image === "/images/shop/galaxy.webp") &&
    (!mobileImage || mobileImage === image) &&
    !banner.promo_code && !banner.secondary_cta_label && !banner.badge_text &&
    banner.title.length <= 21 && (banner.subtitle?.length ?? 0) <= 40 &&
    href && banner.cta_label && banner.cta_label.length <= 13
  ) {
    const content = (
      <>
        <ShopImage src={image} alt="" fill unoptimized fetchPriority={priority ? "high" : "auto"} loading={priority ? "eager" : "lazy"} />
        <Heading>{banner.title === "Обери свій Android" ? <>Обери свій<br /><em>Android</em></> : banner.title}</Heading>
        {banner.subtitle && <p>{banner.subtitle}</p>}
        <span>{banner.cta_label}<ArrowRight size={17} aria-hidden="true" /></span>
      </>
    );
    return (
      <div className={home.photoCampaign} data-lime={lime}>
        {preview ? <div>{content}</div> : <Link href={href}>{content}</Link>}
      </div>
    );
  }

  const action = (
    label: string | null,
    href: string | null,
    secondary = false,
  ) => {
    const safeHref = sanitizeBannerHref(href);
    if (!label || !safeHref) return null;
    const className = secondary ? styles.secondaryAction : styles.primaryAction;
    const content = (
      <>
        {label}
        <ArrowUpRight size={17} aria-hidden="true" />
      </>
    );
    return preview ? (
      <span className={className}>{content}</span>
    ) : (
      <Link href={safeHref} className={className}>
        {content}
      </Link>
    );
  };

  return (
    <div
      className={`${styles.campaign} mm-storefront`}
      data-theme={banner.theme}
      data-preview={preview}
    >
      <div className={styles.layout}>
        <div className={styles.content}>
          <Heading className={styles.title}>
            {banner.title || "Заголовок вашого банера"}
          </Heading>
          {banner.subtitle ? (
            <p className={styles.description}>{banner.subtitle}</p>
          ) : null}
          {banner.badge_text ? (
            <p className={styles.proof}>
              <Check size={16} aria-hidden="true" />
              {banner.badge_text}
            </p>
          ) : null}
          <div className={styles.actions}>
            {action(banner.cta_label, banner.cta_href)}
            {action(
              banner.secondary_cta_label,
              banner.secondary_cta_href,
              true,
            )}
            {banner.promo_code && !preview ? (
              <BannerPromoButton
                promoCode={banner.promo_code}
                defaultClassName={styles.secondaryAction}
                activeClassName={styles.secondaryAction}
                errorClassName="text-danger"
              />
            ) : null}
          </div>
        </div>
        <div className={styles.art}>
          <picture>
            {!preview && mobileImage && mobileImage !== desktopImage ? (
              <source media="(max-width: 639px)" srcSet={mobileImage} />
            ) : null}
            <ShopImage
              src={imageSource}
              alt={banner.title}
              fill
              loading={priority ? "eager" : "lazy"}
              fetchPriority={priority ? "high" : "auto"}
              unoptimized={shouldBypassImageOptimization(imageSource)}
              sizes="(max-width: 639px) calc(100vw - 32px), (max-width: 1279px) 48vw, 620px"
              className={styles.photo}
            />
          </picture>
        </div>
      </div>
    </div>
  );
}
