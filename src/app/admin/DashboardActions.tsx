"use client";

import { AddSaleButton } from "./AddSaleButton";
import { AddRepairButton } from "./repairs/AddRepairButton";
import { AddOrderButton } from "./AddOrderButton";
import { IconBox, IconCash, IconPlus, IconRepair } from "@/components/icons";

/**
 * Три головні робочі клавіші майстерні (Новий продаж · Прийняти в ремонт · Замовлення).
 */
export function DashboardActions() {
  return (
    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
      {/* 1. НОВИЙ ПРОДАЖ (POS) */}
      <AddSaleButton
        className="btn-press group flex items-center justify-between gap-2.5 rounded-[var(--radius-lg)] border border-[#1338BE] bg-[#1338BE] px-3.5 py-2.5 text-left text-white shadow-[0_8px_20px_-8px_rgba(19,56,190,0.45)] transition-all duration-150 hover:bg-[#0B5FFF] active:bg-[#0B1D6B] focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-[var(--radius-sm)] bg-white/15 text-[#93C901] transition-transform duration-150 group-hover:scale-105">
            <IconCash size={17} />
          </span>
          <div className="min-w-0">
            <span className="block text-sm font-bold leading-tight tracking-tight text-white whitespace-nowrap">
              Новий продаж
            </span>
            <span className="mt-0.5 block truncate text-[11px] text-white/80">
              Каса · товари, техніка, послуги
            </span>
          </div>
        </div>

        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#93C901] px-2.5 py-0.5 text-[11px] font-bold text-[#0B1220] shadow-xs">
          <IconPlus size={12} />
          POS
        </span>
      </AddSaleButton>

      {/* 2. ПРИЙНЯТИ В РЕМОНТ */}
      <AddRepairButton
        renderTrigger={(open) => (
          <button
            type="button"
            onClick={open}
            className="btn-press group flex w-full items-center justify-between gap-2.5 rounded-[var(--radius-lg)] border border-border bg-surface px-3.5 py-2.5 text-left shadow-xs transition-all duration-150 hover:border-[#1338BE] hover:bg-[#EEF3FF]/50 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2 cursor-pointer"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-[var(--radius-sm)] bg-[#0B1D6B] text-[#93C901] transition-transform duration-150 group-hover:scale-105">
                <IconRepair size={17} />
              </span>
              <div className="min-w-0">
                <span className="block text-sm font-bold leading-tight tracking-tight text-ink whitespace-nowrap">
                  Прийняти в ремонт
                </span>
                <span className="mt-0.5 block truncate text-[11px] text-muted">
                  Оформити пристрій · квитанція
                </span>
              </div>
            </div>

            <span className="flex size-7 shrink-0 items-center justify-center rounded-full border border-border bg-[#EEF3FF] text-[#1338BE] transition-colors group-hover:border-[#1338BE] group-hover:bg-[#1338BE] group-hover:text-white">
              <IconPlus size={14} />
            </span>
          </button>
        )}
      />

      {/* 3. ЗАМОВЛЕННЯ ПІД КЛІЄНТА */}
      <AddOrderButton
        renderTrigger={(open) => (
          <button
            type="button"
            onClick={open}
            className="btn-press group flex w-full items-center justify-between gap-2.5 rounded-[var(--radius-lg)] border border-border bg-surface px-3.5 py-2.5 text-left shadow-xs transition-all duration-150 hover:border-[#1338BE] hover:bg-[#EEF3FF]/50 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2 cursor-pointer"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-[var(--radius-sm)] bg-[#F1F8DC] text-[#0B1220] ring-1 ring-[#93C901]/35 transition-transform duration-150 group-hover:scale-105">
                <IconBox size={16} />
              </span>
              <div className="min-w-0">
                <span className="block text-sm font-bold leading-tight tracking-tight text-ink whitespace-nowrap">
                  Нове замовлення
                </span>
                <span className="mt-0.5 block truncate text-[11px] text-muted">
                  Деталь або пристрій під клієнта
                </span>
              </div>
            </div>

            <span className="flex size-7 shrink-0 items-center justify-center rounded-full border border-border bg-[#EEF3FF] text-[#1338BE] transition-colors group-hover:border-[#1338BE] group-hover:bg-[#1338BE] group-hover:text-white">
              <IconPlus size={14} />
            </span>
          </button>
        )}
      />
    </div>
  );
}
