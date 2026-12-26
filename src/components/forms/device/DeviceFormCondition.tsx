"use client";

import { DeviceInspection } from "./DeviceInspection";
import { Input } from "@/components/ui/Input";
import { DeviceFormData } from "@/lib/types/device.types";

interface DeviceFormConditionProps {
  device: DeviceFormData;
  photos: string[];
}

export function DeviceFormCondition({ device, photos }: DeviceFormConditionProps) {
  return (
    <div className="border-t border-warm-border/50 pt-4">
      <h3 className="text-xs font-semibold text-text-secondary mb-3 uppercase tracking-wider tracking-tight">Стан пристрою</h3>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div>
          <label className="mb-1.5 block text-xs font-medium text-text-secondary">Грейд</label>
          <select name="condition_grade" defaultValue={device?.condition_grade ?? "good"} className="w-full rounded-xl border border-warm-border/60 bg-warm-surface px-4 py-3 text-sm text-text-primary outline-none transition-colors focus:border-violet/40 cursor-pointer">
            <option value="perfect">Grade A (Ідеальний / Новий)</option>
            <option value="good">Grade B (Хороший)</option>
            <option value="fair">Grade C (Середній)</option>
            <option value="poor">Поганий</option>
            <option value="damaged">Під ремонт / Пошкоджений</option>
          </select>
        </div>
        <div className="md:col-span-2">
          <label className="mb-1.5 block text-xs font-medium text-text-secondary">Опис стану</label>
          <input name="condition_description" defaultValue={device?.condition_description ?? ""} placeholder="Подряпини, сліди використання..." className="w-full rounded-xl border border-warm-border/60 bg-warm-surface px-4 py-3 text-sm text-text-primary outline-none transition-colors focus:border-violet/40" />
        </div>
      </div>
      {device.id && <label className="mt-4 flex min-h-11 items-center gap-3 text-sm">
        <input type="hidden" name="trade_in_previous" value={String(!!device.trade_in_enabled)} />
        <input type="checkbox" name="trade_in_enabled" defaultChecked={device.trade_in_enabled} />
        Дозволити обмін на цей пристрій у магазині
      </label>}
      <DeviceInspection initial={device.public_condition} photos={photos} />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3 mt-4">
        <label className="flex items-center gap-3 cursor-pointer max-w-fit">
          <input type="checkbox" name="original_box" value="true" defaultChecked={device?.original_box ?? false} className="h-4.5 w-4.5 rounded border-iris/20 text-violet focus:ring-violet cursor-pointer" />
          <span className="text-sm font-medium text-text-primary">В оригінальній коробці</span>
        </label>
        <Input label="Комплектація" name="accessories_included" placeholder="Зарядка, кабель..." defaultValue={device?.accessories_included ?? ""} />
        <Input label="Серійний номер (S/N)" name="serial_number" placeholder="F2LZ..." defaultValue={device?.serial_number ?? ""} />
      </div>
      <div className="mt-4">
        <Input label="Розташування на складі" name="warehouse_location" placeholder="Стелаж А, полиця 3" defaultValue={device?.warehouse_location ?? ""} />
      </div>
    </div>
  );
}

export default DeviceFormCondition;