import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { MarketIcon } from "@/components/shop/MarketIcon";
import { ShopPhotoBanner } from "@/components/shop/ShopPhotoBanner";
import type { MarketingBlock } from "@/lib/repair-modules";
import { deviceShape } from "./RepairLayers";

interface TrackShopCtaProps {
  variant?: "showcase" | "compact" | "rail";
  deviceName?: string;
  marketing?: MarketingBlock;
  isFinished?: boolean;
}

export function TrackShopCta({
  deviceName,
  marketing,
  isFinished = true,
}: TrackShopCtaProps) {
  const laptop = deviceName && deviceShape(deviceName) === "laptop";
  const devices = marketing?.promo_terms?.startsWith("На пристрої");
  const accessories = Boolean(marketing && !devices);
  const offer = accessories && isFinished && !laptop ? marketing : undefined;
  const title = !accessories
    ? "Перевірена техніка"
    : offer?.headline.includes("екран")
      ? "Захистіть новий екран"
      : offer && /батаре|живлення/.test(offer.headline)
        ? "Час для зарядки"
        : "Аксесуари";
  const model = deviceName?.trim() || "вашого пристрою";
  const text = !accessories
    ? "Живі фото й гарантія. 14 днів на обмін"
    : laptop
      ? "Зарядні пристрої, кабелі й миші для ноутбука"
      : !offer
        ? "Чохли, захисне скло та зарядні пристрої"
        : /екран/.test(title)
          ? "Скло й чохли для " + model
          : /зарядки/.test(title)
            ? "Кабелі й зарядні пристрої для " + model
            : "Підберіть чохол чи кабель для " + model;

  return (
    <section
      aria-label="Магазин МобіМаркет"
      className="min-w-0 overflow-hidden rounded-3xl border border-[#dce4f1] bg-white text-[#0b1220]"
    >
      <ShopPhotoBanner
        promo
        photo={accessories ? "extras" : "gear"}
        title={title}
        text={text}
        action={
          accessories
            ? { label: "Переглянути", href: "/shop/accessories" }
            : { label: "До каталогу", href: "/shop/catalog" }
        }
      />
      {marketing?.promo_code && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-[#dce4f1] px-5 py-4 text-sm">
          <strong className="text-lg text-[#1338be]">
            {marketing.promo_badge}
          </strong>
          <span>
            Промокод{" "}
            <b className="select-all break-all">{marketing.promo_code}</b>
          </span>
          {marketing.promo_terms && (
            <p className="text-[#475569]">{marketing.promo_terms}</p>
          )}
        </div>
      )}
      <div className="grid grid-cols-2 divide-x divide-[#dce4f1] py-2 text-sm font-bold text-[#1338be]">
        <Link
          prefetch={false}
          href={accessories ? "/shop/catalog" : "/shop/accessories"}
          className="flex min-h-12 items-center justify-center gap-2 hover:underline"
        >
          <MarketIcon name={accessories ? "phone" : "accessory"} size={20} />
          {accessories ? "Техніка" : "Аксесуари"}
          <ArrowUpRight size={15} aria-hidden />
        </Link>
        <Link
          prefetch={false}
          href="/shop/trade-in"
          className="flex min-h-12 items-center justify-center gap-2 hover:underline"
        >
          <MarketIcon name="trade" size={20} />
          Trade-In
          <ArrowUpRight size={15} aria-hidden />
        </Link>
      </div>
    </section>
  );
}
