'use client';

import { useSyncExternalStore } from 'react';

function subscribe(listener: () => void) {
  window.addEventListener('online', listener);
  window.addEventListener('offline', listener);
  return () => {
    window.removeEventListener('online', listener);
    window.removeEventListener('offline', listener);
  };
}

function isOnline() {
  return navigator.onLine;
}

export function LifeOnlineGate({ children }: { children: React.ReactNode }) {
  const online = useSyncExternalStore(subscribe, isOnline, () => true);

  return (
    <>
      <div className={online ? 'contents' : undefined} hidden={!online} inert={!online}>{children}</div>
        <main hidden={online} className="mx-auto max-w-lg px-6 py-20 text-center" aria-live="polite">
          <h1 className="text-2xl font-semibold">Немає інтернету</h1>
          <p className="mt-2">Після підключення повернешся до відкритого екрана.</p>
          <div id="life-offline-inbox" />
        </main>
    </>
  );
}
