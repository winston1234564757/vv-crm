import { useId } from "react";
import { cn } from "@/lib/utils/cn";

interface MobiMarketLogoProps {
  /** Whether to show wordmark "МобіМаркет" next to the emblem */
  showWordmark?: boolean;
  /** Whether to show "техніка • аксесуари • ремонт" subtitle */
  showDescriptor?: boolean;
  /** Light text variant for dark cobalt footer / inverse panels */
  tone?: "light" | "dark";
  /** Size preset */
  size?: "sm" | "md" | "lg";
  className?: string;
}

const SIZE_MAP = {
  sm: { box: "h-8 w-10", word: "text-[15px]", desc: "text-[10px]" },
  md: { box: "h-9 w-12", word: "text-[17px]", desc: "text-[10.5px]" },
  lg: { box: "h-11 w-14", word: "text-xl", desc: "text-xs" },
} as const;

export function MobiMarketLogo({
  showWordmark = true,
  showDescriptor = false,
  tone = "light",
  size = "md",
  className,
}: MobiMarketLogoProps) {
  const gradId = useId();
  const s = SIZE_MAP[size];

  return (
    <span className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      {/* Strict MM Emblem: rounded rect with #93C901 -> #1338BE gradient stroke & pure white interior */}
      <svg
        viewBox="0 0 64 44"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={cn(s.box, "shrink-0")}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="22" x2="64" y2="22" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#93C901" />
            <stop offset="100%" stopColor="#1338BE" />
          </linearGradient>
        </defs>
        <rect
          x="1.5"
          y="1.5"
          width="61"
          height="41"
          rx="10"
          fill="#FFFFFF"
          stroke={`url(#${gradId})`}
          strokeWidth="2.5"
        />
        {/* Left M — Electric Lime (#93C901) */}
        <path
          d="M11 32V12H16.2L21.5 22.8L26.8 12H32V32H27.4V19.7L23 28.4H20L15.6 19.7V32H11Z"
          fill="#93C901"
        />
        {/* Right M — Cobalt Blue (#1338BE) */}
        <path
          d="M32 32V12H37.2L42.5 22.8L47.8 12H53V32H48.4V19.7L44 28.4H41L36.6 19.7V32H32Z"
          fill="#1338BE"
        />
      </svg>

      {showWordmark ? (
        <span className="flex flex-col leading-none">
          <span
            className={cn(
              "font-display font-bold tracking-tight",
              s.word,
              tone === "dark" ? "text-white" : "text-[#0B1220]",
            )}
          >
            МобіМаркет
          </span>
          {showDescriptor ? (
            <span
              className={cn(
                "mt-1 font-medium tracking-wide",
                s.desc,
                tone === "dark" ? "text-white/75" : "text-[#475569]",
              )}
            >
              техніка <span className="text-[#93C901]">•</span> аксесуари{" "}
              <span className="text-[#93C901]">•</span> ремонт
            </span>
          ) : null}
        </span>
      ) : null}
    </span>
  );
}
