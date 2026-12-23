'use client';

import { useEffect } from 'react';

export function LifePwaRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') return;
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker
      // The SW script lives at /life/sw.js, so its max allowed scope is /life/ (not /life).
      .register('/life/sw.js', { scope: '/life/' })
      .catch((error) => console.error('[life-pwa] service worker registration failed', error));
  }, []);
  return null;
}
