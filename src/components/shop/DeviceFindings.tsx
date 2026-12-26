import Link from "next/link";
import { conditionParts, conditionStates } from "@/lib/device-condition";
import type { PublicShopDevice } from "@/types/shop";
import { MarketIcon } from "./MarketIcon";
import { ShopImage } from "./ShopImage";
import styles from "./Product.module.css";

export function DeviceFindings({ device }: { device: PublicShopDevice }) {
  const rows = device.findings ?? [];
  const overview = device.condition_description?.trim();
  if (device.status !== "in_stock" || (!overview && !rows.length)) return null;
  return (
    <section className={styles.observations} id="condition" aria-labelledby="condition-heading">
      <h2 id="condition-heading"><MarketIcon name="report" size={25} />Що варто знати</h2>
      {overview && <p>{overview}</p>}
      {rows.length > 0 && <ul>
        {rows.map(({ part, state, note, photos }, i) => (
          <li key={i}>
            <div className={styles.findingText}>
              <h3>{conditionParts[part]} <span data-severity={state}>{conditionStates[state]}</span></h3>
              {note && <p>{note}</p>}
            </div>
            {photos.length > 0 && <div className={styles.evidence}>
              {photos.map(src => {
                const index = device.photo_urls.indexOf(src);
                return index >= 0 && <Link href={`/shop/device/${device.id}/photos?photo=${index + 1}`}
                  key={src} aria-label={conditionParts[part] + " · збільшити фото " + (index + 1)}>
                  <ShopImage src={src} alt="" fill sizes="72px" />
                  <MarketIcon name="zoom" size={20} />
                </Link>;
              })}
            </div>}
          </li>
        ))}
      </ul>}
    </section>
  );
}
