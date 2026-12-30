import { expect, it } from 'vitest';
import { overview } from '../life/domain/overview';

const accounts = [{id:'card', name:'Card', opening_balance_minor:3000, archived_at:null, deleted_at:null}];
const tx = { account_id:'card', category_id:null, to_account_id:null, occurred_on:'2026-01-01', deleted_at:null, note:null, kind:'expense' as const, amount_minor:1500 };
it('counts today only, excludes future, deleted and transfers from spending', () => {
  const result = overview('2026-01-01', accounts, [], [tx, {...tx, deleted_at:'x'}, {...tx, occurred_on:'2026-01-02'}, {...tx,kind:'transfer',to_account_id:'card'}, {...tx,occurred_on:'2025-12-31',kind:'income'}], []);
  expect(result.balance).toBe(3000);
  expect(result.expense).toBe(1500);
  expect(result.income).toBe(0);
  expect(result.week).toEqual([0,0,0,0,0,0,1500]);
  expect(result.recent).toHaveLength(3);
});
it('does not offset personal debt with money owed to me', () => {
  const debt = {counterparty:'Test',id:'1',direction:'owe',principal_minor:5000,remaining_minor:4000,interest_rate_bps:null,minimum_payment_minor:null,due_date:null};
  const r = overview('2026-01-01',[],[],[],[debt,{...debt,direction:'owed_to_me'}]);
  expect([r.owed,r.principal]).toEqual([4000,5000]);
  expect(r.accounts).toEqual([]);
});
it('marks CRM mirrors and linked debt payments cleanly in recent history', () => {
  const rows = [
    {...tx, id:'t1', crm_payout_id:'crm-1'},
    {...tx, id:'t2', crm_payout_id:null},
    {...tx, id:'t3', crm_payout_id:null},
  ];
  const r = overview('2026-01-01', accounts, [], rows, [], new Set(['t2']));
  expect(r.recent.map((line) => [line.id, line.crmPayout, line.linkedPayment])).toEqual([
    ['t1', true, false],
    ['t2', false, true],
    ['t3', false, false],
  ]);
});
