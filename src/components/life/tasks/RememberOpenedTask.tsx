'use client';

import { useEffect } from 'react';

export function previousTaskKey(profile: string) {
  return `life:previous-task:${profile}`;
}

export function RememberOpenedTask({ profile, taskId }: { profile: string; taskId: string }) {
  useEffect(() => {
    try { sessionStorage.setItem(previousTaskKey(profile), taskId); } catch { /* Storage is optional. */ }
  }, [profile, taskId]);
  return null;
}
