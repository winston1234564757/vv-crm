import { formatCapacity } from "@/lib/shop-filters";
import { shopConditionLabel } from "@/lib/shop-condition-label";
import { deviceType, labelOf } from "@/lib/domain-labels";
import { pluralUk } from "@/lib/utils/plural";
import type { PublicShopDevice } from "@/types/shop";

interface DeviceSpecsTableProps {
  device: PublicShopDevice;
  hasReport: boolean;
}

interface SpecRow {
  label: string;
  value: string;
}

function buildSpecRows(device: PublicShopDevice): SpecRow[] {
  const candidates: Array<{ label: string; value: string | null }> = [
    {
      label: "Тип пристрою",
      value: device.type ? labelOf(deviceType, device.type).label : null,
    },
    { label: "Бренд", value: device.brand?.trim() || null },
    { label: "Модель", value: device.model?.trim() || null },
    { label: device.type === "laptop" ? "Накопичувач" : "Вбудована пам'ять", value: formatCapacity(device.storage) || null },
    { label: "Оперативна пам'ять", value: formatCapacity(device.ram) || null },
    { label: "Діагональ екрана", value: device.screen_size?.trim() || null },
    { label: "Роз'єм живлення", value: device.charging_port?.trim() || null },
    {
      label: "Потужність заряджання",
      value:
        device.max_charging_watts !== null
          ? `до ${device.max_charging_watts} Вт`
          : null,
    },
    { label: "Процесор", value: device.cpu?.trim() || null },
    { label: "Відеокарта", value: device.gpu?.trim() || null },
    { label: "Колір", value: device.color?.trim() || null },
    { label: "Косметичний стан", value: shopConditionLabel(device.condition_grade) },
    {
      label: "Оригінальна коробка",
      value:
        device.original_box === true
          ? "Так, у комплекті"
          : device.original_box === false
            ? "Без коробки"
            : null,
    },
    {
      label: "Комплектація",
      value: device.accessories_included?.trim() || null,
    },
    {
      label: "Гарантія магазину",
      value:
        device.warranty_months > 0
          ? `${device.warranty_months} ${pluralUk(
              device.warranty_months,
              "місяць",
              "місяці",
              "місяців",
            )}`
          : "Без гарантії",
    },
  ];

  return candidates.filter((row): row is SpecRow => Boolean(row.value));
}

function getBatteryLabel(health: number): { text: string; barColor: string } {
  if (health >= 90) return { text: "Відмінний ресурс", barColor: "#16A34A" };
  if (health >= 80) return { text: "Хороший робочий ресурс", barColor: "#93C901" };
  return { text: "Потребує уваги / заміни в майбутньому", barColor: "#D97706" };
}

export function DeviceSpecsTable({ device, hasReport }: DeviceSpecsTableProps) {
  const rows = buildSpecRows(device);
  if (rows.length === 0 && device.battery_health === null) {
    return null;
  }

  const battery =
    device.battery_health !== null ? getBatteryLabel(device.battery_health) : null;

  return (
    <section aria-labelledby="device-specs-heading" className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2
          id="device-specs-heading"
          className="font-display text-xl font-bold tracking-tight text-[#0B1220] sm:text-2xl"
        >
          Технічний паспорт
        </h2>
        <span className="text-xs font-medium text-[#475569]">
          {hasReport ? <a href="#diagnostics" className="font-bold text-[#1338BE] underline">Відкрити звіт Diag</a> : "Звіт Diag не опубліковано"}
        </span>
      </div>

      <div className="mm-bezel">
        <div className="mm-bezel-core overflow-hidden">
          {/* Live Battery Health Meter (if measured) */}
          {device.battery_health !== null && battery ? (
            <div className="border-b border-[#DDE4F0] bg-[#F6F8FC]/60 px-5 py-4 sm:px-6">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#475569]">
                    Залишковий ресурс акумулятора
                  </p>
                  <p className="mt-0.5 text-sm font-medium text-[#0B1220]">
                    {battery.text}
                  </p>
                </div>
                <span className="font-display text-2xl font-extrabold text-[#1338BE] tabular-nums">
                  {device.battery_health}%
                </span>
              </div>
              <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#DDE4F0]">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${Math.min(100, Math.max(5, device.battery_health))}%`,
                    backgroundColor: battery.barColor,
                  }}
                />
              </div>
            </div>
          ) : null}

          {/* Clean 2-Column Editorial Specification Sheet */}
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
