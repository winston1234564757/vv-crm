"use client";

import { useMemo, useRef, useState } from "react";
import Image from "next/image";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import Drawer from "@/components/ui/Drawer";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/Input";
import Modal from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import {
  IconCheck,
  IconChevron,
  IconDelete,
  IconEdit,
  IconEye,
  IconEyeOff,
  IconPlus,
  IconSale,
  IconSpinner,
  IconWarning,
} from "@/components/icons";
import {
  BANNER_THEME_STYLES,
  sanitizeBannerImageUrl,
} from "@/components/shop/PromoBannerCard";
import {
  deleteShopBannerAction,
  toggleShopBannerActiveAction,
  upsertShopBannerAction,
} from "@/lib/actions/storefront";
import type { ShopBannerRow } from "@/lib/data-storefront-admin";
import { HeroCampaign } from "@/components/shop/HeroCampaign";
import { SHOP_HERO_PRESETS } from "@/lib/shop-hero-presets";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils/cn";
import {
  BANNER_SLOTS,
  BANNER_TARGET_CATEGORIES,
  BANNER_THEMES,
  type ShopBannerUpsertInput,
} from "@/lib/validation/storefront-promo";
import type {
  BannerSlot,
  BannerTargetCategory,
  BannerTheme,
} from "@/types/shop";
import {
  BANNER_CATEGORY_LABELS,
  BANNER_SLOT_LABELS,
  BANNER_SLOT_ORDER,
  BANNER_THEME_LABELS,
  formatUkDateTime,
  fromDateTimeLocalInput,
  toDateTimeLocalInput,
} from "./storefront-helpers";

const MAX_BANNER_IMAGE_BYTES = 5 * 1024 * 1024;

interface BannerFormState {
  id?: string;
  slot: BannerSlot;
  title: string;
  subtitle: string;
  badge_text: string;
  cta_label: string;
  cta_href: string;
  secondary_cta_label: string;
  secondary_cta_href: string;
  promo_code: string;
  theme: BannerTheme;
  target_category: BannerTargetCategory;
  priority: string;
  is_active: boolean;
  starts_at: string;
  ends_at: string;
  image_url: string;
  mobile_image_url: string;
}

function createEmptyBannerForm(): BannerFormState {
  return {
    slot: "hero",
    title: "",
    subtitle: "",
    badge_text: "",
    cta_label: "",
    cta_href: "",
    secondary_cta_label: "",
    secondary_cta_href: "",
    promo_code: "",
    theme: "inverse",
    target_category: "all",
    priority: "100",
    is_active: true,
    starts_at: "",
    ends_at: "",
    image_url: "",
    mobile_image_url: "",
  };
}

function bannerToFormState(banner: ShopBannerRow): BannerFormState {
  return {
    id: banner.id,
    slot: (BANNER_SLOTS.includes(banner.slot as BannerSlot)
      ? banner.slot
      : "hero") as BannerSlot,
    title: banner.title,
    subtitle: banner.subtitle ?? "",
    badge_text: banner.badge_text ?? "",
    cta_label: banner.cta_label ?? "",
    cta_href: banner.cta_href ?? "",
    secondary_cta_label: banner.secondary_cta_label ?? "",
    secondary_cta_href: banner.secondary_cta_href ?? "",
    promo_code: banner.promo_code ?? "",
    theme: (BANNER_THEMES.includes(banner.theme as BannerTheme)
      ? banner.theme
      : "inverse") as BannerTheme,
    target_category: (BANNER_TARGET_CATEGORIES.includes(
      banner.target_category as BannerTargetCategory,
    )
      ? banner.target_category
      : "all") as BannerTargetCategory,
    priority: String(banner.priority),
    is_active: banner.is_active,
    starts_at: toDateTimeLocalInput(banner.starts_at),
    ends_at: toDateTimeLocalInput(banner.ends_at),
    image_url: banner.image_url ?? "",
    mobile_image_url: banner.mobile_image_url ?? "",
  };
}

export interface BannersTabProps {
  banners: ShopBannerRow[];
  onBannersChange: (next: ShopBannerRow[]) => void;
  onRefresh: () => void;
}

