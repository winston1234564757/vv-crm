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
      label: /bluetooth|бездротові/i.test(fullSpecs.connector_in ?? "") ? "Підключення" : "Вхідний роз'єм / Живлення",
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
          ? `${fullSpecs.power_watts} Вт`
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
    <section aria-labelledby="accessory-specs-heading" className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2
          id="accessory-specs-heading"
          className="font-display text-xl font-bold tracking-tight text-[#0B1220] sm:text-2xl"
        >
          Характеристики та сумісність
        </h2>
        <span className="text-xs font-medium text-[#475569]">
          Звірте модель і роз’єми перед покупкою
        </span>
      </div>

      <div className="mm-bezel">
        <div className="mm-bezel-core overflow-hidden">
          <dl className="grid grid-cols-1 divide-y divide-[#DDE4F0] md:grid-cols-2 md:divide-y-0">
            {rows.map((row, idx) => (
              <div
                key={row.label}
                className={`flex items-baseline justify-between gap-4 px-5 py-3.5 sm:px-6 ${
                  idx >= 2 ? "md:border-t md:border-[#DDE4F0]" : ""
                } ${idx % 2 === 0 ? "md:border-r md:border-[#DDE4F0]" : ""}`}
              >
                <dt className="text-sm text-[#475569]">{row.label}</dt>
                <dd className="text-right text-sm font-semibold text-[#0B1220] tabular-nums">
                  {row.value}
                </dd>
              </div>
            ))}
            {rows.length % 2 === 1 && rows.length > 1 && (
              <div
                aria-hidden="true"
                className="hidden md:block md:border-t md:border-[#DDE4F0] md:bg-[#F6F8FC]/40"
              />
            )}
          </dl>
        </div>
      </div>
    </section>
  );
}
