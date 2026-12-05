import { extractFullAccessorySpecs } from "@/lib/accessories-specs";
import { accessoryType, labelOf } from "@/lib/domain-labels";
import { pluralUk } from "@/lib/utils/plural";
import type { PublicShopAccessory } from "@/types/shop";

interface AccessorySpecsTableProps {
  accessory: PublicShopAccessory;
}

interface SpecRow {
  label: string;
  value: string;
}

function buildAccessorySpecRows(accessory: PublicShopAccessory): SpecRow[] {
  const fullSpecs = extractFullAccessorySpecs(accessory);

  const candidates: Array<{ label: string; value: string | null }> = [
    {
      label: "Категорія",
      value: labelOf(accessoryType, accessory.type).label,
    },
    {
      label: "Бренд",
      value: fullSpecs.brand,
    },
    {
      label: "Сумісні моделі",
      value: fullSpecs.compat_model,
    },
    {
      label: "Діагональ екрана",
      value: accessory.screen_size?.trim() || null,
    },
    {
      label: "Вхідний роз'єм / Живлення",
      value: fullSpecs.connector_in,
    },
    {
      label: "Вихідні роз'єми",
      value: fullSpecs.connector_out,
    },
    {
      label: "Кількість вихідних портів",
      value:
        fullSpecs.ports_count !== null && fullSpecs.ports_count > 0
          ? `${fullSpecs.ports_count} ${pluralUk(
              fullSpecs.ports_count,
              "порт",
              "порти",
              "портів",
            )}`
          : null,
    },
    {
      label: "Максимальна потужність",
      value:
        fullSpecs.power_watts !== null && fullSpecs.power_watts > 0
          ? `${fullSpecs.power_watts} Вт (Fast Charge)`
          : null,
    },
    {
      label: "Ємність акумулятора",
      value:
        fullSpecs.capacity_mah !== null && fullSpecs.capacity_mah > 0
          ? `${fullSpecs.capacity_mah.toLocaleString("uk-UA")} mAh`
          : null,
    },
    {
      label: "Довжина кабелю",
      value: fullSpecs.cable_length,
    },
    {
      label: "Комплектація",
      value: fullSpecs.is_kit ? "Зарядний блок + кабель у комплекті" : null,
    },
    {
      label: "Наявність на складі",
      value:
        accessory.stock > 0
          ? `${accessory.stock} ${pluralUk(accessory.stock, "шт", "шт", "шт")}`
          : "Немає в наявності",
    },
    {
      label: "Гарантія",
      value:
        accessory.warranty_months > 0
          ? `${accessory.warranty_months} ${pluralUk(
              accessory.warranty_months,
              "місяць",
              "місяці",
              "місяців",
            )}`
          : "Без гарантії",
    },
  ];

  return candidates.filter((row): row is SpecRow => Boolean(row.value));
}

export function AccessorySpecsTable({ accessory }: AccessorySpecsTableProps) {
  const rows = buildAccessorySpecRows(accessory);

  if (rows.length === 0) {
    return null;
  }

  return (
    <section
      aria-labelledby="accessory-specs-heading"
      className="card overflow-hidden"
    >
      <div className="border-b border-border-subtle px-5 py-4 sm:px-6">
        <h2
          id="accessory-specs-heading"
          className="font-display text-lg font-semibold tracking-tight text-ink"
        >
          Характеристики та сумісність
        </h2>
      </div>

      <dl className="divide-y divide-border-subtle">
        {rows.map((row) => (
          <div
            key={row.label}
            className="grid grid-cols-1 gap-1 px-5 py-3 sm:grid-cols-12 sm:gap-4 sm:px-6"
          >
            <dt className="text-xs font-medium text-muted sm:col-span-5 sm:text-sm">
              {row.label}
            </dt>
            <dd className="text-sm font-medium text-ink sm:col-span-7">
              {row.value}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
