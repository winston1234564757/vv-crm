"use client";

import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import Drawer from "@/components/ui/Drawer";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/Input";
import Modal from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import {
  IconBox,
  IconCheck,
  IconDelete,
  IconEdit,
  IconPlus,
  IconWarning,
} from "@/components/icons";
import {
  deleteShopBundleAction,
  upsertShopBundleAction,
} from "@/lib/actions/storefront";
import type { ShopBundleRow } from "@/lib/data-storefront-admin";
import { accessoryType, optionsOf } from "@/lib/domain-labels";
import { cn } from "@/lib/utils/cn";
import { uah } from "@/lib/utils/money";
import {
  BUNDLE_TRIGGER_DEVICE_TYPES,
  PROMO_DISCOUNT_TYPES,
  type ShopBundleUpsertInput,
} from "@/lib/validation/storefront-promo";
import type { BundleDiscountType } from "@/types/shop";
import {
  BUNDLE_DEVICE_TYPE_LABELS,
  BUNDLE_DEVICE_TYPE_OPTIONS,
  computeBundleSamplePreview,
  formatUkDateTime,
  fromDateTimeLocalInput,
  toDateTimeLocalInput,
} from "./storefront-helpers";

type TriggerDeviceType = (typeof BUNDLE_TRIGGER_DEVICE_TYPES)[number];

interface BundleFormState {
  id?: string;
  title: string;
  trigger_device_type: string;
  target_accessory_type: string;
  discount_type: BundleDiscountType;
  discount_value: string;
  priority: string;
  is_active: boolean;
  starts_at: string;
  ends_at: string;
}

const ACCESSORY_TYPE_OPTIONS = optionsOf(accessoryType);

function createEmptyBundleForm(): BundleFormState {
  return {
    title: "",
    trigger_device_type: "",
    target_accessory_type: ACCESSORY_TYPE_OPTIONS[0]?.value ?? "case",
    discount_type: "percent",
    discount_value: "15",
    priority: "100",
    is_active: true,
    starts_at: "",
    ends_at: "",
  };
}

function bundleToFormState(bundle: ShopBundleRow): BundleFormState {
  return {
    id: bundle.id,
    title: bundle.title,
    trigger_device_type: bundle.trigger_device_type ?? "",
    target_accessory_type: bundle.target_accessory_type,
    discount_type: (PROMO_DISCOUNT_TYPES.includes(
      bundle.discount_type as BundleDiscountType,
    )
      ? bundle.discount_type
      : "percent") as BundleDiscountType,
    discount_value: String(bundle.discount_value),
    priority: String(bundle.priority),
    is_active: bundle.is_active,
    starts_at: toDateTimeLocalInput(bundle.starts_at),
    ends_at: toDateTimeLocalInput(bundle.ends_at),
  };
}

export interface BundlesTabProps {
  bundles: ShopBundleRow[];
  onBundlesChange: (next: ShopBundleRow[]) => void;
  onRefresh: () => void;
}

