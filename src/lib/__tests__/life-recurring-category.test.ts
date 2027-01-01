import { expect, it } from 'vitest';
import { incomeOptions } from '@/lib/life/domain/expense-options';
import { createRecurring } from '@/lib/life/services/finance';
import type { LifeSupabase } from '@/lib/life/supabase/server';

const draft = {
  id: 'schedule', kind: 'expense' as const, amount_minor: 9999, account_id: 'account',
  category_id: 'new', anchor_date: '2026-12-30', freq: 'monthly' as const,
};
const category = {
  id: 'existing', kind: 'expense', name: 'Підписки', user_id: 'owner',
  is_system: false, archived_at: null as string | null,
};

function fixture(categories: typeof category[] = []) {
  const tables: Record<string, Record<string, unknown>[]> = {
    life_accounts: [{ id: 'account', user_id: 'owner' }], life_categories: [...categories], life_recurring: [],
  };
  const db = {
    from(table: string) {
      let rows = tables[table];
      let error: {code: string} | undefined;
      return {
        select() { return this; },
        order() { return this; },
        eq(key: string, value: string) { rows = rows.filter(row => row[key] === value); return this; },
        is(key: string) { rows = rows.filter(row => row[key] == null); return this; },
        insert(row: Record<string, unknown>) {
          if (rows.some(item => item.id === row.id)) error = { code: '23505' };
          else { rows.push(row); rows = [row]; }
          return this;
        },
        get data() { return rows; },
        single: async () => ({data: rows[0], error}),
        maybeSingle: async () => ({data: rows[0], error}),
      };
    },
  } as unknown as LifeSupabase;
  return { db, tables };
}

it('only creates the chosen preset and its schedule, without a transaction', async () => {
  const {db, tables} = fixture();
  await createRecurring(db, 'owner', draft, 'Підписки');
  expect(tables.life_categories).toMatchObject([{ id: 'new', kind: 'expense', name: 'Підписки' }]);
  expect(tables.life_recurring).toMatchObject([{ ...draft, next_occurrence: draft.anchor_date }]);
});

it('reuses an active category by normalized name, scoped by owner and kind', async () => {
  const {db, tables} = fixture([
    {...category, user_id: 'other', id: 'other'}, {...category, kind: 'income', id: 'income'}, category,
  ]);
  await createRecurring(db, 'owner', draft, '  ПІДПИСКИ ');
  expect(tables.life_categories).toHaveLength(3);
  expect(tables.life_recurring[0].category_id).toBe('existing');
});

it.each([{...category, archived_at: '2026-12-30'}, {...category, is_system: true}])(
  'cannot select a protected category by ID or recreate it by name', async protectedCategory => {
    const {db, tables} = fixture([protectedCategory]);
    await expect(createRecurring(db, 'owner', {...draft, category_id: category.id})).rejects.toMatchObject({status: 400});
    await expect(createRecurring(db, 'owner', draft, category.name)).rejects.toMatchObject({status: 400});
    if (protectedCategory.archived_at) {
      await expect(createRecurring(db, 'owner', draft, category.name)).rejects.toThrow(/Капітал → Категорії/);
    }
    expect(tables.life_categories).toHaveLength(1);
    expect(tables.life_recurring).toHaveLength(0);
  },
);

it('keeps income presets separate and honors archived and custom categories', () => {
  const options = incomeOptions([category, {...category, kind:'income', name:'Зарплата', archived_at:'2026-12-30'},
    {...category, kind:'income', name:'Моя справа', id:'custom'}]);
  expect(options[0].id).toBe('custom');
  expect(options.some(o => ['Зарплата', 'Підписки'].includes(o.name))).toBe(false);
});

it('returns the saved template after a lost response and rejects conflicting retries', async () => {
  const {db, tables} = fixture();
  await createRecurring(db, 'owner', draft, 'Підписки');
  await expect(createRecurring(db, 'owner', draft, 'Підписки')).resolves.toMatchObject(draft);
  await expect(createRecurring(db, 'owner', {...draft, amount_minor: 6500}, 'Підписки'))
    .rejects.toMatchObject({code: 'CONFLICT'});
  expect(tables.life_recurring).toHaveLength(1);
  expect(tables.life_categories).toHaveLength(1);
});
