import ui from './ui.module.css';

type SparkBarProps = {
  value: number;
  label?: string;
  onDark?: boolean;
  showPercent?: boolean;
};

export function SparkBar({ value, label, onDark = false, showPercent = false }: SparkBarProps) {
  const clamped = Math.min(100, Math.max(0, Math.round(value)));
  return (
    <div className="w-full space-y-1">
      {(label || showPercent) && (
        <div
          className={`flex items-center justify-between gap-2 text-xs font-medium ${
            onDark ? 'text-white/85' : 'text-[var(--life-text-muted)]'
          }`}
        >
          <span>{label}</span>
          {showPercent && <span className="tabular-nums font-semibold">{clamped}%</span>}
        </div>
      )}
      <div
        className={ui.sparkTrack}
        data-on-dark={onDark ? 'true' : undefined}
        role="progressbar"
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label ?? 'Прогрес'}
      >
        <div className={ui.sparkFill} style={{ width: `${clamped}%` }} />
      </div>
    </div>
  );
}
