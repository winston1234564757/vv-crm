import { z } from 'zod';
import { isValidIsoDate } from '@/lib/life/domain/dates';

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const loginSchema = z.object({
  email: z
    .string({ error: 'Вкажіть email' })
    .trim()
    .min(3, 'Вкажіть коректний email')
    .max(320, 'Email задовгий')
    .refine((value) => emailPattern.test(value), 'Вкажіть коректний email'),
  password: z
    .string({ error: 'Вкажіть пароль' })
    .min(1, 'Вкажіть пароль')
    .max(200, 'Пароль задовгий'),
});

export const refreshSchema = z.object({
  refresh_token: z.string({ error: 'Немає refresh-токена' }).min(1, 'Немає refresh-токена'),
});

export const logoutSchema = z.object({
  refresh_token: z.string().min(1).optional(),
});

export const todayQuerySchema = z.object({
  date: z
    .string()
    .refine(isValidIsoDate, 'Очікується дата у форматі YYYY-MM-DD')
    .optional(),
});
