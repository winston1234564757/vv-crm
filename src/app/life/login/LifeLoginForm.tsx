'use client';

import { useActionState } from 'react';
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
          className="mt-1 w-full rounded-xl border border-[#DDE4F0] px-3 py-2.5 text-base outline-none focus:border-[#1338BE] focus:ring-2 focus:ring-[#1338BE]/20"
        />
      </label>
      <label className="block text-sm font-medium">
        Пароль
        <input
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className="mt-1 w-full rounded-xl border border-[#DDE4F0] px-3 py-2.5 text-base outline-none focus:border-[#1338BE] focus:ring-2 focus:ring-[#1338BE]/20"
        />
      </label>
      {state.error ? (
        <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        className="flex w-full items-center justify-center rounded-xl bg-[#1338BE] px-4 py-2.5 text-base font-medium text-white disabled:opacity-60"
      >
        {pending ? 'Входимо…' : 'Увійти'}
      </button>
      <p className="text-xs text-[#64748B]">Реєстрація відсутня: доступ лише для налаштованого акаунта.</p>
    </form>
  );
}
