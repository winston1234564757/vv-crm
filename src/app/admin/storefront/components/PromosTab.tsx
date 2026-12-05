"use client";

import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import Drawer from "@/components/ui/Drawer";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import {
  IconCheck,
  IconChevronDown,
  IconEdit,
  IconEye,
  IconEyeOff,
  IconPartner,
  IconPlus,
  IconSale,
  IconWarning,
} from "@/components/icons";
import {
  toggleShopPromotionActiveAction,
  upsertShopPromotionAction,
} from "@/lib/actions/storefront";
import type {
  ShopPromotionRow,
  StorefrontPartnerSummary,
} from "@/lib/data-storefront-admin";
import { cn } from "@/lib/utils/cn";
import { uah } from "@/lib/utils/money";
import { pluralUk } from "@/lib/utils/plural";
import {
  PROMO_APPLIES_TO_VALUES,
  PROMO_DISCOUNT_TYPES,
  type ShopPromotionUpsertInput,
} from "@/lib/validation/storefront-promo";
import type { PromoAppliesTo, PromoDiscountType } from "@/types/shop";
import {
  PROMO_APPLIES_TO_LABELS,
  formatUkDateTime,
  fromDateTimeLocalInput,
  toDateTimeLocalInput,
} from "./storefront-helpers";

interface PromoFormState {
  id?: string;
  code: string;
  title: string;
  description: string;
  discount_type: PromoDiscountType;
  discount_value: string;
  min_order_amount: string;
  max_discount_amount: string;
  applies_to: PromoAppliesTo;
  usage_limit: string;
  is_public: boolean;
  is_active: boolean;
  starts_at: string;
  ends_at: string;
}

function createEmptyPromoForm(): PromoFormState {
  return {
    code: "",
    title: "",
    description: "",
    discount_type: "percent",
    discount_value: "10",
    min_order_amount: "0",
    max_discount_amount: "",
    applies_to: "all",
    usage_limit: "",
    is_public: false,
    is_active: true,
    starts_at: "",
    ends_at: "",
  };
}

function promoToFormState(promo: ShopPromotionRow): PromoFormState {
  return {
    id: promo.id,
    code: promo.code,
    title: promo.title,
    description: promo.description ?? "",
    discount_type: (PROMO_DISCOUNT_TYPES.includes(
      promo.discount_type as PromoDiscountType,
    )
      ? promo.discount_type
      : "percent") as PromoDiscountType,
    discount_value: String(promo.discount_value),
    min_order_amount: String(promo.min_order_amount ?? 0),
    max_discount_amount:
      promo.max_discount_amount !== null ? String(promo.max_discount_amount) : "",
    applies_to: (PROMO_APPLIES_TO_VALUES.includes(
      promo.applies_to as PromoAppliesTo,
    )
      ? promo.applies_to
      : "all") as PromoAppliesTo,
    usage_limit: promo.usage_limit !== null ? String(promo.usage_limit) : "",
    is_public: promo.is_public,
    is_active: promo.is_active,
    starts_at: toDateTimeLocalInput(promo.starts_at),
    ends_at: toDateTimeLocalInput(promo.ends_at),
  };
}

export interface PromosTabProps {
  promotions: ShopPromotionRow[];
  partners: StorefrontPartnerSummary[];
  onPromotionsChange: (next: ShopPromotionRow[]) => void;
  onRefresh: () => void;
}

