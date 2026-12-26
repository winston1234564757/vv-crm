"use client";

import { useState } from "react";
import { compatibilityModels } from "@/lib/shop-models";

export function CompatibleModelsField({ initial }: { initial?: string | null }) {
  const [value, setValue] = useState(initial ?? "");
  const models = compatibilityModels(value);
  return (
    <div className="min-w-0">
      <label className="block text-sm font-medium text-text-primary">
        Підтверджені моделі
        <textarea name="compatible_model" rows={3} value={value}
          onChange={event => setValue(event.target.value)}
          placeholder={"Redmi Note 13 4G\nRedmi Note 13 Pro 5G"}
          className="mt-1.5 block min-h-11 w-full rounded-xl border border-warm-border bg-warm-surface px-3 py-2 text-sm text-text-primary" />
      </label>
      <p className="mt-1.5 text-xs leading-relaxed text-text-secondary">
        По одній повній назві на рядок. Вказуйте точну версію, зокрема Pro, Plus, 4G або 5G. Додавайте лише перевірені моделі.
      </p>
      {models.length > 0 && <ul className="mt-2 space-y-1 text-xs text-text-secondary" aria-label="Список моделей">
        {models.map(model => <li className="break-words" key={model}>{model}</li>)}
      </ul>}
    </div>
  );
}
