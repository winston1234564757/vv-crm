'use client';

import { useEffect, useId, useRef, type MouseEvent, type ReactNode } from 'react';
import { X } from 'lucide-react';
import ui from './ui.module.css';

type DrawerSheetProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
};

/**
 * Native modal <dialog> adapting to viewport:
 * - Mobile (<768px): Bottom Sheet
 * - Desktop (>=768px): Right SlideOver (460px)
 * Uses declarative `closedby="any"` with a Safari backdrop-click fallback.
 */
export function DrawerSheet({ open, onClose, title, subtitle, children }: DrawerSheetProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const closingProgrammaticallyRef = useRef(false);
  const headingId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      closingProgrammaticallyRef.current = false;
      dialog.showModal();
    } else if (!open && dialog.open) {
      closingProgrammaticallyRef.current = true;
      dialog.close();
    }
  }, [open]);

  function requestClose() {
    if (closingProgrammaticallyRef.current) return;
    closingProgrammaticallyRef.current = true;
    onClose();
  }

  function handleBackdropClick(event: MouseEvent<HTMLDialogElement>) {
    const dialog = ref.current;
    if (!dialog || event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    const inside =
      rect.top <= event.clientY &&
      event.clientY <= rect.top + rect.height &&
      rect.left <= event.clientX &&
      event.clientX <= rect.left + rect.width;
    if (!inside) {
      requestClose();
    }
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby={headingId}
      onClose={() => {
        if (closingProgrammaticallyRef.current) {
          closingProgrammaticallyRef.current = false;
          return;
        }
        onClose();
      }}
      onCancel={(event) => {
        event.preventDefault();
        requestClose();
      }}
      onClick={handleBackdropClick}
      className={ui.sheetDialog}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <header className={ui.sheetHeader}>
        <div className="min-w-0">
          <h2 id={headingId} className="truncate text-lg font-semibold tracking-[-0.02em]">
            {title}
          </h2>
          {subtitle && (
            <p className="mt-0.5 truncate text-xs text-[var(--life-text-muted)]">{subtitle}</p>
          )}
        </div>
        <button
          type="button"
          aria-label="Закрити панель"
          className={ui.sheetClose}
          onClick={requestClose}
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </header>
      <div className={ui.sheetBody}>{open ? children : null}</div>
    </dialog>
  );
}
