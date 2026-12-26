"use client";

import { MarketIcon } from "@/components/shop/MarketIcon";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { IconCheck, IconChevronDown, IconClose } from "@/components/icons";
import { cn } from "@/lib/utils/cn";

export interface CustomSelectOption {
  value: string;
  label: string;
  count?: number;
}

interface ShopDropdownSelectProps {
  label?: string;
  placeholder: string;
  value: string;
  options: CustomSelectOption[];
  onChange: (nextValue: string) => void;
  searchable?: boolean;
  searchPlaceholder?: string;
  allowClear?: boolean;
  className?: string;
  ariaLabel?: string;
}

/**
 * Фірмовий кастомний селектор МобіМаркет (замість системного нативного <select>).
 * Підтримує пошук усередині випадаючого списку, швидке скидання,
 * підсвітку активного стану Electric Cobalt (#1338BE) + Cyber Lime (#93C901) та клавіатурну навігацію.
 */
export function ShopDropdownSelect({
  label,
  placeholder,
  value,
  options,
  onChange,
  searchable = false,
  searchPlaceholder = "Пошук...",
  allowClear = true,
  className,
  ariaLabel,
}: ShopDropdownSelectProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const labelId = useId();

  const selectedOption = useMemo(
    () => options.find((o) => o.value === value) ?? null,
    [options, value],
  );

  const showSearch = searchable || options.length > 7;

  const filteredOptions = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => o.label.toLowerCase().includes(q));
  }, [options, search]);

  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setSearch("");
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        setSearch("");
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  useEffect(() => {
    if (open && showSearch) {
      const id = requestAnimationFrame(() => {
        searchInputRef.current?.focus();
      });
      return () => cancelAnimationFrame(id);
    }
  }, [open, showSearch]);

  const isSelected = value !== "" && selectedOption !== null;

  return (
    <div ref={containerRef} className={cn("relative", className)}>
      {label && (
        <label
          id={labelId}
          className="mb-1.5 block text-[12px] font-semibold text-[#475569]"
        >
          {label}
        </label>
      )}

      <div className="relative flex items-center">
        <button
          type="button"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-labelledby={label ? labelId : undefined}
          aria-label={ariaLabel ?? label ?? placeholder}
          onClick={() => {
            setOpen((prev) => {
              if (prev) setSearch("");
              return !prev;
            });
          }}
          className={cn(
            "flex h-11 min-w-0 w-full items-center justify-between gap-2 rounded-xl border px-3 text-left text-[13px] font-semibold transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1338BE] focus-visible:outline-offset-2",
            isSelected
              ? "border-[#1338BE] bg-[#EEF3FF] text-[#1338BE] shadow-2xs"
              : open
                ? "border-[#1338BE] bg-white text-[#0B1220] ring-2 ring-[#1338BE]/15"
                : "border-[#DDE4F0] bg-white text-[#0B1220] hover:border-[#1338BE]/50 hover:bg-[#F6F8FC]",
            isSelected && allowClear && "pr-14",
          )}
        >
          <span className="truncate">
            {selectedOption ? selectedOption.label : placeholder}
          </span>
          <IconChevronDown
            size={14}
            className={cn(
              "shrink-0 transition-transform duration-200",
              isSelected ? "text-[#1338BE]" : "text-[#64748B]",
              open && "rotate-180",
            )}
          />
        </button>

        {isSelected && allowClear && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onChange("");
              setOpen(false);
              setSearch("");
            }}
            aria-label={`Очистити ${label ?? placeholder}`}
            className="absolute right-7 inline-flex h-6 w-6 items-center justify-center rounded-full text-[#1338BE] transition-colors hover:bg-[#1338BE]/15 after:absolute after:-inset-2 after:content-[''] cursor-pointer"
          >
            <IconClose size={12} />
          </button>
        )}
      </div>

      {open && (
        <div
          role="listbox"
          aria-label={ariaLabel ?? label ?? placeholder}
          className="absolute left-0 right-0 top-[calc(100%+6px)] z-50 min-w-0 md:min-w-[210px] overflow-hidden rounded-2xl border border-[#DDE4F0] bg-white p-1.5 shadow-[0_18px_40px_-10px_rgba(11,29,107,0.22)] animate-in fade-in zoom-in-95 duration-150"
        >
          {showSearch && (
            <div className="relative mb-1.5 px-1 pt-0.5">
              <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-[#64748B]">
                <MarketIcon name="search" size={13} />
              </span>
              <input
                ref={searchInputRef}
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={searchPlaceholder}
                className="h-10 w-full rounded-xl border border-[#DDE4F0] bg-[#F6F8FC] pl-8 pr-3 text-base text-[#0B1220] placeholder:text-[#64748B] outline-none focus:border-[#1338BE] focus:bg-white sm:h-9 sm:text-[13px]"
              />
            </div>
          )}

          <div className="max-h-60 overflow-y-auto overscroll-contain space-y-0.5 pr-0.5">
            {allowClear && (
              <button
                type="button"
                role="option"
                aria-selected={value === ""}
                onClick={() => {
                  onChange("");
                  setOpen(false);
                  setSearch("");
                }}
                className={cn(
                  "flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-[13px] font-medium transition-colors cursor-pointer",
                  value === ""
                    ? "bg-[#EEF3FF] font-bold text-[#1338BE]"
                    : "text-[#475569] hover:bg-[#F6F8FC] hover:text-[#0B1220]",
                )}
              >
                <span className="truncate">{placeholder}</span>
                {value === "" && (
                  <span className="text-[#1338BE]">
                    <IconCheck size={14} />
                  </span>
                )}
              </button>
            )}

            {filteredOptions.length === 0 ? (
              <p className="py-4 text-center text-xs text-[#64748B]">
                Нічого не знайдено
              </p>
            ) : (
              filteredOptions.map((opt) => {
                const active = opt.value === value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    aria-selected={active}
                    onClick={() => {
                      onChange(opt.value);
                      setOpen(false);
                      setSearch("");
                    }}
                    className={cn(
                      "flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-[13px] transition-colors cursor-pointer",
                      active
                        ? "bg-[#1338BE] font-bold text-white shadow-2xs"
                        : "font-medium text-[#0B1220] hover:bg-[#EEF3FF] hover:text-[#1338BE]",
                    )}
                  >
                    <span className="truncate">{opt.label}</span>
                    <span className="flex shrink-0 items-center gap-1.5">
                      {typeof opt.count === "number" && (
                        <span
                          className={cn(
                            "rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums",
                            active
                              ? "bg-white/20 text-white"
                              : "bg-[#F6F8FC] text-[#64748B]",
                          )}
                        >
                          {opt.count}
                        </span>
                      )}
                      {active && (
                        <span className="text-[#93C901]">
                          <IconCheck size={14} />
                        </span>
                      )}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

interface ShopPillGroupProps {
  label: string;
  value: string;
  options: CustomSelectOption[];
  onChange: (nextValue: string) => void;
  allLabel?: string;
  className?: string;
}

/**
 * Група тактильних пігулок для швидкого вибору характеристик
 * (Вхід, Вихід, Кількість портів, Потужність W, Ємність mAh, Довжина кабелю).
 */
export function ShopPillGroup({
  label,
  value,
  options,
  onChange,
  allLabel,
  className,
}: ShopPillGroupProps) {
  if (options.length === 0) return null;

  return (
    <div className={cn("space-y-1.5", className)}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[#475569]">
          {label}
        </span>
        {value !== "" && (
          <button
            type="button"
            onClick={() => onChange("")}
            className="text-[11px] font-semibold text-[#1338BE] hover:underline cursor-pointer"
          >
            Скинути
          </button>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {allLabel && (
          <button
            type="button"
            onClick={() => onChange("")}
            className={cn(
              "btn-press inline-flex h-8.5 items-center gap-1 rounded-full border px-3 text-[13px] font-semibold transition-all cursor-pointer",
              value === ""
                ? "border-[#1338BE] bg-[#1338BE] text-white shadow-2xs"
                : "border-[#DDE4F0] bg-white text-[#475569] hover:border-[#1338BE]/40 hover:bg-[#EEF3FF] hover:text-[#0B1220]",
            )}
          >
            {allLabel}
          </button>
        )}
        {options.map((opt) => {
          const active = value === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(active ? "" : opt.value)}
              className={cn(
                "btn-press inline-flex h-8.5 items-center gap-1.5 rounded-full border px-3 text-[13px] font-semibold transition-all cursor-pointer whitespace-nowrap",
                active
                  ? "border-[#1338BE] bg-[#1338BE] text-white shadow-2xs"
                  : "border-[#DDE4F0] bg-white text-[#0B1220] hover:border-[#1338BE]/50 hover:bg-[#EEF3FF] hover:text-[#1338BE]",
              )}
            >
              <span>{opt.label}</span>
              {typeof opt.count === "number" && (
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0.2 text-[10px] font-bold tabular-nums",
                    active
                      ? "bg-[#93C901] text-[#0B1220]"
                      : "bg-[#F6F8FC] text-[#64748B]",
                  )}
                >
                  {opt.count}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
