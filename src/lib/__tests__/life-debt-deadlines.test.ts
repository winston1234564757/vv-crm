import { expect, it } from 'vitest';
import { debtDeadlines, orderDebtCards } from '../life/domain/debts';
import { overview } from '../life/domain/overview';
import deadlines from '../../../tests/fixtures/life-os/debt-deadlines.json';

const monthly = {
  id: 'monthly', status: 'open' as const, direction: 'owe' as const,
  payment_day: 31, start_date: '2026-01-01', due_date: null,
};
const today = '2028-02-29';
const term = {...monthly, minimum_payment_minor:10000};
const payment = (id:string, amount:number, fee = 0) => ({
  debt_id:id, paid_on:today, amount_minor:amount, fee_minor:fee, deleted_at:null,
});

it('advances a covered monthly minimum once, excluding fees, deleted and future payments', () => {
  const debts = [
    {...term,id:'full'}, {...term,id:'partial'}, {...term,id:'final',due_date:'2028-03-07'},
  ];
  const payments = [
    payment('full',6000), payment('full',4200,200), payment('partial',10100,200), payment('final',10000),
    {...payment('partial',100),deleted_at:today}, {...payment('partial',100),paid_on:'2028-03-01'},
    payment('other',100),
  ];
  expect(debtDeadlines(debts,today,payments)).toEqual(deadlines);
});

it('keeps a final deadline, an unknown minimum and an early payment explicit', () => {
  const paid = payment('monthly',10000);
  expect(debtDeadlines([{...term,due_date:today}],today,[paid])[0]).toMatchObject({date:today,final:true,paidToday:10000});
  expect(debtDeadlines([monthly],today,[paid])[0]).toMatchObject({date:today,paidToday:10000});
  expect(debtDeadlines([term],'2028-02-28',[{...paid,paid_on:'2028-02-28'}])[0]).toMatchObject({date:today,paidToday:10000});
  expect(debtDeadlines([term],today,[{...paid,deleted_at:today}])[0]).toEqual({id:'monthly',date:today,final:false});
});

it('keeps one date and ordering across the web list and the Android overview', () => {
  const base = {...term, user_id:'user',counterparty:'Test',principal_minor:70000,remaining_minor:40000,
    paid_minor:30000,interest_rate_bps:null,created_at:'',updated_at:'2028-02-29T09:15:00Z',deleted_at:null,note:null};
  const rows = orderDebtCards([
    {...base,id:'unknown',payment_day:null},
    {...base,id:'paid',status:'closed',remaining_minor:0},
    ...[...deadlines].reverse().map(deadline=>({...base,id:deadline.id,deadline})),
  ]);
  expect(rows.map(row=>row.id)).toEqual(['partial','final','full','unknown','paid']);
  const result = overview(today,[],[],[],rows);
  expect(result.debts.slice(0,3).map(d=>d.deadline)).toEqual(deadlines);
  expect(result.debts[0].updatedAt).toBe(base.updated_at);
  expect(result.owed).toBe(160000);
});

it('orders overdue and dated obligations, without inventing dates for other debts', () => {
  const debts = [
    monthly, { ...monthly, id:'unknown', payment_day: null },
    { ...monthly, id:'old', due_date:'2026-12-31' },
    { ...monthly, id:'closed', status:'closed' as const },
    { ...monthly, id:'incoming', direction:'owed_to_me' as const },
    { ...monthly, id:'final', due_date:'2027-02-24' },
  ];
  expect(debtDeadlines(debts, '2027-02-20')).toEqual([
    { id:'old', date:'2026-12-31', final:true },
    { id:'final', date:'2027-02-24', final:true },
    { id:'monthly', date:'2027-02-28', final:false },
  ]);
});

it('includes today, honors leap years and never schedules before the start date', () => {
  expect(debtDeadlines([monthly], '2028-02-29')[0].date).toBe('2028-02-29');
  expect(debtDeadlines([{...monthly, start_date:'2028-03-01'}], '2028-02-27')[0].date).toBe('2028-03-31');
  expect(debtDeadlines([{...monthly, payment_day:null, due_date:'2028-04-01'}], '2028-02-27'))
    .toEqual([{id:'monthly',date:'2028-04-01',final:true}]);
});
