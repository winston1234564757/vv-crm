'use client';

import { useEffect, useRef, useSyncExternalStore } from 'react';

export interface LifeOsAndroidBridge {
  syncHealthNow?: () => void;
  openNativeControls?: () => void;
  logout?: () => void;
  versionName?: () => string;
}

export type AndroidHealthSyncedDetail = {
  ok: boolean;
  synced: number;
  message: string;
};

declare global {
  interface Window {
    LifeOsAndroid?: LifeOsAndroidBridge;
  }
}

const emptySubscribe = () => () => {};

export function getAndroidBridge(): LifeOsAndroidBridge | null {
  if (typeof window === 'undefined') return null;
  return window.LifeOsAndroid ?? null;
}

/** Hydration-safe hook that returns true only when running inside the Life OS Android APK WebView. */
export function useIsAndroidApp(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => typeof window !== 'undefined' && Boolean(window.LifeOsAndroid),
    () => false,
  );
}

/** Subscribes to native Android Health Connect sync completion events dispatched onto `window`. */
export function useAndroidHealthSynced(onSynced: (detail: AndroidHealthSyncedDetail) => void): void {
  const callbackRef = useRef(onSynced);
  useEffect(() => {
    callbackRef.current = onSynced;
  }, [onSynced]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<Partial<AndroidHealthSyncedDetail>>).detail;
      if (!detail || typeof detail !== 'object') return;
      const synced =
        typeof detail.synced === 'number' && Number.isFinite(detail.synced) && detail.synced >= 0
          ? Math.floor(detail.synced)
          : 0;
      callbackRef.current({
        ok: Boolean(detail.ok),
        synced,
        message: typeof detail.message === 'string' ? detail.message : '',
      });
    };
    window.addEventListener('life-os-health-synced', handler);
    return () => window.removeEventListener('life-os-health-synced', handler);
  }, []);
}
