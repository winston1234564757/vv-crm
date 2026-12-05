"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { createClient } from "@/lib/supabase/client";
import { IconMenu, IconClose, IconLogout, IconEye } from "@/components/icons";
import { MobiMarketLogo } from "@/components/shop/MobiMarketLogo";
import { cn } from "@/lib/utils/cn";
import {
  visibleGroups,
  getActiveGroup,
  isItemActive,
} from "@/lib/nav-config";
import type { UserRole } from "@/lib/roles";

// Groups pinned to the bottom bar; the rest live in the "More" sheet.
const BOTTOM_IDS = ["dashboard", "work", "inventory", "sales"];

export default function MobileNavigation({ role }: { role: UserRole | null }) {
  const pathname = usePathname();
  const router = useRouter();
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  const activeGroup = getActiveGroup(pathname);
  // Обидва набори беруться з відфільтрованого списку: нижня панель веде на
  // `items[0]` групи, а він теж може виявитись обмеженим.
  const groups = visibleGroups(role);
  const bottomGroups = groups.filter((g) => BOTTOM_IDS.includes(g.id));
  const sheetGroups = groups.filter((g) => !BOTTOM_IDS.includes(g.id));

  async function handleLogout() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <>
      <AnimatePresence>
        {isMenuOpen && (
          <motion.div
            initial={{ opacity: 0, y: "100%" }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: "100%" }}
            transition={{ type: "spring", damping: 25, stiffness: 200 }}
            className="md:hidden fixed inset-0 z-40 bg-bg flex flex-col pb-24 overflow-y-auto"
          >
            <div className="flex items-center justify-between p-4 border-b border-border bg-white/95 backdrop-blur-xl sticky top-0 z-10">
              <div className="flex items-center gap-2">
                <MobiMarketLogo size="sm" showDescriptor />
              </div>
              <button
                onClick={() => setIsMenuOpen(false)}
                className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-hover text-ink cursor-pointer"
                aria-label="Закрити меню"
              >
                <IconClose />
              </button>
            </div>

            <div className="p-4 space-y-5">
              {sheetGroups.map((group) => (
                <div key={group.id}>
                  <p className="px-1 pb-2 text-xs font-bold uppercase tracking-wider text-[#1338BE]">
                    {group.label}
                  </p>
                  <div className="space-y-1.5">
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const active = isItemActive(pathname, item.href);
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          onClick={() => setIsMenuOpen(false)}
                          className={cn(
                            "flex items-center justify-between gap-3 p-3.5 rounded-[var(--radius-lg)] border transition-all active:scale-[0.98]",
                            active
                              ? "bg-[#1338BE] border-[#1338BE] text-white shadow-sm"
                              : "bg-surface border-border text-ink hover:border-border-strong",
                          )}
                        >
                          <span className="flex items-center gap-3">
                            <span
                              className={cn(
                                "flex-shrink-0 w-8 h-8 flex items-center justify-center rounded-xl",
                                active ? "bg-white/15 text-[#93C901]" : "bg-[#EEF3FF] text-[#1338BE]",
                              )}
                            >
                              <Icon size={18} />
                            </span>
                            <span className="font-semibold text-sm">{item.label}</span>
                          </span>
                          {active && <span className="h-2 w-2 rounded-full bg-[#93C901]" />}
                        </Link>
                      );
                    })}
                  </div>
                </div>
              ))}

              <Link
                href="/shop"
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setIsMenuOpen(false)}
                className="w-full flex items-center justify-between gap-3 p-3.5 rounded-[var(--radius-lg)] bg-[#0B1D6B] text-white font-semibold text-sm active:scale-[0.98] transition-transform shadow-sm"
              >
                <span className="flex items-center gap-3">
                  <span className="flex-shrink-0 w-8 h-8 flex items-center justify-center rounded-xl bg-white/15 text-[#93C901]">
                    <IconEye size={18} />
                  </span>
                  Онлайн-вітрина для клієнтів
                </span>
                <span
                  aria-hidden="true"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[#93C901] text-xs font-bold text-[#0B1220]"
                >
                  ↗
                </span>
              </Link>

              <button
                onClick={handleLogout}
                className="w-full flex items-center gap-3 p-3.5 rounded-[var(--radius-lg)] bg-danger-subtle text-danger font-semibold text-sm active:scale-[0.98] transition-transform cursor-pointer"
              >
                <span className="flex-shrink-0 w-6 h-6 flex items-center justify-center"><IconLogout /></span>
                Вийти з системи
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-white/92 backdrop-blur-xl border-t border-border pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_28px_rgba(11,29,107,0.08)]">
        <div className="flex justify-around items-center h-16 px-1.5">
          {bottomGroups.map((group) => {
            const Icon = group.icon;
            const target = group.items[0].href;
            const isActive = !isMenuOpen && activeGroup?.id === group.id;
            return (
              <Link
                key={group.id}
                href={target}
                onClick={() => setIsMenuOpen(false)}
                className="relative flex flex-col items-center justify-center w-full h-full gap-1"
              >
                {isActive && (
                  <motion.div
                    layoutId="mobilenav-bubble"
                    className="absolute inset-0 bg-[#EEF3FF] ring-1 ring-[#1338BE]/15 rounded-[var(--radius-lg)] m-1"
                    transition={{ type: "spring", bounce: 0.2, duration: 0.6 }}
                  />
                )}
                <span className={cn("z-10 flex items-center justify-center w-6 h-6 transition-colors", isActive ? "text-[#1338BE]" : "text-muted")}>
                  <Icon size={21} />
                </span>
                <span className={cn("z-10 text-[10px] font-semibold transition-colors", isActive ? "text-[#1338BE]" : "text-muted")}>
                  {group.label}
                </span>
              </Link>
            );
          })}

          <button
            onClick={() => setIsMenuOpen((v) => !v)}
            className="relative flex flex-col items-center justify-center w-full h-full gap-1 cursor-pointer"
            aria-label="Більше"
          >
            {isMenuOpen && (
              <motion.div
                layoutId="mobilenav-bubble"
                className="absolute inset-0 bg-[#1338BE] rounded-[var(--radius-lg)] m-1"
                transition={{ type: "spring", bounce: 0.2, duration: 0.6 }}
              />
            )}
            <span className={cn("z-10 flex items-center justify-center w-6 h-6 transition-colors", isMenuOpen ? "text-[#93C901]" : "text-muted")}>
              <IconMenu />
            </span>
            <span className={cn("z-10 text-[10px] font-semibold transition-colors", isMenuOpen ? "text-white" : "text-muted")}>
              Більше
            </span>
          </button>
        </div>
      </nav>
    </>
  );
}