export function PromosTab({
  promotions,
  partners,
  onPromotionsChange,
  onRefresh,
}: PromosTabProps) {
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">(
    "all",
  );
  const [partnersExpanded, setPartnersExpanded] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [form, setForm] = useState<PromoFormState>(createEmptyPromoForm);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const filteredPromotions = useMemo(() => {
    return promotions
      .slice()
      .filter((p) => {
        if (statusFilter === "active") return p.is_active;
        if (statusFilter === "inactive") return !p.is_active;
        return true;
      })
      .sort((a, b) => {
        if (a.is_active !== b.is_active) return a.is_active ? -1 : 1;
        return b.created_at.localeCompare(a.created_at);
      });
  }, [promotions, statusFilter]);

  const activeCount = useMemo(
    () => promotions.filter((p) => p.is_active).length,
    [promotions],
  );
  const inactiveCount = promotions.length - activeCount;

  const openCreate = () => {
    setForm(createEmptyPromoForm());
    setFormError(null);
    setEditorOpen(true);
  };

  const openEdit = (promo: ShopPromotionRow) => {
    setForm(promoToFormState(promo));
    setFormError(null);
    setEditorOpen(true);
  };

  const handleSave = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);
    setIsSaving(true);

    const payload: ShopPromotionUpsertInput = {
      ...(form.id ? { id: form.id } : {}),
      code: form.code.trim().toUpperCase(),
      title: form.title,
      description: form.description || null,
      discount_type: form.discount_type,
      discount_value: Number(form.discount_value),
      min_order_amount: Number(
        form.min_order_amount === "" ? 0 : form.min_order_amount,
      ),
      max_discount_amount:
        form.max_discount_amount.trim() === ""
          ? null
          : Number(form.max_discount_amount),
      applies_to: form.applies_to,
      usage_limit:
        form.usage_limit.trim() === "" ? null : Number(form.usage_limit),
      is_public: form.is_public,
      is_active: form.is_active,
      starts_at: fromDateTimeLocalInput(form.starts_at),
      ends_at: fromDateTimeLocalInput(form.ends_at),
    };

    const result = await upsertShopPromotionAction(payload);
    setIsSaving(false);

    if (!result.success) {
      setFormError(result.error ?? "Не вдалося зберегти промокод.");
      return;
    }

    if (result.data) {
      const saved = result.data;
      const exists = promotions.some((p) => p.id === saved.id);
      onPromotionsChange(
        exists
          ? promotions.map((p) => (p.id === saved.id ? saved : p))
          : [saved, ...promotions],
      );
    }

    setEditorOpen(false);
    onRefresh();
  };

  const handleToggleActive = async (promo: ShopPromotionRow) => {
    setActionError(null);
    setTogglingId(promo.id);
    const nextActive = !promo.is_active;
    const result = await toggleShopPromotionActiveAction(promo.id, nextActive);
    setTogglingId(null);

    if (!result.success) {
      setActionError(result.error ?? "Не вдалося змінити статус промокоду.");
      return;
    }

    onPromotionsChange(
      promotions.map((p) =>
        p.id === promo.id ? { ...p, is_active: nextActive } : p,
      ),
    );
    onRefresh();
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { key: "all" as const, label: `Усі (${promotions.length})` },
            { key: "active" as const, label: `Активні (${activeCount})` },
            { key: "inactive" as const, label: `Вимкнені (${inactiveCount})` },
          ].map((pill) => (
            <button
              key={pill.key}
              type="button"
              onClick={() => setStatusFilter(pill.key)}
              className={cn(
                "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                statusFilter === pill.key
                  ? "border-accent bg-accent text-on-accent"
                  : "border-border bg-surface text-muted hover:text-ink",
              )}
            >
              {pill.label}
            </button>
          ))}
        </div>

        <Button
          variant="primary"
          size="md"
          leadingIcon={<IconPlus size={15} />}
          onClick={openCreate}
        >
          Додати промокод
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

      {filteredPromotions.length === 0 ? (
        <div className="rounded-[var(--radius-xl)] border border-dashed border-border bg-surface">
          <EmptyState
            title={
              promotions.length === 0
                ? "Маркетингових промокодів ще немає"
                : "За цим фільтром промокодів немає"
            }
            description={
              promotions.length === 0
                ? "Створіть акційний промокод зі знижкою у відсотках або гривнях для покупців вітрини."
                : "Перемкніть фільтр або створіть новий промокод."
            }
            icon={<IconSale size={20} />}
            action={
              <Button
                variant="primary"
                size="sm"
                leadingIcon={<IconPlus size={14} />}
                onClick={openCreate}
              >
                Створити промокод
              </Button>
            }
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {filteredPromotions.map((promo) => {
            const discountText =
              promo.discount_type === "percent"
                ? `−${promo.discount_value}%`
                : `−${uah(promo.discount_value)}`;
            const appliesLabel =
              PROMO_APPLIES_TO_LABELS[promo.applies_to as PromoAppliesTo] ??
              promo.applies_to;
            const limitExhausted =
              promo.usage_limit !== null && promo.used_count >= promo.usage_limit;

            return (
              <article
                key={promo.id}
                className={cn(
                  "flex flex-col justify-between gap-3 rounded-[var(--radius-xl)] border bg-surface p-4 transition-colors",
                  promo.is_active
                    ? "border-border"
                    : "border-border-subtle opacity-75",
                )}
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-[var(--radius-sm)] border border-accent/30 bg-accent-subtle px-2.5 py-1 font-mono text-xs font-bold tracking-wider text-accent-ink">
                        {promo.code}
                      </span>
                      <Badge tone="success">{discountText}</Badge>
                      <Badge
                        tone={promo.is_active ? "info" : "neutral"}
                        dot
                      >
                        {promo.is_active ? "Активний" : "Вимкнено"}
                      </Badge>
                    </div>

                    <span
                      className={cn(
                        "rounded-full px-2.5 py-0.5 text-xs font-medium tabular-nums",
                        limitExhausted
                          ? "bg-danger-subtle text-danger"
                          : "bg-hover text-muted",
                      )}
                    >
                      Використано {promo.used_count} /{" "}
                      {promo.usage_limit !== null ? promo.usage_limit : "∞"}
                    </span>
                  </div>

                  <div>
                    <h3 className="font-display text-sm font-semibold text-ink">
                      {promo.title}
                    </h3>
                    {promo.description && (
                      <p className="mt-0.5 text-xs text-muted">
                        {promo.description}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-faint">
                    <span>Дія: {appliesLabel}</span>
                    {promo.min_order_amount > 0 && (
                      <span>Мін. кошик: {uah(promo.min_order_amount)}</span>
                    )}
                    {promo.max_discount_amount !== null && (
                      <span>Макс. знижка: {uah(promo.max_discount_amount)}</span>
                    )}
                    {(promo.starts_at || promo.ends_at) && (
                      <span>
                        Період:{" "}
                        {promo.starts_at
                          ? formatUkDateTime(promo.starts_at)
                          : "зараз"}{" "}
                        →{" "}
                        {promo.ends_at
                          ? formatUkDateTime(promo.ends_at)
                          : "безстроково"}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-border-subtle pt-3">
                  <Button
                    variant="ghost"
                    size="sm"
                    isLoading={togglingId === promo.id}
                    leadingIcon={
                      promo.is_active ? (
                        <IconEyeOff size={14} />
                      ) : (
                        <IconEye size={14} />
                      )
                    }
                    onClick={() => void handleToggleActive(promo)}
                  >
                    {promo.is_active ? "Деактивувати" : "Активувати"}
                  </Button>

                  <Button
                    variant="secondary"
                    size="sm"
                    leadingIcon={<IconEdit size={14} />}
                    onClick={() => openEdit(promo)}
                  >
                    Редагувати
                  </Button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Reserved Partner Promo Codes Reference */}
      <div className="rounded-[var(--radius-xl)] border border-border bg-surface">
        <button
          type="button"
          onClick={() => setPartnersExpanded((prev) => !prev)}
          aria-expanded={partnersExpanded}
          className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-hover cursor-pointer rounded-[var(--radius-xl)]"
        >
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-elevated text-muted">
              <IconPartner size={16} />
            </span>
            <div>
              <p className="text-sm font-semibold text-ink">
                Зарезервовані партнерські промокоди (довідник)
              </p>
              <p className="text-xs text-muted">
                {partners.length}{" "}
                {pluralUk(
                  partners.length,
                  "партнерський код",
                  "партнерські коди",
                  "партнерських кодів",
                )}{" "}
                — недоступні для дублювання у промо-акціях
              </p>
            </div>
          </div>
          <IconChevronDown
            size={16}
            className={cn(
              "shrink-0 text-muted transition-transform",
              partnersExpanded && "rotate-180",
            )}
          />
        </button>

        {partnersExpanded && (
          <div className="border-t border-border-subtle px-4 py-3">
            {partners.length === 0 ? (
              <p className="text-xs text-muted">
                Партнерських промокодів у базі ще немає.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {partners.map((partner) => (
                  <div
                    key={partner.id}
                    className="inline-flex items-center gap-2 rounded-[var(--radius-md)] border border-border bg-elevated px-3 py-1.5 text-xs"
                  >
                    <span className="font-mono font-bold text-ink">
                      {partner.promo_code}
                    </span>
                    <span className="text-muted">· {partner.name}</span>
                    <Badge tone="neutral">−{partner.discount_percent}%</Badge>
                    {partner.status !== "active" && (
                      <Badge tone="warning">{partner.status}</Badge>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Drawer Editor */}
      <Drawer
        isOpen={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={form.id ? "Редагувати промокод" : "Новий промокод вітрини"}
        size="half"
      >
        <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
          {formError && (
            <div className="flex items-start gap-2 rounded-[var(--radius-md)] border border-danger/30 bg-danger-subtle px-3.5 py-2.5 text-xs font-medium text-danger">
              <IconWarning size={16} className="mt-0.5 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Промокод"
              required
              maxLength={32}
              placeholder="SPRING15"
              hint="Автоматично переводиться у ВЕРХНІЙ регістр (A–Z, 0–9, -, _)"
              value={form.code}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  code: e.target.value.toUpperCase().replace(/\s+/g, ""),
                }))
              }
              className="font-mono uppercase"
            />

            <Input
              label="Назва акції"
              required
              maxLength={120}
              placeholder="Весняна знижка на техніку"
              value={form.title}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, title: e.target.value }))
              }
            />
          </div>

          <Textarea
            label="Опис акції (опціонально)"
            rows={2}
            maxLength={500}
            placeholder="Внутрішня або клієнтська примітка про умови..."
            value={form.description}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, description: e.target.value }))
            }
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Select
              label="Тип знижки"
              value={form.discount_type}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  discount_type: e.target.value as PromoDiscountType,
                }))
              }
              options={[
                { value: "percent", label: "Відсоток (%)" },
                { value: "fixed", label: "Фіксована (₴)" },
              ]}
            />

            <Input
              label={
                form.discount_type === "percent"
                  ? "Розмір знижки (%)"
                  : "Розмір знижки (₴)"
              }
              type="number"
              required
              min={1}
              max={form.discount_type === "percent" ? 100 : 1000000}
              value={form.discount_value}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, discount_value: e.target.value }))
              }
            />

            <Select
              label="Застосування"
              value={form.applies_to}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  applies_to: e.target.value as PromoAppliesTo,
                }))
              }
              options={PROMO_APPLIES_TO_VALUES.map((val) => ({
                value: val,
                label: PROMO_APPLIES_TO_LABELS[val],
              }))}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Input
              label="Мін. сума замовлення (₴)"
              type="number"
              min={0}
              value={form.min_order_amount}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  min_order_amount: e.target.value,
                }))
              }
            />

            <Input
              label="Макс. знижка (₴, опц.)"
              type="number"
              min={1}
              placeholder="Без ліміту"
              value={form.max_discount_amount}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  max_discount_amount: e.target.value,
                }))
              }
            />

            <Input
              label="Ліміт використань (опц.)"
              type="number"
              min={1}
              placeholder="Без ліміту"
              value={form.usage_limit}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, usage_limit: e.target.value }))
              }
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Діє з"
              type="datetime-local"
              value={form.starts_at}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, starts_at: e.target.value }))
              }
            />
            <Input
              label="Діє до"
              type="datetime-local"
              value={form.ends_at}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, ends_at: e.target.value }))
              }
            />
          </div>

          <div className="flex flex-wrap items-center gap-6 pt-1">
            <Checkbox
              checked={form.is_active}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, is_active: e.target.checked }))
              }
              label="Промокод активний"
            />
            <Checkbox
              checked={form.is_public}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, is_public: e.target.checked }))
              }
              label="Публічна акція"
            />
          </div>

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
              leadingIcon={<IconCheck size={15} />}
            >
              {form.id ? "Зберегти зміни" : "Створити промокод"}
            </Button>
          </div>
        </form>
      </Drawer>
    </div>
  );
}
