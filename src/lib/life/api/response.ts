import { NextResponse } from 'next/server';
import { ZodError } from 'zod';

export class LifeApiError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number,
    public readonly fieldErrors?: Record<string, string>
  ) {
    super(message);
    this.name = 'LifeApiError';
  }
}

export function ok<T>(data: T, status: number = 200): NextResponse {
  return NextResponse.json({ data }, { status });
}

export function fail(
  code: string,
  message: string,
  status: number,
  fieldErrors?: Record<string, string>
): NextResponse {
  const error: { code: string; message: string; fieldErrors?: Record<string, string> } = { code, message };
  if (fieldErrors) error.fieldErrors = fieldErrors;
  return NextResponse.json({ error }, { status });
}

export function zodFieldErrors(error: ZodError): Record<string, string> {
  const result: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.length > 0 ? issue.path.join('.') : '_form';
    if (!result[key]) result[key] = issue.message;
  }
  return result;
}

export function errorResponse(error: unknown): NextResponse {
  if (error instanceof LifeApiError) {
    return fail(error.code, error.message, error.status, error.fieldErrors);
  }
  if (error instanceof ZodError) {
    return fail('VALIDATION_ERROR', 'Перевірте заповнені поля', 400, zodFieldErrors(error));
  }
  console.error('[life-api] unexpected error', error);
  return fail('INTERNAL', 'Внутрішня помилка сервера', 500);
}
