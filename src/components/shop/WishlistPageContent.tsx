"use client";
import { MarketIcon } from "./MarketIcon";
import Link from "next/link";
import { ShopImage as Image } from "./ShopImage";
import { AnimatePresence, motion } from "framer-motion";
import { IconDelete } from "@/components/icons";
import { useWishlist } from "./WishlistProvider";
import { HeartGlyph } from "./HeartGlyph";
import { StorefrontTaskPage } from "./StorefrontTaskPage";
import { uah } from "@/lib/utils/money";
import { pluralUk } from "@/lib/utils/plural";

export function WishlistPageContent() {
  const { items, hydrated } = useWishlist();
  const { removeItem } = useWishlist();
  return (
    <StorefrontTaskPage title="Обране" subtitle={hydrated ? `${items.length} ${pluralUk(items.length, "позиція", "позиції", "позицій")}` : undefined} backHref="/shop/catalog" backLabel="Продовжити вибір" wide>
            {/* Body */}
            <div className="py-2">
              {items.length === 0 ? (
                <div className="mm-bezel">
                  <div className="mm-bezel-core flex flex-col items-center justify-center p-8 text-center sm:p-12">
                    <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EEF3FF] text-[#1338BE] ring-1 ring-[#1338BE]/15">
                      <HeartGlyph size={26} />
                    </span>
                    <h2 className="mt-4 font-display text-lg font-bold text-[#0B1220] sm:text-xl">
                      Список обраного порожній
                    </h2>
                    <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-[#475569]">
                      Натискайте серце на картках пристроїв чи аксесуарів, щоб
                      зберегти та порівняти найкращі варіанти.
                    </p>
                    <Link
                      href="/shop/catalog"
                      className="mt-6 mm-btn-pill text-sm"
                    >
                      <span>Перейти в каталог</span>
                      <span className="mm-btn-pill-arrow" aria-hidden="true">
                        ↗
                      </span>
                    </Link>
                  </div>
                </div>
              ) : (
                <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <AnimatePresence mode="popLayout" initial={false}>
                    {items.map((item) => (
                      <motion.li
                        key={item.id}
                        layout
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.96 }}
                        transition={{ duration: 0.2 }}
                        className="flex items-center gap-3 rounded-2xl border border-[#DDE4F0] bg-white p-3.5 shadow-[0_2px_10px_-4px_rgba(11,29,107,0.06)] transition-colors hover:border-[#1338BE]/35"
                      >
                        <Link
                          href={item.href}
                                className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-[#EEF3FF] ring-1 ring-[#0B1220]/5"
                        >
                          {item.photoUrl ? (
                            <Image
                              src={item.photoUrl}
                              alt={item.title}
                              fill
                              sizes="64px"
                              className="object-contain"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-[#1338BE]">
                              <MarketIcon name={item.kind === "device" ? "phone" : "accessory"} size={22} />
                            </div>
                          )}
                        </Link>

                        <Link
                          href={item.href}
                                className="min-w-0 flex-1 py-0.5"
                        >
                          <p className="line-clamp-3 font-display text-sm font-bold text-[#0B1220] hover:text-[#1338BE]">
                            {item.title}
                          </p>
                          {item.subtitle ? (
                            <p className="mt-0.5 line-clamp-2 text-xs text-[#475569]">
                              {item.subtitle}
                            </p>
                          ) : null}
                          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span className="font-display text-sm font-extrabold text-[#1338BE] tabular-nums">
                              {uah(item.price)}
                            </span>
                            <span className="text-[11px] font-semibold text-[#1338BE]">
                              Переглянути →
                            </span>
                          </div>
                        </Link>

                        <button
                          type="button"
                          onClick={() => removeItem(item.id)}
                          aria-label={`Видалити ${item.title} з обраного`}
                          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#64748B] transition-colors hover:bg-[#FEE2E2] hover:text-[#DC2626] cursor-pointer"
                        >
                          <IconDelete size={16} />
                        </button>
                      </motion.li>
                    ))}
                  </AnimatePresence>
                </ul>
              )}
            </div>
    </StorefrontTaskPage>
  );
}
