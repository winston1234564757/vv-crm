"use client";

import { useState } from "react";
import type { ReplacedModuleInfo } from "@/lib/repair-modules";
import { MarketIcon } from "@/components/shop/MarketIcon";
import { RepairLayers, deviceShape } from "./RepairLayers";
import styles from "./RepairMap.module.css";

interface RepairDeviceIllustrationProps {
  deviceName: string;
  trackingToken?: string | null;
  modules: ReplacedModuleInfo[];
  diagnosisResult?: string | null;
}

export function RepairDeviceIllustration({
  deviceName,
  trackingToken,
  modules,
  diagnosisResult,
}: RepairDeviceIllustrationProps) {
  const [index, select] = useState(0);
  const current = modules[index] ? index : 0;
  const part = modules[current];
  return (
    <section className={styles.map} aria-label="Карта відновлення пристрою">
      <header>
        <MarketIcon name="repair" size={22} />
        <h2>Карта ремонту</h2>
        {trackingToken && <span>№ {trackingToken}</span>}
      </header>
      <div className={styles.view}>
        <RepairLayers
          shape={deviceShape(deviceName)}
          node={part?.node ?? "other"}
        />
        <div
          aria-live="polite"
          aria-atomic="true"
          className={styles.description}
        >
          <p>
            {part?.reportedOnly ? "Зі звернення · " : ""}
            {deviceName}
          </p>
          <h3>{part?.node_label ?? "Діагностика"}</h3>
          {part &&
            part.name !== deviceName &&
            part.name !== part.node_label && <p>{part.name}</p>}
          {part?.origin_type && <strong>{part.origin_type}</strong>}
          {part && part.quantity > 1 && <span> × {part.quantity}</span>}
        </div>
      </div>
      {modules.length > 1 && (
        <div
          className={styles.selector}
          role="group"
          aria-label="Виберіть деталь на схемі"
        >
          {modules.map((item, i) => (
            <button
              type="button"
              key={i}
              aria-pressed={i === current}
              onClick={() => select(i)}
            >
              {i + 1}. {item.node_label}
            </button>
          ))}
        </div>
      )}
      {diagnosisResult && (
        <p className={styles.note}>
          <b>Висновок майстра</b>
          {diagnosisResult}
        </p>
      )}
    </section>
  );
}
