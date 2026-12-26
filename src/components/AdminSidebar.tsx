"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import { clearDesktopSessionCookie } from "@/lib/utils/desktop-session";
import { IconLogout, IconChevron, IconEye } from "./icons";
import { StaffNotificationBell } from "@/components/notifications/StaffNotificationsProvider";
import { MobiMarketLogo } from "@/components/shop/MobiMarketLogo";
import { cn } from "@/lib/utils/cn";
import {
  visibleGroups,
  isItemActive,
  getActiveGroup,
  type NavGroup,
} from "@/lib/nav-config";
import type { UserRole } from "@/lib/roles";

const roleLabels: Record<string, string> = {
  owner: "Власник",
  manager: "Менеджер",
  sales: "Продавець",
  technician: "Технік",
};

export default function AdminSidebar({ role }: { role: UserRole | null }) {
  const pathname = usePathname();
  const router = useRouter();
  const [userEmail, setUserEmail] = useState("vlasnyk@vv-crm.com");

  const userRole = role ? roleLabels[role] ?? role : "—";

  const activeGroup = getActiveGroup(pathname);
  const [openId, setOpenId] = useState<string | null>(activeGroup?.id ?? null);

  // Keep the active group expanded as the user navigates.
  useEffect(() => {
    if (activeGroup && !activeGroup.standalone) setOpenId(activeGroup.id);
  }, [activeGroup]);

  // Роль приходить пропом із серверного layout. Підтягуємо пошту поточного користувача.
  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user?.email) setUserEmail(user.email);
    });
  }, []);

  async function handleLogout() {
    clearDesktopSessionCookie();
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  const groups = visibleGroups(role);

  function handleGroupClick(group: NavGroup) {
    setOpenId(group.id);
    router.push(group.items[0].href);
  }

  const SidebarContent = () => (
    <>
      <div className="flex h-14 items-center justify-between gap-2 border-b border-border px-3.5">
        <Link href="/admin" className="inline-flex items-center min-w-0 transition-opacity hover:opacity-90">
          <MobiMarketLogo size="sm" showDescriptor />
        </Link>
        <span className="shrink-0 rounded-full bg-[#EEF3FF] px-1.5 py-0.5 font-display text-[9px] font-bold uppercase tracking-wider text-[#1338BE]">
          CRM
        </span>
      </div>

      <div className="px-2.5 pt-2.5">
        <StaffNotificationBell variant="sidebar" />
      </div>

      <nav className="flex-1 space-y-1 px-2.5 pt-2 overflow-y-auto">
        {groups.map((group) => {
          const isActiveGroup = activeGroup?.id === group.id;

          // Standalone groups (Dashboard, Settings, Store launch) — a single link.
          if (group.standalone) {
            const item = group.items[0];
            const Icon = item.icon;
            const active = isItemActive(pathname, item.href);
            return (
              <Link
                key={group.id}
                href={item.href}
                className={cn(
                  "group flex items-center gap-2.5 rounded-[var(--radius-md)] px-3 py-2 text-[13px] font-semibold transition-all duration-150 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2",
                  active
                    ? "bg-[#1338BE] text-white shadow-[0_6px_18px_-6px_rgba(19,56,190,0.45)]"
                    : "text-muted hover:bg-hover hover:text-ink",
                )}
              >
                <span
                  className={cn(
                    "flex w-4 shrink-0 items-center justify-center",
                    active ? "text-[#93C901]" : "text-current",
                  )}
                >
                  <Icon size={17} />
                </span>
                <span className="flex-1 truncate">{group.label}</span>
                {active && (
                  <span className="h-1.5 w-1.5 rounded-full bg-[#93C901]" aria-hidden="true" />
                )}
              </Link>
            );
          }

          // Grouped section — header toggles expansion + navigates to first item.
          const GroupIcon = group.icon;
          const open = openId === group.id;
          return (
            <div key={group.id}>
              <button
                type="button"
                onClick={() => handleGroupClick(group)}
                aria-expanded={open}
                className={cn(
                  "group flex w-full items-center gap-2.5 rounded-[var(--radius-md)] px-3 py-2 text-[13px] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2 cursor-pointer",
                  isActiveGroup
                    ? "bg-[#EEF3FF] text-[#1338BE] font-bold"
                    : "text-muted hover:bg-hover hover:text-ink font-medium",
                )}
              >
                <span
                  className={cn(
                    "flex w-4 shrink-0 items-center justify-center",
                    isActiveGroup ? "text-[#1338BE]" : "text-current",
                  )}
                >
                  <GroupIcon size={17} />
                </span>
                <span className="flex-1 text-left truncate">{group.label}</span>
                <IconChevron
                  size={13}
                  className={cn(
                    "shrink-0 text-faint transition-transform duration-200",
                    open ? "rotate-90 text-[#1338BE]" : "",
                  )}
                />
              </button>

              {open && (
                <div className="mt-0.5 space-y-0.5 pb-1">
                  {group.items.map((item) => {
                    const active = isItemActive(pathname, item.href);
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        className={cn(
                          "flex items-center justify-between gap-2 rounded-[var(--radius-md)] py-1.5 pl-9 pr-3 text-xs transition-all duration-150 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2",
                          active
                            ? "bg-[#1338BE] font-semibold text-white shadow-xs"
                            : "text-muted hover:bg-hover hover:text-ink",
                        )}
                      >
                        <span className="truncate">{item.label}</span>
                        {active && (
                          <span className="h-1.5 w-1.5 rounded-full bg-[#93C901]" aria-hidden="true" />
                        )}
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      <div className="px-3 pb-3">
        <Link
          href="/shop"
          target="_blank"
          rel="noopener noreferrer"
          className="btn-press group flex w-full items-center justify-between gap-2 rounded-full bg-[#0B1D6B] py-1.5 pl-4 pr-1.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#1338BE] focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
        >
          <span className="flex items-center gap-2">
            <span className="inline-flex text-[#93C901]"><IconEye size={15} /></span>
            <span>Онлайн-вітрина</span>
          </span>
          <span
            aria-hidden="true"
            className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[#93C901] text-xs font-bold text-[#0B1220] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
          >
            ↗
          </span>
        </Link>
      </div>

      <div className="border-t border-border bg-[#F6F8FC]/60 px-5 py-3.5">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0B1D6B] text-xs font-bold text-[#93C901] capitalize shadow-xs">
            {userRole[0] ?? "А"}
          </span>
          <div className="min-w-0">
            <p className="text-sm font-bold text-ink">{userRole}</p>
            <p className="truncate text-xs text-muted max-w-[160px]" title={userEmail}>{userEmail}</p>
          </div>
        </div>
        <button
          onClick={handleLogout}
          className="btn-press mt-3 flex w-full cursor-pointer items-center gap-2 rounded-[var(--radius-md)] px-3 py-2 text-xs font-semibold text-muted transition-colors hover:bg-danger-subtle hover:text-danger"
        >
          <IconLogout /> Вийти з акаунту
        </button>
      </div>
    </>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="hidden md:flex shrink-0 inset-y-0 left-0 z-40 w-56 flex-col bg-sidebar border-r border-border shadow-[2px_0_16px_-6px_rgba(11,29,107,0.05)]">
        {SidebarContent()}
      </aside>

      {/* Mobile: sticky top bar */}
      <div className="md:hidden fixed top-0 left-0 right-0 z-50 flex h-14 items-center justify-between border-b border-[#0B1220]/8 bg-white/90 px-4 backdrop-blur-xl">
        <Link href="/admin" className="flex items-center gap-2">
          <MobiMarketLogo size="sm" />
          <span className="rounded-full bg-[#EEF3FF] px-2 py-0.5 font-display text-[10px] font-bold uppercase tracking-wider text-[#1338BE]">
            CRM
          </span>
        </Link>
        <div className="flex items-center gap-2">
          <StaffNotificationBell variant="compact" />
          <Link
            href="/shop"
            target="_blank"
            rel="noopener noreferrer"
            className="btn-press inline-flex items-center gap-1.5 rounded-full bg-[#0B1D6B] py-1 pl-3 pr-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#1338BE]"
          >
            <span className="inline-flex text-[#93C901]"><IconEye size={13} /></span>
            <span>Вітрина</span>
            <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#93C901] text-[10px] font-bold text-[#0B1220]">
              ↗
            </span>
          </Link>
        </div>
      </div>
    </>
  );
}
