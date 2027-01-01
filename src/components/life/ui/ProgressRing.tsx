type ProgressRingProps = {
  value: number;
  size?: number;
  strokeWidth?: number;
  accentColor?: string;
  trackColor?: string;
  textColor?: string;
  label?: string;
};

export function ProgressRing({
  value,
  size = 52,
  strokeWidth = 5,
  accentColor = 'currentColor',
  trackColor = 'oklch(1 0 0 / 0.22)',
  textColor = 'currentColor',
  label,
}: ProgressRingProps) {
  const clamped = Math.min(100, Math.max(0, Math.round(value)));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (clamped / 100) * circumference;

  return (
    <div
      className="relative inline-grid shrink-0 place-items-center"
      style={{ width: size, height: size, color: textColor }}
      role="progressbar"
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label ?? `Прогрес ${clamped}%`}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={trackColor}
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={accentColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          style={{ transition: 'stroke-dashoffset 420ms cubic-bezier(0.16, 1, 0.3, 1)' }}
        />
      </svg>
      <span
        className="absolute font-bold tabular-nums leading-none"
        style={{ fontSize: size >= 64 ? '0.9375rem' : '0.75rem' }}
      >
        {clamped}%
      </span>
    </div>
  );
}
