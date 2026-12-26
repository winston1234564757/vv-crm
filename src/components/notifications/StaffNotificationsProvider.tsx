"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { formatDistanceToNow } from "date-fns";
import { uk } from "date-fns/locale";
import {
  AlertTriangle,
  ArrowLeftRight,
  Bell,
  CheckCheck,
  ShieldCheck,
  ShoppingBag,
  Volume2,
  VolumeX,
  Wrench,
  X,
} from "lucide-react";
import {
  useStaffNotifications,
  type StaffNotificationItem,
} from "@/lib/supabase/hooks/useStaffNotifications";
import type { StaffNotificationType } from "@/lib/services/notifications";
import { pluralUk } from "@/lib/utils/plural";
import { cn } from "@/lib/utils/cn";

const SOUND_STORAGE_KEY = "vv_crm_notif_sound";
const TOAST_TTL_MS = 8500;

interface TypeMeta {
  label: string;
  badgeClass: string;
  iconWrapClass: string;
  Icon: typeof ShoppingBag;
}

const TYPE_META: Record<StaffNotificationType, TypeMeta> = {
  shop_order: {
    label: "Замовлення",
    badgeClass: "bg-[#EEF3FF] text-[#1338BE]",
    iconWrapClass: "bg-[#EEF3FF] text-[#1338BE]",
    Icon: ShoppingBag,
  },
  trade_in: {
    label: "Trade-In",
    badgeClass: "bg-emerald-50 text-emerald-700",
    iconWrapClass: "bg-emerald-50 text-emerald-700",
    Icon: ArrowLeftRight,
  },
  shop_repair: {
    label: "Запис на ремонт",
    badgeClass: "bg-amber-50 text-amber-700",
    iconWrapClass: "bg-amber-50 text-amber-700",
    Icon: Wrench,
  },
  new_repair: {
    label: "Ремонт",
    badgeClass: "bg-amber-50 text-amber-700",
    iconWrapClass: "bg-amber-50 text-amber-700",
    Icon: Wrench,
  },
  care_request: {
    label: "MobiMarket Care",
    badgeClass: "bg-violet-50 text-violet-700",
    iconWrapClass: "bg-violet-50 text-violet-700",
    Icon: ShieldCheck,
  },
  low_stock: {
    label: "Склад",
    badgeClass: "bg-rose-50 text-rose-700",
    iconWrapClass: "bg-rose-50 text-rose-700",
    Icon: AlertTriangle,
  },
};

type FilterTab = "all" | "unread" | "orders" | "trade_in" | "repairs";

const FILTER_TABS: Array<{ id: FilterTab; label: string }> = [
  { id: "all", label: "Усі" },
  { id: "unread", label: "Непрочитані" },
  { id: "orders", label: "Замовлення" },
  { id: "trade_in", label: "Trade-In" },
  { id: "repairs", label: "Ремонти" },
];

function playNotificationChime() {
  if (typeof window === "undefined") return;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return;

  try {
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const playTone = (freq: number, start: number, duration: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.08, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration);
    };

    playTone(587.33, now, 0.14); // D5
    playTone(880, now + 0.11, 0.22); // A5
    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 500);
  } catch {
    // Ігноруємо обмеження autoplay у браузері до першої взаємодії
  }
}

interface StaffNotificationsContextValue {
  unreadCount: number;
  isOpen: boolean;
  openDrawer: () => void;
  closeDrawer: () => void;
  toggleDrawer: () => void;
}

const StaffNotificationsContext =
  createContext<StaffNotificationsContextValue | null>(null);

export function useStaffNotificationsUI() {
  const ctx = useContext(StaffNotificationsContext);
  if (!ctx) {
    throw new Error(
      "useStaffNotificationsUI must be used inside StaffNotificationsProvider"
    );
  }
  return ctx;
}

