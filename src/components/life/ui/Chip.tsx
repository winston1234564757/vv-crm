import type { ReactNode } from 'react';
import ui from './ui.module.css';

export type ChipTone = 'default' | 'accent' | 'positive' | 'warning' | 'danger' | 'muted';

type ChipProps = {
  children: ReactNode;
  tone?: ChipTone;
  active?: boolean;
  onClick?: () => void;
  disabled?: boolean;
  className?: string;
  title?: string;
};

export function Chip({
  children,
  tone = 'default',
  active = false,
  onClick,
  disabled = false,
  className = '',
  title,
}: ChipProps) {
  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        title={title}
        aria-pressed={active}
        data-tone={tone}
        data-active={active ? 'true' : undefined}
        className={`${ui.chip} ${className}`}
      >
        {children}
      </button>
    );
  }
  return (
    <span
      title={title}
      data-tone={tone}
      data-active={active ? 'true' : undefined}
      className={`${ui.chip} ${className}`}
    >
      {children}
    </span>
  );
}
