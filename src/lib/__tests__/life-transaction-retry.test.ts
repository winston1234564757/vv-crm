import { expect, it, vi } from 'vitest';
import { createTransaction } from '@/lib/life/services/finance';
import type { LifeSupabase } from '@/lib/life/supabase/server';

const draft = {
  id: 'draft', kind: 'expense' as const, amount_minor: 12550,
  account_id: 'card', category_id: 'food', occurred_on: '2026-12-28',
};
const saved = {
  ...draft, user_id: 'owner', amount_minor: '12550', deleted_at: null,
  recurring_id: null, note: null, to_account_id: null,
};

function fixture(concurrent = false) {
  const read = vi.fn().mockResolvedValue({ data: saved });
  if (concurrent) read.mockResolvedValueOnce({ data: null });
  const insert = vi.fn().mockReturnThis();
  const db = {
    from(table: string) {
      return {
        select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(),
        is: vi.fn().mockReturnThis(), insert,
        maybeSingle: table === 'life_transactions' ? read : async () => ({ data: draft }),
        single: async () => ({ error: { code: '23505' } }),
      };
    },
  } as unknown as LifeSupabase;
  return { db, insert };
}

it('returns the original transaction after a lost response', async () => {
  const { db, insert } = fixture();
  await expect(createTransaction(db, 'owner', draft)).resolves.toMatchObject({ created: false, transaction: draft });
  expect(insert).not.toHaveBeenCalled();
});

it('reads the winning insert when two identical submissions overlap', async () => {
  const { db, insert } = fixture(true);
  await expect(createTransaction(db, 'owner', draft)).resolves.toMatchObject({ created: false, transaction: draft });
  expect(insert).toHaveBeenCalledTimes(1);
});

it('rejects a changed amount under an already committed ID', async () => {
  const { db } = fixture();
  await expect(createTransaction(db, 'owner', { ...draft, amount_minor: 999 }))
    .rejects.toMatchObject({ code: 'CONFLICT' });
});
