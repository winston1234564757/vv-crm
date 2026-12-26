// On a 24-unit grid the angular cap and rising cuts echo the two Ms in the wordmark.
// Meaning stays in the outline when the accent is hidden by forced colors.
export const marketDrawings = {
  home: ["M2 10 11 3Q12 2 13 3L22 10M4 9V20Q4 21 5 21H19Q20 21 20 20V9", "M7 17 9 11H11L12 13 14 11H16L17 17H14.6L14 14 12 16 10.5 14 9.5 17Z"],
  catalog: ["M3 6 6 3H10V10H3ZM3 14H10V21H3ZM14 14H21V21H14Z","M14 6 17 3H21V10H14Z"],
  repair: ["M20.7 8.3A6.1 6.1 0 0 1 13 14L6.5 20.5A2.45 2.45 0 0 1 3 17L9.6 10.5A6.1 6.1 0 0 1 15.7 3L12.8 6 13.5 9.6 17 10.2 20.7 6.5Z","M3.3 18.9 6.5 15.7 8 17.2 5 20.2Z"],
  heart: ["M12 21 3.9 13Q-.5 7.9 4.7 4.3Q8 2.1 12 6.4Q15.9 2.1 19.3 4.3Q24.4 8 20 13Z","M15 8 17.4 6.2 19.1 7.8 16.3 10.4Z"],
  bag: ["M3 10 6 7H20L21 19Q21 21 19 21H5Q3 21 3 19ZM8 9V6A4 4 0 0 1 16 6V9","M7 18 9 12H11L12 14 14 12H16L17 18H14.6L14 15 12 17 10.5 15 9.5 18Z"],
  trade: ["M3 10V8Q3 6 5 6H19M16 2 20 6 16 10M21 14V16Q21 18 19 18H5M8 22 4 18 8 14","M9 14 13 10H16L12 14Z"],
  cash: ["M2 8 5 5H22V16L19 19H2ZM5.5 12H6M18 12H18.5","M8.6 12A3.4 3.4 0 1 0 15.4 12A3.4 3.4 0 1 0 8.6 12Z"],
  accessory: ["M3 15V12A9 9 0 0 1 21 12V15M3 14 5 12H8V21H5Q3 21 3 19ZM21 14 19 12H16V21H19Q21 21 21 19Z","M5 9A7.4 7.4 0 0 1 19 9L16 8.5A5.2 5.2 0 0 0 8 8.5Z"],
  care: ["M3.5 6 12 2 20.5 6V11Q20.5 18 12 22 3.5 18 3.5 11Z","M6.8 12 8.6 10.3 11 12.7 15.7 8 17.4 9.7 11 16Z"],
  diag: ["M2 13H5.5L9 5 13 19 16.5 11 18 13H22","M15 7 18 4H22L19 7Z"],
  call: ["M4 3H8L10 8 7.5 10.5Q9.5 14 13.5 16.5L16 14 21 16V20L19 22Q5 19 2 5Z","M14 3H21V10H18.6V7L15 10.6 13.4 9 17 5.4H14Z"],
  search: ["M17.5 10A7.4 7.4 0 1 1 2.7 10 7.4 7.4 0 1 1 17.5 10ZM15.5 15.5 21 21","M6 11Q6 6 11 6L10 8.4Q8.4 8.6 8.4 10Z"],
  menu: ["M3 6H21M3 12H13M3 18H21","M15 13.5 18 10.5H22L19 13.5Z"],
  phone: ["M5 5 8 2H17Q19 2 19 4V20Q19 22 17 22H7Q5 22 5 20ZM10 18.5H14","M8 10 12 6H15L11 10Z"],
  laptop: ["M4 17V7L7 4H19Q20 4 20 5V17M2 17H22L20 20H4Z","M8 13 13 8H16L11 13Z"],
  printer: ["M6 8V3H18V8M6 18H2V10L4 8H20L22 10V18H18M6 14H18V22H6ZM9 18H15","M15 12 17 10H20L18 12Z"],
  tablet: ["M3 5 6 2H19Q21 2 21 4V20Q21 22 19 22H5Q3 22 3 20ZM11 19H13","M7 13 13 7H17L11 13Z"],
  battery: ["M2 9 5 6H18Q19 6 19 7V17Q19 18 18 18H3Q2 18 2 17ZM22 10V14","M5 15V11L7 9H10L8 15ZM10 15 12 9H15L13 15Z"],
  courier: ["M12 22C10 20 4 14.5 4 10A8 8 0 1 1 20 10C20 14.5 14 20 12 22Z","M6.7 13 8.9 7H11L12 9 13 7H15.1L17.3 13H14.6L13.8 10.6 12 13 10.2 10.6 9.4 13Z"],
  delivery: ["M2 15V7L5 4H14V16H9M14 8H18L22 13V17H20M14 17H15M9 18A2.5 2.5 0 1 1 4 18 2.5 2.5 0 1 1 9 18ZM20 18A2.5 2.5 0 1 1 15 18 2.5 2.5 0 1 1 20 18Z","M4 12 8 8H12L8 12Z"],
  pickup: ["M3 10 5 4H19L21 10Q19 14 15 11 12 14 9 11 5 14 3 10ZM5 13V21H19V13M9 21V16H13V21","M7 9 9 6H13L11 9Z"],
  share: ["M4 12V19Q4 21 6 21H18Q20 21 20 19V12M12 15V3M7 8 12 3 17 8","M7 18 9 16H17L15 18Z"],
  zoom: ["M17.5 10A7.4 7.4 0 1 1 2.7 10 7.4 7.4 0 1 1 17.5 10ZM15.5 15.5 21 21","M9 6.5H11V9H13.5V11H11V13.5H9V11H6.5V9H9Z"],
  offer: ["M3 6 6 3H14L22 11 11 22 3 14ZM7 7H8V8H7Z","M8 15 15 8 17 10 10 17Z"],
  report: ["M4 6 8 2H19V22H4ZM8 14H15M8 18H12","M7 8 9 6 11 8 15 4 17 6 11 12Z"],
} as const;

export type MarketSymbol = keyof typeof marketDrawings;

export function deviceSymbol(type: string): MarketSymbol {
  return type === "laptop" || type === "tablet" || type === "printer" ? type : "phone";
}

export function MarketIcon({ name, size = 24, filled, className }: {
  name: MarketSymbol;
  size?: number;
  filled?: boolean;
  className?: string;
}) {
  const [outline, accent] = marketDrawings[name];
  return (
    <svg aria-hidden="true" focusable="false" width={size} height={size} viewBox="0 0 24 24"
      className={className} data-mm-icon={name}>
      <path d={outline} stroke="currentColor" strokeWidth="1.85" strokeLinecap="round"
        strokeLinejoin="round" fill={filled ? "currentColor" : "none"} />
      <path d={accent} fill="var(--mm-icon-accent, #93c901)" />
    </svg>
  );
}