export function BannersTab({
  banners,
  onBannersChange,
  onRefresh,
}: BannersTabProps) {
  const [slotFilter, setSlotFilter] = useState<string>("all");
  const [editorOpen, setEditorOpen] = useState(false);
  const [form, setForm] = useState<BannerFormState>(createEmptyBannerForm);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [bannerToDelete, setBannerToDelete] = useState<ShopBannerRow | null>(
    null,
  );
  const [isDeleting, setIsDeleting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [previewMode, setPreviewMode] = useState<"desktop" | "mobile">(
    "desktop",
  );
  const [uploadingField, setUploadingField] = useState<
    "image_url" | "mobile_image_url" | null
  >(null);

  const [previewFailedUrl, setPreviewFailedUrl] = useState<string | null>(null);

  const desktopFileRef = useRef<HTMLInputElement>(null);
  const mobileFileRef = useRef<HTMLInputElement>(null);

  const sortedBanners = useMemo(() => {
    return banners
      .slice()
      .filter((b) => slotFilter === "all" || b.slot === slotFilter)
      .sort((a, b) => {
        const slotDiff =
          (BANNER_SLOT_ORDER[a.slot as BannerSlot] ?? 99) -
          (BANNER_SLOT_ORDER[b.slot as BannerSlot] ?? 99);
        if (slotDiff !== 0) return slotDiff;
        if (a.priority !== b.priority) return a.priority - b.priority;
        return b.created_at.localeCompare(a.created_at);
      });
  }, [banners, slotFilter]);

  const openCreate = () => {
    setForm(createEmptyBannerForm());
    setFormError(null);
    setPreviewMode("desktop");
    setEditorOpen(true);
  };

  const openEdit = (banner: ShopBannerRow) => {
    setForm(bannerToFormState(banner));
    setFormError(null);
    setPreviewMode("desktop");
    setEditorOpen(true);
  };

  const handleImageUpload = async (
    field: "image_url" | "mobile_image_url",
    file: File | undefined,
  ) => {
    if (!file) return;
    setFormError(null);

    if (!file.type.startsWith("image/")) {
      setFormError("Оберіть файл зображення (JPG, PNG, WebP, AVIF).");
      return;
    }

    if (file.size > MAX_BANNER_IMAGE_BYTES) {
      setFormError("Розмір зображення не повинен перевищувати 5 МБ.");
      return;
    }

    setUploadingField(field);
    try {
      const supabase = createClient();
      const rawExt = file.name.split(".").pop()?.toLowerCase() ?? "";
      const safeExt = /^[a-z0-9]{2,5}$/.test(rawExt) ? rawExt : "jpg";
      const filePath = `banners/${crypto.randomUUID()}.${safeExt}`;

      const { error: uploadError } = await supabase.storage
        .from("crm_media")
        .upload(filePath, file, {
          cacheControl: "3600",
          upsert: false,
        });

      if (uploadError) {
        throw new Error(`Помилка завантаження фото: ${uploadError.message}`);
      }

      const { data } = supabase.storage
        .from("crm_media")
        .getPublicUrl(filePath);
      if (!data?.publicUrl) {
        throw new Error("Не вдалося отримати публічне посилання на фото.");
      }

      setForm((prev) => ({ ...prev, [field]: data.publicUrl }));
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : "Не вдалося завантажити зображення.",
      );
    } finally {
      setUploadingField(null);
      if (field === "image_url" && desktopFileRef.current) {
        desktopFileRef.current.value = "";
      }
      if (field === "mobile_image_url" && mobileFileRef.current) {
        mobileFileRef.current.value = "";
      }
    }
  };

  const handleSave = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);
    setIsSaving(true);

    const payload: ShopBannerUpsertInput = {
      ...(form.id ? { id: form.id } : {}),
      slot: form.slot,
      title: form.title,
      subtitle: form.subtitle || null,
      badge_text: form.badge_text || null,
      cta_label: form.cta_label || null,
      cta_href: form.cta_href || null,
      secondary_cta_label: form.secondary_cta_label || null,
      secondary_cta_href: form.secondary_cta_href || null,
      promo_code: form.promo_code ? form.promo_code.trim().toUpperCase() : null,
      theme: form.theme,
      target_category: form.target_category,
      priority: Number(form.priority === "" ? 100 : form.priority),
      is_active: form.is_active,
      starts_at: fromDateTimeLocalInput(form.starts_at),
      ends_at: fromDateTimeLocalInput(form.ends_at),
      image_url: form.image_url || null,
      mobile_image_url: form.mobile_image_url || null,
    };

    const result = await upsertShopBannerAction(payload);
    setIsSaving(false);

    if (!result.success) {
      setFormError(result.error ?? "Не вдалося зберегти банер.");
      return;
    }

    if (result.data) {
      const saved = result.data;
      const exists = banners.some((b) => b.id === saved.id);
      onBannersChange(
        exists
          ? banners.map((b) => (b.id === saved.id ? saved : b))
          : [saved, ...banners],
      );
    }

    setEditorOpen(false);
    onRefresh();
  };

  const handleToggleActive = async (banner: ShopBannerRow) => {
    setActionError(null);
    setTogglingId(banner.id);
    const nextActive = !banner.is_active;
    const result = await toggleShopBannerActiveAction(banner.id, nextActive);
    setTogglingId(null);

    if (!result.success) {
      setActionError(result.error ?? "Не вдалося змінити статус банера.");
      return;
    }

    onBannersChange(
      banners.map((b) =>
        b.id === banner.id ? { ...b, is_active: nextActive } : b,
      ),
    );
    onRefresh();
  };

  const handleConfirmDelete = async () => {
    if (!bannerToDelete) return;
    setActionError(null);
    setIsDeleting(true);
    const result = await deleteShopBannerAction(bannerToDelete.id);
    setIsDeleting(false);

    if (!result.success) {
      setActionError(result.error ?? "Не вдалося видалити банер.");
      setBannerToDelete(null);
      return;
    }

    onBannersChange(banners.filter((b) => b.id !== bannerToDelete.id));
    setBannerToDelete(null);
    onRefresh();
  };

  const previewDesktopUrl = sanitizeBannerImageUrl(form.image_url);
  const previewMobileUrl =
    sanitizeBannerImageUrl(form.mobile_image_url) ?? previewDesktopUrl;
  const previewRawUrl =
    previewMode === "mobile" ? previewMobileUrl : previewDesktopUrl;
  const hasPreviewImage = Boolean(
    previewRawUrl && previewRawUrl !== previewFailedUrl,
  );
  const effectivePreviewTheme: BannerTheme = hasPreviewImage
    ? "inverse"
    : form.theme;
  const previewStyles = BANNER_THEME_STYLES[effectivePreviewTheme];

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSlotFilter("all")}
            className={cn(
              "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
              slotFilter === "all"
                ? "border-accent bg-accent text-on-accent"
                : "border-border bg-surface text-muted hover:text-ink",
            )}
          >
            Усі ({banners.length})
          </button>
          {BANNER_SLOTS.map((slot) => {
            const count = banners.filter((b) => b.slot === slot).length;
            return (
              <button
                key={slot}
                type="button"
                onClick={() => setSlotFilter(slot)}
                className={cn(
                  "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                  slotFilter === slot
                    ? "border-accent bg-accent text-on-accent"
                    : "border-border bg-surface text-muted hover:text-ink",
                )}
              >
                {BANNER_SLOT_LABELS[slot]} ({count})
              </button>
            );
          })}
        </div>

        <Button
          variant="primary"
          size="md"
          leadingIcon={<IconPlus size={15} />}
          onClick={openCreate}
        >
          Додати банер
        </Button>
      </div>

      {actionError && (
        <div className="flex items-center justify-between gap-2 rounded-[var(--radius-md)] border border-danger/30 bg-danger-subtle px-4 py-2.5 text-xs font-medium text-danger">
          <span>{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="text-danger/70 hover:text-danger cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {sortedBanners.length === 0 ? (
        <div className="rounded-[var(--radius-xl)] border border-dashed border-border bg-surface">
          <EmptyState
            title={
              banners.length === 0
                ? "Банерів вітрини ще немає"
                : "У цьому слоті банерів немає"
            }
            description={
              banners.length === 0
                ? "Створіть перший Hero-банер, верхню смужку або промо-блок для каталогу."
                : "Оберіть інший слот або додайте новий банер у цей розділ."
            }
            action={
              <Button
                variant="primary"
                size="sm"
                leadingIcon={<IconPlus size={14} />}
                onClick={openCreate}
              >
                Створити банер
              </Button>
            }
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {sortedBanners.map((banner) => {
            const slotLabel =
              BANNER_SLOT_LABELS[banner.slot as BannerSlot] ?? banner.slot;
            const themeLabel =
              BANNER_THEME_LABELS[banner.theme as BannerTheme] ?? banner.theme;
            const catLabel =
              BANNER_CATEGORY_LABELS[
                banner.target_category as BannerTargetCategory
              ] ?? banner.target_category;
            const thumbUrl = sanitizeBannerImageUrl(banner.image_url);

            return (
              <article
                key={banner.id}
                className={cn(
                  "flex flex-col justify-between gap-3 rounded-[var(--radius-xl)] border bg-surface p-4 transition-colors",
                  banner.is_active
                    ? "border-border"
                    : "border-border-subtle opacity-75",
                )}
              >
                <div className="flex items-start gap-3.5">
                  {thumbUrl ? (
                    <div className="relative h-16 w-24 shrink-0 overflow-hidden rounded-[var(--radius-md)] border border-border bg-inverse-surface">
                      <Image
                        src={thumbUrl}
                        alt={banner.title}
                        fill
                        unoptimized
                        sizes="96px"
                        className="object-cover"
                      />
                    </div>
                  ) : (
                    <div className="flex h-16 w-24 shrink-0 items-center justify-center rounded-[var(--radius-md)] border border-dashed border-border bg-elevated text-[11px] text-faint">
                      Без фото
                    </div>
                  )}

                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone="accent">{slotLabel}</Badge>
                      <Badge
                        tone={banner.is_active ? "success" : "neutral"}
                        dot
                      >
                        {banner.is_active ? "Активний" : "Вимкнено"}
                      </Badge>
                      <Badge tone="neutral">Пріоритет {banner.priority}</Badge>
                    </div>

                    <h3 className="truncate font-display text-sm font-semibold text-ink">
                      {banner.title}
                    </h3>

                    {banner.subtitle && (
                      <p className="line-clamp-2 text-xs text-muted">
                        {banner.subtitle}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-faint">
                      <span>Тема: {themeLabel}</span>
                      <span>Розділ: {catLabel}</span>
                      {banner.promo_code && (
                        <span className="font-mono font-semibold text-accent-ink">
                          Код: {banner.promo_code}
                        </span>
                      )}
                      {(banner.starts_at || banner.ends_at) && (
                        <span>
                          Розклад:{" "}
                          {banner.starts_at
                            ? formatUkDateTime(banner.starts_at)
                            : "зараз"}{" "}
                          →{" "}
                          {banner.ends_at
                            ? formatUkDateTime(banner.ends_at)
                            : "безстроково"}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-3">
                  <Button
                    variant="ghost"
                    size="sm"
                    isLoading={togglingId === banner.id}
                    leadingIcon={
                      banner.is_active ? (
                        <IconEyeOff size={14} />
                      ) : (
                        <IconEye size={14} />
                      )
                    }
                    onClick={() => void handleToggleActive(banner)}
                  >
                    {banner.is_active ? "Вимкнути" : "Увімкнути"}
                  </Button>

                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="secondary"
                      size="sm"
                      leadingIcon={<IconEdit size={14} />}
                      onClick={() => openEdit(banner)}
                    >
                      Редагувати
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-danger hover:bg-danger-subtle hover:text-danger"
                      leadingIcon={<IconDelete size={14} />}
                      onClick={() => setBannerToDelete(banner)}
                    >
                      Видалити
                    </Button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Drawer Editor */}
      <Drawer
        isOpen={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={form.id ? "Редагувати банер" : "Новий банер вітрини"}
        size="half"
      >
        <form onSubmit={(e) => void handleSave(e)} className="space-y-5">
          {formError && (
            <div className="flex items-start gap-2 rounded-[var(--radius-md)] border border-danger/30 bg-danger-subtle px-3.5 py-2.5 text-xs font-medium text-danger">
              <IconWarning size={16} className="mt-0.5 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          {/* Live Preview Card */}
          <div className="space-y-2 rounded-[var(--radius-lg)] border border-border bg-elevated p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-ink">
                Живий попередній перегляд
              </p>
              <div className="flex items-center gap-1 rounded-[var(--radius-sm)] border border-border bg-surface p-0.5">
                <button
                  type="button"
                  onClick={() => setPreviewMode("desktop")}
                  className={cn(
                    "rounded-[6px] px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer",
                    previewMode === "desktop"
                      ? "bg-accent text-on-accent"
                      : "text-muted hover:text-ink",
                  )}
                >
                  Десктоп
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode("mobile")}
                  className={cn(
                    "rounded-[6px] px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer",
                    previewMode === "mobile"
                      ? "bg-accent text-on-accent"
                      : "text-muted hover:text-ink",
                  )}
                >
                  Телефон
                </button>
              </div>
            </div>

            {form.slot === "hero" ? (
              <div
                className={
                  previewMode === "mobile" ? "mx-auto max-w-[360px]" : "w-full"
                }
              >
                <HeroCampaign
                  preview={previewMode}
                  heading="h3"
                  banner={{
                    ...form,
                    subtitle: form.subtitle || null,
                    badge_text: form.badge_text || null,
                    image_url: form.image_url || null,
                    mobile_image_url: form.mobile_image_url || null,
                    cta_label: form.cta_label || null,
                    cta_href: form.cta_href || null,
                    secondary_cta_label: form.secondary_cta_label || null,
                    secondary_cta_href: form.secondary_cta_href || null,
                    promo_code: form.promo_code || null,
                  }}
                />
              </div>
            ) : (
              <div
                className={cn(
                  "relative mx-auto w-full overflow-hidden rounded-[var(--radius-xl)] border transition-colors",
                  previewMode === "mobile"
                    ? "aspect-[16/9] max-w-[380px]"
                    : "min-h-[175px] aspect-[16/5]",
                  previewStyles.container,
                )}
              >
                {hasPreviewImage && previewRawUrl && (
                  <>
                    <Image
                      src={previewRawUrl}
                      alt=""
                      fill
                      unoptimized
                      sizes="600px"
                      onError={() => setPreviewFailedUrl(previewRawUrl)}
                      className="object-cover"
                    />
                    {/* Контрастний скрам, ідентичний HeroBannerCarousel / PromoBannerCard */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0e1318]/92 via-[#0e1318]/78 to-[#0e1318]/35"
                    />
                  </>
                )}

                <div className="relative z-10 flex h-full flex-col justify-between p-4 sm:p-5">
                  <div className="max-w-lg space-y-1.5">
                    {form.badge_text.trim() && (
                      <span
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider",
                          previewStyles.badge,
                        )}
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-current" />
                        <span>{form.badge_text}</span>
                      </span>
                    )}
                    <h4
                      className={cn(
                        "font-display text-base font-bold leading-tight tracking-tight sm:text-xl",
                        previewStyles.title,
                      )}
                    >
                      {form.title.trim() || "Заголовок вашого банера"}
                    </h4>
                    {form.subtitle.trim() && (
                      <p
                        className={cn(
                          "line-clamp-2 text-xs leading-relaxed",
                          previewStyles.subtitle,
                        )}
                      >
                        {form.subtitle}
                      </p>
                    )}
                  </div>

                  {(form.cta_label.trim() ||
                    form.secondary_cta_label.trim() ||
                    form.promo_code.trim()) && (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {form.cta_label.trim() && (
                        <span
                          className={cn(
                            "inline-flex h-8 items-center gap-1.5 rounded-[var(--radius-md)] px-3 text-xs font-medium",
                            previewStyles.primaryCta,
                          )}
                        >
                          <span>{form.cta_label}</span>
                          <IconChevron size={12} />
                        </span>
                      )}
                      {form.secondary_cta_label.trim() && (
                        <span
                          className={cn(
                            "inline-flex h-8 items-center gap-1.5 rounded-[var(--radius-md)] px-3 text-xs font-medium",
                            previewStyles.secondaryCta,
                          )}
                        >
                          {form.secondary_cta_label}
                        </span>
                      )}
                      {form.promo_code.trim() && (
                        <span
                          className={cn(
                            "inline-flex h-8 items-center gap-1.5 rounded-[var(--radius-md)] px-3 text-xs font-medium",
                            previewStyles.promoButton,
                          )}
                        >
                          <IconSale size={12} />
                          <span>
                            Промокод: {form.promo_code.trim().toUpperCase()}
                          </span>
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
            <p className="text-xs leading-relaxed text-muted">
              Текст і кнопки редагуються окремо від фото. На телефоні зображення
              розташовується під текстом; за бажанням завантажте окрему мобільну
              версію.
            </p>
          </div>

          {!form.id && form.slot === "hero" ? (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-ink">
                Почати з готової кампанії
              </p>
              <div className="flex flex-wrap gap-2">
                {SHOP_HERO_PRESETS.map((preset) => (
                  <Button
                    key={preset.id}
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      setForm({
                        ...createEmptyBannerForm(),
                        ...preset,
                        id: undefined,
                        subtitle: preset.subtitle || "",
                        badge_text: preset.badge_text || "",
                        cta_label: preset.cta_label || "",
                        cta_href: preset.cta_href || "",
                        secondary_cta_label: preset.secondary_cta_label || "",
                        secondary_cta_href: preset.secondary_cta_href || "",
                        promo_code: preset.promo_code || "",
                        priority: String(preset.priority),
                        starts_at: "",
                        ends_at: "",
                        image_url: preset.image_url || "",
                        mobile_image_url: preset.mobile_image_url || "",
                      })
                    }
                  >
                    {preset.badge_text || preset.title}
                  </Button>
                ))}
              </div>
            </div>
          ) : null}

          {/* Core settings */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="Слот на вітрині"
              required
              value={form.slot}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  slot: e.target.value as BannerSlot,
                }))
              }
              options={BANNER_SLOTS.map((s) => ({
                value: s,
                label: BANNER_SLOT_LABELS[s],
              }))}
            />

            <Select
              label="Колірна тема банера"
              value={form.theme}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  theme: e.target.value as BannerTheme,
                }))
              }
              options={BANNER_THEMES.map((t) => ({
                value: t,
                label: BANNER_THEME_LABELS[t],
              }))}
            />
          </div>

          <Input
            label="Заголовок банера"
            required
            maxLength={160}
            placeholder="Весняний розпродаж iPhone 15 Pro"
            value={form.title}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, title: e.target.value }))
            }
          />

          <div className="space-y-1.5">
            <label
              htmlFor="banner-subtitle"
              className="block text-xs font-medium text-muted"
            >
              Підзаголовок (до 300 символів)
            </label>
            <textarea
              id="banner-subtitle"
              name="subtitle"
              rows={2}
              maxLength={300}
              placeholder="Додатковий опис пропозиції або умов акції..."
              value={form.subtitle}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, subtitle: e.target.value }))
              }
              className="w-full resize-y rounded-[var(--radius-md)] border border-border bg-surface px-3.5 py-2.5 text-sm text-ink placeholder-faint outline-none transition-colors hover:border-border-strong focus:border-accent"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Короткий підпис / назва слайда"
              maxLength={60}
              placeholder="Акція тижня"
              value={form.badge_text}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, badge_text: e.target.value }))
              }
            />

            <Input
              label="Промокод 1-клік (опціонально)"
              maxLength={32}
              placeholder="SPRING15"
              hint="Латинські літери, цифри, «-» або «_»"
              value={form.promo_code}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  promo_code: e.target.value.toUpperCase(),
                }))
              }
            />
          </div>

          {/* CTAs */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Текст основної кнопки (CTA)"
              maxLength={60}
              placeholder="Дивитись каталог"
              value={form.cta_label}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, cta_label: e.target.value }))
              }
            />
            <Input
              label="Посилання основної кнопки"
              maxLength={500}
              placeholder="/shop#catalog або #trade-in"
              hint="Починається з /, # або https://"
              value={form.cta_href}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, cta_href: e.target.value }))
              }
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Текст другої кнопки"
              maxLength={60}
              placeholder="Оцінити Trade-In"
              value={form.secondary_cta_label}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  secondary_cta_label: e.target.value,
                }))
              }
            />
            <Input
              label="Посилання другої кнопки"
              maxLength={500}
              placeholder="#trade-in"
              value={form.secondary_cta_href}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  secondary_cta_href: e.target.value,
                }))
              }
            />
          </div>

          {/* Images upload + URL */}
          <div className="space-y-4 rounded-[var(--radius-lg)] border border-border bg-elevated p-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-ink">
                Зображення банера (crm_media/banners)
              </p>
              <p className="mt-0.5 text-[11px] text-muted">
                Для головного банера: фото без тексту. Десктоп — від 1000×1000,
                телефон — від 720×405.
              </p>
            </div>

            {/* Desktop image */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-end gap-2">
                <div className="min-w-[200px] flex-1">
                  <Input
                    label="Desktop зображення (URL)"
                    maxLength={1000}
                    placeholder="https://... або завантажте файл"
                    value={form.image_url}
                    onChange={(e) => {
                      setForm((prev) => ({
                        ...prev,
                        image_url: e.target.value,
                      }));
                    }}
                  />
                </div>
                <input
                  ref={desktopFileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) =>
                    void handleImageUpload("image_url", e.target.files?.[0])
                  }
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  isLoading={uploadingField === "image_url"}
                  onClick={() => desktopFileRef.current?.click()}
                >
                  {uploadingField === "image_url"
                    ? "Завантаження..."
                    : "Завантажити"}
                </Button>
                {form.image_url && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="md"
                    onClick={() =>
                      setForm((prev) => ({ ...prev, image_url: "" }))
                    }
                  >
                    Очистити
                  </Button>
                )}
              </div>
              <p className="text-[11px] text-faint">
                Фото без написів: від 1000×1000 для головного банера, до 5 МБ.
                Текст і кнопки додайте в поля вище.
              </p>
            </div>

            {/* Mobile image */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-end gap-2">
                <div className="min-w-[200px] flex-1">
                  <Input
                    label="Mobile зображення (URL, опціонально)"
                    maxLength={1000}
                    placeholder="Якщо порожньо — використається Desktop"
                    value={form.mobile_image_url}
                    onChange={(e) => {
                      setForm((prev) => ({
                        ...prev,
                        mobile_image_url: e.target.value,
                      }));
                    }}
                  />
                </div>
                <input
                  ref={mobileFileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) =>
                    void handleImageUpload(
                      "mobile_image_url",
                      e.target.files?.[0],
                    )
                  }
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  isLoading={uploadingField === "mobile_image_url"}
                  onClick={() => mobileFileRef.current?.click()}
                >
                  {uploadingField === "mobile_image_url"
                    ? "Завантаження..."
                    : "Завантажити"}
                </Button>
                {form.mobile_image_url && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="md"
                    onClick={() =>
                      setForm((prev) => ({ ...prev, mobile_image_url: "" }))
                    }
                  >
                    Очистити
                  </Button>
                )}
              </div>
              <p className="text-[11px] text-faint">
                Мобільне фото: 16:9, від 720×405, до 5 МБ. Без нього
                використовується десктопне фото.
              </p>
            </div>
          </div>

          {/* Priority, Category, Schedule */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="Цільова категорія"
              value={form.target_category}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  target_category: e.target.value as BannerTargetCategory,
                }))
              }
              options={BANNER_TARGET_CATEGORIES.map((cat) => ({
                value: cat,
                label: BANNER_CATEGORY_LABELS[cat],
              }))}
            />

            <Input
              label="Пріоритет (менше = вище)"
              type="number"
              min={0}
              max={10000}
              value={form.priority}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, priority: e.target.value }))
              }
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Початок показу"
              type="datetime-local"
              value={form.starts_at}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, starts_at: e.target.value }))
              }
            />
            <Input
              label="Завершення показу"
              type="datetime-local"
              value={form.ends_at}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, ends_at: e.target.value }))
              }
            />
          </div>

          <Checkbox
            checked={form.is_active}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, is_active: e.target.checked }))
            }
            label="Активний банер (показувати на вітрині)"
          />

          <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
            <Button
              variant="secondary"
              onClick={() => setEditorOpen(false)}
              disabled={isSaving}
            >
              Скасувати
            </Button>
            <Button
              type="submit"
              variant="primary"
              isLoading={isSaving}
              leadingIcon={
                uploadingField ? (
                  <IconSpinner size={14} className="animate-spin" />
                ) : (
                  <IconCheck size={15} />
                )
              }
              disabled={uploadingField !== null}
            >
              {form.id ? "Зберегти банер" : "Створити банер"}
            </Button>
          </div>
        </form>
      </Drawer>

      {/* Delete confirmation modal */}
      <Modal
        isOpen={!!bannerToDelete}
        onClose={() => setBannerToDelete(null)}
        title="Видалити банер?"
        description={
          bannerToDelete
            ? `Банер «${bannerToDelete.title}» буде видалено разом із завантаженими зображеннями з crm_media.`
            : undefined
        }
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setBannerToDelete(null)}
              disabled={isDeleting}
            >
              Скасувати
            </Button>
            <Button
              variant="danger"
              isLoading={isDeleting}
              onClick={() => void handleConfirmDelete()}
            >
              Видалити
            </Button>
          </>
        }
      />
    </div>
  );
}