export function StaffNotificationsProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<FilterTab>("all");
  const [toasts, setToasts] = useState<StaffNotificationItem[]>([]);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    if (typeof window === "undefined") return true;
    return window.localStorage.getItem(SOUND_STORAGE_KEY) !== "off";
  });

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const handleIncoming = useCallback(
    (item: StaffNotificationItem) => {
      setToasts((prev) => [item, ...prev].slice(0, 4));
      if (soundEnabled) {
        playNotificationChime();
      }
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== item.id));
      }, TOAST_TTL_MS);
    },
    [soundEnabled]
  );

  const {
    items,
    unreadCount,
    markAsRead,
    markAllAsRead,
    isMarkingAll,
  } = useStaffNotifications({ onIncoming: handleIncoming });

  const toggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      if (typeof window !== "undefined") {
        window.localStorage.setItem(SOUND_STORAGE_KEY, next ? "on" : "off");
      }
      return next;
    });
  }, []);

  const handleOpenItem = useCallback(
    (item: StaffNotificationItem) => {
      if (!item.isRead) {
        markAsRead(item.id);
      }
      dismissToast(item.id);
      setIsOpen(false);
      router.push(item.href);
    },
    [dismissToast, markAsRead, router]
  );

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen]);

  const filteredItems = useMemo(() => {
    switch (activeTab) {
      case "unread":
        return items.filter((i) => !i.isRead);
      case "orders":
        return items.filter((i) => i.typedType === "shop_order");
      case "trade_in":
        return items.filter((i) => i.typedType === "trade_in");
      case "repairs":
        return items.filter(
          (i) =>
            i.typedType === "shop_repair" ||
            i.typedType === "new_repair" ||
            i.typedType === "care_request"
        );
      default:
        return items;
    }
  }, [items, activeTab]);

  const contextValue = useMemo<StaffNotificationsContextValue>(
    () => ({
      unreadCount,
      isOpen,
      openDrawer: () => setIsOpen(true),
      closeDrawer: () => setIsOpen(false),
      toggleDrawer: () => setIsOpen((v) => !v),
    }),
    [unreadCount, isOpen]
  );

  return (
    <StaffNotificationsContext.Provider value={contextValue}>
      {children}

      {/* Живі спливаючі toast-сповіщення (правий верхній кут на десктопі, верхній центр на мобільних) */}
      <div
        aria-live="polite"
        className="pointer-events-none fixed top-16 md:top-4 right-3 left-3 md:left-auto md:w-[380px] z-[60] flex flex-col gap-2.5"
      >
        <AnimatePresence mode="popLayout">
          {toasts.map((toast) => {
            const meta = TYPE_META[toast.typedType];
            const Icon = meta.Icon;
            return (
              <motion.div
                key={toast.id}
                layout
                initial={{ opacity: 0, y: -16, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -12, scale: 0.95 }}
                transition={{ type: "spring", damping: 24, stiffness: 320 }}
                className="pointer-events-auto group relative overflow-hidden rounded-2xl border border-[#0B1220]/10 bg-white/95 p-3.5 shadow-[0_18px_40px_-12px_rgba(11,29,107,0.22)] backdrop-blur-xl"
              >
                <div className="flex items-start gap-3">
                  <button
                    type="button"
                    onClick={() => handleOpenItem(toast)}
                    className="flex flex-1 items-start gap-3 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-accent rounded-lg"
                  >
                    <span
                      className={cn(
                        "mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl",
                        meta.iconWrapClass
                      )}
                    >
                      <Icon size={17} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span
                          className={cn(
                            "inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider",
                            meta.badgeClass
                          )}
                        >
                          {meta.label}
                        </span>
                        <span className="text-[11px] font-medium text-muted">
                          щойно
                        </span>
                      </div>
                      <p className="mt-1 text-sm font-bold text-ink leading-snug">
                        {toast.title}
                      </p>
                      <p className="mt-0.5 text-xs text-muted line-clamp-2">
                        {toast.body}
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => dismissToast(toast.id)}
                    aria-label="Закрити сповіщення"
                    className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-hover hover:text-ink cursor-pointer"
                  >
                    <X size={14} />
                  </button>
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>

      {/* Шухляда центру сповіщень */}
      <AnimatePresence>
        {isOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              onClick={() => setIsOpen(false)}
              className="fixed inset-0 z-[70] bg-[#0B1220]/30 backdrop-blur-[2px]"
            />
            <motion.aside
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 28, stiffness: 300 }}
              aria-label="Центр сповіщень"
              className="fixed inset-y-0 right-0 z-[80] flex w-full max-w-[420px] flex-col border-l border-border bg-white shadow-2xl"
            >
              {/* Шапка шухляди */}
              <div className="flex items-center justify-between border-b border-border px-4 py-3.5">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EEF3FF] text-[#1338BE]">
                    <Bell size={18} />
                  </span>
                  <div>
                    <h2 className="text-sm font-bold text-ink">
                      Сповіщення сайту та CRM
                    </h2>
                    <p className="text-xs text-muted">
                      {unreadCount > 0
                        ? `${unreadCount} ${pluralUk(unreadCount, "непрочитане", "непрочитаних", "непрочитаних")}`
                        : "Усі сповіщення прочитані"}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={toggleSound}
                    title={soundEnabled ? "Вимкнути звук" : "Увімкнути звук"}
                    aria-label={
                      soundEnabled ? "Вимкнути звук" : "Увімкнути звук"
                    }
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-hover hover:text-ink cursor-pointer"
                  >
                    {soundEnabled ? (
                      <Volume2 size={16} />
                    ) : (
                      <VolumeX size={16} />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsOpen(false)}
                    aria-label="Закрити центр сповіщень"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-hover hover:text-ink cursor-pointer"
                  >
                    <X size={17} />
                  </button>
                </div>
              </div>

              {/* Фільтри та кнопка "Прочитати всі" */}
              <div className="border-b border-border px-4 py-2.5 space-y-2.5 bg-[#F6F8FC]/60">
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
                  {FILTER_TABS.map((tab) => {
                    const active = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveTab(tab.id)}
                        className={cn(
                          "shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition-colors cursor-pointer",
                          active
                            ? "bg-[#1338BE] text-white"
                            : "bg-white text-muted border border-border hover:text-ink"
                        )}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                {unreadCount > 0 && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={isMarkingAll}
                      onClick={() => markAllAsRead()}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1338BE] hover:underline disabled:opacity-50 cursor-pointer"
                    >
                      <CheckCheck size={14} />
                      <span>
                        {isMarkingAll
                          ? "Позначаємо..."
                          : "Позначити всі прочитаними"}
                      </span>
                    </button>
                  </div>
                )}
              </div>

              {/* Список сповіщень */}
              <div className="flex-1 overflow-y-auto p-3 space-y-2">
                {filteredItems.length === 0 ? (
                  <div className="flex h-full min-h-[260px] flex-col items-center justify-center text-center px-6">
                    <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F6F8FC] text-muted">
                      <Bell size={22} />
                    </span>
                    <p className="mt-3 text-sm font-bold text-ink">
                      Поки що тихо
                    </p>
                    <p className="mt-1 text-xs text-muted">
                      Нові замовлення, заявки на Trade-In та записи на ремонт із
                      сайту зʼявлятимуться тут миттєво.
                    </p>
                  </div>
                ) : (
                  <AnimatePresence mode="popLayout">
                    {filteredItems.map((item) => {
                      const meta = TYPE_META[item.typedType];
                      const Icon = meta.Icon;
                      const relTime = formatDistanceToNow(
                        new Date(item.created_at),
                        { addSuffix: true, locale: uk }
                      );

                      return (
                        <motion.button
                          key={item.id}
                          layout
                          type="button"
                          onClick={() => handleOpenItem(item)}
                          className={cn(
                            "w-full rounded-2xl border p-3 text-left transition-all cursor-pointer hover:border-[#1338BE]/30",
                            item.isRead
                              ? "border-border bg-white opacity-80 hover:opacity-100"
                              : "border-[#1338BE]/25 bg-[#F8FAFF] shadow-xs"
                          )}
                        >
                          <div className="flex items-start gap-3">
                            <span
                              className={cn(
                                "mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl",
                                meta.iconWrapClass
                              )}
                            >
                              <Icon size={17} />
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <span
                                  className={cn(
                                    "inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider",
                                    meta.badgeClass
                                  )}
                                >
                                  {meta.label}
                                </span>
                                <div className="flex items-center gap-1.5">
                                  <span className="text-[11px] text-muted">
                                    {relTime}
                                  </span>
                                  {!item.isRead && (
                                    <span
                                      className="h-2 w-2 rounded-full bg-[#1338BE]"
                                      aria-label="Непрочитане"
                                    />
                                  )}
                                </div>
                              </div>
                              <p className="mt-1 text-[13px] font-bold text-ink leading-snug">
                                {item.title}
                              </p>
                              <p className="mt-0.5 text-xs text-muted line-clamp-2">
                                {item.body}
                              </p>
                            </div>
                          </div>
                        </motion.button>
                      );
                    })}
                  </AnimatePresence>
                )}
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </StaffNotificationsContext.Provider>
  );
}

/**
 * Кнопка-дзвіночок для десктопного сайдбару та мобільної шапки.
 */
export function StaffNotificationBell({
  variant = "compact",
}: {
  variant?: "compact" | "sidebar";
}) {
  const { unreadCount, toggleDrawer } = useStaffNotificationsUI();

  if (variant === "sidebar") {
    return (
      <button
        type="button"
        onClick={toggleDrawer}
        className={cn(
          "btn-press group flex w-full items-center justify-between gap-2 rounded-[var(--radius-md)] px-3 py-2 text-[13px] font-semibold transition-all duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-accent",
          unreadCount > 0
            ? "bg-[#EEF3FF] text-[#1338BE] hover:bg-[#E1EAFF]"
            : "text-muted hover:bg-hover hover:text-ink"
        )}
      >
        <span className="flex items-center gap-2.5 min-w-0">
          <span className="relative flex w-4 shrink-0 items-center justify-center">
            <Bell size={17} />
            {unreadCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-[#93C901] ring-2 ring-[#EEF3FF]" />
            )}
          </span>
          <span className="truncate">Сповіщення</span>
        </span>
        {unreadCount > 0 && (
          <span className="inline-flex min-w-[20px] items-center justify-center rounded-full bg-[#1338BE] px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={toggleDrawer}
      aria-label={
        unreadCount > 0
          ? `Сповіщення (${unreadCount} непрочитаних)`
          : "Сповіщення"
      }
      className="btn-press relative inline-flex h-9 w-9 items-center justify-center rounded-full border border-border bg-white text-ink transition-colors hover:bg-hover cursor-pointer focus-visible:outline-2 focus-visible:outline-accent"
    >
      <Bell size={16} />
      {unreadCount > 0 && (
        <span className="absolute -top-1 -right-1 inline-flex min-w-[18px] h-[18px] items-center justify-center rounded-full bg-[#1338BE] px-1 text-[10px] font-bold text-white tabular-nums ring-2 ring-white">
          {unreadCount > 99 ? "99+" : unreadCount}
        </span>
      )}
    </button>
  );
}
