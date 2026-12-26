import type { ShopDeviceCondition } from "@/types/shop";

const labels: Record<ShopDeviceCondition, string> = {
  perfect: "Ідеальний стан",
  good: "Хороший стан",
  fair: "Середній стан",
  poor: "Є сліди зносу",
  damaged: "Під ремонт",
};

export function shopConditionLabel(grade: ShopDeviceCondition | null) {
  return grade && Object.hasOwn(labels, grade) ? labels[grade] : null;
}
