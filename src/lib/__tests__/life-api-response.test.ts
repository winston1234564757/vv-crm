import { afterEach, describe, expect, it, vi } from 'vitest';
import { z, ZodError } from 'zod';
import { errorResponse, fail, LifeApiError, ok } from '@/lib/life/api/response';

describe('life api responses', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('wraps success payload in data', async () => {
    const res = ok({ today: '2026-12-23' });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ data: { today: '2026-12-23' } });
  });

  it('formats LifeApiError with field errors', async () => {
    const res = errorResponse(
      new LifeApiError('OVERPAYMENT', 'Сума перевищує залишок', 422, { amount_minor: 'Завелика сума' })
    );
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({
      error: {
        code: 'OVERPAYMENT',
        message: 'Сума перевищує залишок',
        fieldErrors: { amount_minor: 'Завелика сума' },
      },
    });
  });

  it('maps ZodError to 400 VALIDATION_ERROR', async () => {
    const schema = z.object({ email: z.string().min(1, 'Вкажіть email') });
    let caught: unknown = null;
    try {
      schema.parse({ email: '' });
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(ZodError);
    const res = errorResponse(caught);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Перевірте заповнені поля',
        fieldErrors: { email: 'Вкажіть email' },
      },
    });
  });

  it('hides internal errors and logs them', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = errorResponse(new Error('boom'));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({
      error: { code: 'INTERNAL', message: 'Внутрішня помилка сервера' },
    });
    expect(spy).toHaveBeenCalled();
    expect(fail('NOT_FOUND', 'Не знайдено', 404).status).toBe(404);
  });
});
