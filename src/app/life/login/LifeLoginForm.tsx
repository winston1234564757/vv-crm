'use client';

import { useActionState } from 'react';
import rhythm from '@/components/life/rhythm.module.css';
import { loginLifeAction, type LoginState } from './actions';

export function LifeLoginForm({ initialError }: { initialError?: string }) {
  const [state, formAction, pending] = useActionState<LoginState, FormData>(loginLifeAction, {
    error: initialError,
  });
  return (
    <form action={formAction} className="mt-6 space-y-4">
      <label className="block text-sm font-medium">
        Email
        <input
          name="email"
          type="email"
          autoComplete="username"
          required
          className={`${rhythm.field} mt-1`}
        />
      </label>
      <label className="block text-sm font-medium">
        Пароль
        <input
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className={`${rhythm.field} mt-1`}
        />
      </label>
      {state.error ? (
        <p role="alert" className={rhythm.notice} data-tone="error">
          {state.error}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        className={`${rhythm.action} w-full`}
      >
        {pending ? 'Входимо…' : 'Увійти'}
      </button>
      <p className={`${rhythm.muted} text-xs`}>Реєстрація відсутня: доступ лише для налаштованого акаунта.</p>
    </form>
  );
}