export function BundlesTab({
  bundles,
  onBundlesChange,
  onRefresh,
}: BundlesTabProps) {
  const [editorOpen, setEditorOpen] = useState(false);
  const [form, setForm] = useState<BundleFormState>(createEmptyBundleForm);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [bundleToDelete, setBundleToDelete] = useState<ShopBundleRow | null>(
    null,
  );
  const [isDeleting, setIsDeleting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const sortedBundles = useMemo(() => {
    return bundles.slice().sort((a, b) => {
      if (a.is_active !== b.is_active) return a.is_active ? -1 : 1;
      if (a.priority !== b.priority) return a.priority - b.priority;
      return b.created_at.localeCompare(a.created_at);
    });
  }, [bundles]);

  const formMathPreview = useMemo(() => {
    return computeBundleSamplePreview(
      form.discount_type,
      Number(form.discount_value),
      500,
    );
  }, [form.discount_type, form.discount_value]);

  const openCreate = () => {
    setForm(createEmptyBundleForm());
    setFormError(null);
    setEditorOpen(true);
  };

  const openEdit = (bundle: ShopBundleRow) => {
    setForm(bundleToFormState(bundle));
    setFormError(null);
    setEditorOpen(true);
  };

  const handleSave = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);
    setIsSaving(true);

    const triggerDevice = BUNDLE_TRIGGER_DEVICE_TYPES.includes(
      form.trigger_device_type as TriggerDeviceType,
    )
      ? (form.trigger_device_type as TriggerDeviceType)
      : null;

    const payload: ShopBundleUpsertInput = {
      ...(form.id ? { id: form.id } : {}),
      title: form.title,
      trigger_item_type: "device",
      trigger_device_type: triggerDevice,
      target_accessory_type: form.target_accessory_type,
      discount_type: form.discount_type,
      discount_value: Number(form.discount_value),
      priority: Number(form.priority === "" ? 100 : form.priority),
      is_active: form.is_active,
      starts_at: fromDateTimeLocalInput(form.starts_at),
      ends_at: fromDateTimeLocalInput(form.ends_at),
    };

    const result = await upsertShopBundleAction(payload);
    setIsSaving(false);

    if (!result.success) {
      setFormError(result.error ?? "Не вдалося зберегти правило комплекту.");
      return;
    }

    if (result.data) {
      const saved = result.data;
      const exists = bundles.some((b) => b.id === saved.id);
      onBundlesChange(
        exists
          ? bundles.map((b) => (b.id === saved.id ? saved : b))
          : [saved, ...bundles],
      );
    }

    setEditorOpen(false);
    onRefresh();
  };

  const handleConfirmDelete = async () => {
    if (!bundleToDelete) return;
    setActionError(null);
    setIsDeleting(true);
    const result = await deleteShopBundleAction(bundleToDelete.id);
    setIsDeleting(false);

    if (!result.success) {
      setActionError(result.error ?? "Не вдалося видалити правило комплекту.");
      setBundleToDelete(null);
      return;
    }

    onBundlesChange(bundles.filter((b) => b.id !== bundleToDelete.id));
    setBundleToDelete(null);
    onRefresh();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted">
          Автоматичні знижки на аксесуари при додаванні пристрою до кошика (1 до 1).
        </p>
        <Button
          variant="primary"
          size="md"
          leadingIcon={<IconPlus size={15} />}
          onClick={openCreate}
        >
          Додати комплект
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

      {sortedBundles.length === 0 ? (
        <div className="rounded-[var(--radius-xl)] border border-dashed border-border bg-surface">
          <EmptyState
            title="Правил комплектів ще немає"
            description="Налаштуйте автоматичну знижку на чохол, скло чи зарядний пристрій при покупці разом із технікою."
            icon={<IconBox size={20} />}
            action={
              <Button
                variant="primary"
                size="sm"
                leadingIcon={<IconPlus size={14} />}
                onClick={openCreate}
              >
                Створити комплект
              </Button>
            }
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {sortedBundles.map((bundle) => {
            const deviceLabel = bundle.trigger_device_type
              ? BUNDLE_DEVICE_TYPE_LABELS[bundle.trigger_device_type] ??
                bundle.trigger_device_type
              : "Усі типи пристроїв";
            const accLabel =
              accessoryType[bundle.target_accessory_type]?.label ??
              bundle.target_accessory_type;
            const discountType: BundleDiscountType =
              bundle.discount_type === "fixed" ? "fixed" : "percent";
            const preview = computeBundleSamplePreview(
              discountType,
              bundle.discount_value,
              500,
            );

            return (
              <article
                key={bundle.id}
                className={cn(
                  "flex flex-col justify-between gap-3 rounded-[var(--radius-xl)] border bg-surface p-4 transition-colors",
                  bundle.is_active
                    ? "border-border"
                    : "border-border-subtle opacity-75",
                )}
              >
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge tone={bundle.is_active ? "success" : "neutral"} dot>
                      {bundle.is_active ? "Активний" : "Вимкнено"}
                    </Badge>
                    <Badge tone="accent">
                      {discountType === "percent"
                        ? `−${bundle.discount_value}%`
                        : `−${uah(bundle.discount_value)}`}
                    </Badge>
                    <Badge tone="neutral">Пріоритет {bundle.priority}</Badge>
                  </div>

                  <h3 className="font-display text-sm font-semibold text-ink">
                    {bundle.title}
                  </h3>

                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                    <span className="rounded-[var(--radius-xs)] bg-elevated px-2 py-0.5 font-medium text-ink">
                      {deviceLabel}
                    </span>
                    <span>+</span>
                    <span className="rounded-[var(--radius-xs)] bg-elevated px-2 py-0.5 font-medium text-ink">
                      {accLabel}
                    </span>
                  </div>

                  {/* Live math preview */}
                  <p className="rounded-[var(--radius-md)] border border-success/20 bg-success-subtle px-3 py-1.5 text-xs font-medium text-success tabular-nums">
                    Приклад: Пристрій + Аксесуар за {uah(preview.samplePrice)} →{" "}
                    {uah(preview.finalPrice)} (−{uah(preview.discount)})
                  </p>

                  {(bundle.starts_at || bundle.ends_at) && (
                    <p className="text-[11px] text-faint">
                      Розклад:{" "}
                      {bundle.starts_at
                        ? formatUkDateTime(bundle.starts_at)
                        : "зараз"}{" "}
                      →{" "}
                      {bundle.ends_at
                        ? formatUkDateTime(bundle.ends_at)
                        : "безстроково"}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-end gap-1.5 border-t border-border-subtle pt-3">
                  <Button
                    variant="secondary"
                    size="sm"
                    leadingIcon={<IconEdit size={14} />}
                    onClick={() => openEdit(bundle)}
                  >
                    Редагувати
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-danger hover:bg-danger-subtle hover:text-danger"
                    leadingIcon={<IconDelete size={14} />}
                    onClick={() => setBundleToDelete(bundle)}
                  >
                    Видалити
                  </Button>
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
        title={form.id ? "Редагувати комплект" : "Нове правило комплекту"}
        size="half"
      >
        <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
          {formError && (
            <div className="flex items-start gap-2 rounded-[var(--radius-md)] border border-danger/30 bg-danger-subtle px-3.5 py-2.5 text-xs font-medium text-danger">
              <IconWarning size={16} className="mt-0.5 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          <Input
            label="Назва правила комплекту"
            required
            maxLength={120}
            placeholder="−15% на чохол до будь-якого смартфона"
            value={form.title}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, title: e.target.value }))
            }
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="Пристрій-тригер (опціонально)"
              value={form.trigger_device_type}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  trigger_device_type: e.target.value,
                }))
              }
              options={BUNDLE_DEVICE_TYPE_OPTIONS}
            />

            <Select
              label="Цільова категорія аксесуара"
              required
              value={form.target_accessory_type}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  target_accessory_type: e.target.value,
                }))
              }
              options={ACCESSORY_TYPE_OPTIONS}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Select
              label="Тип знижки"
              value={form.discount_type}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  discount_type: e.target.value as BundleDiscountType,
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
                  ? "Знижка (%)"
                  : "Знижка (₴)"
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

          {/* Live Math Preview */}
          <div className="rounded-[var(--radius-lg)] border border-border bg-elevated p-3.5 space-y-1">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
              Живий розрахунок на прикладі
            </p>
            {formMathPreview.valid ? (
              <p className="text-sm font-semibold text-success tabular-nums">
                Приклад: Пристрій + Аксесуар за {uah(formMathPreview.samplePrice)}{" "}
                → {uah(formMathPreview.finalPrice)} (−{uah(formMathPreview.discount)})
              </p>
            ) : (
              <p className="text-xs text-warning">
                Вкажіть коректне значення знижки (для відсотків: від 1 до 100%).
              </p>
            )}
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

          <Checkbox
            checked={form.is_active}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, is_active: e.target.checked }))
            }
            label="Правило активне"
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
              leadingIcon={<IconCheck size={15} />}
            >
              {form.id ? "Зберегти зміни" : "Створити комплект"}
            </Button>
          </div>
        </form>
      </Drawer>

      {/* Delete confirmation modal */}
      <Modal
        isOpen={!!bundleToDelete}
        onClose={() => setBundleToDelete(null)}
        title="Видалити правило комплекту?"
        description={
          bundleToDelete
            ? `Правило «${bundleToDelete.title}» буде видалено безповоротно.`
            : undefined
        }
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setBundleToDelete(null)}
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
