import type { ReactNode } from 'react';
import rhythm from '@/components/life/rhythm.module.css';

export function DeferredTasks({ count, children }: { count: number; children: ReactNode }) {
  if (!count) return null;
  return (
    <details className="mt-3">
      <summary className={rhythm.action} data-variant="quiet">
        Розібрати пізніше · {count}
      </summary>
      <div className="mt-3">{children}</div>
    </details>
  );
}
