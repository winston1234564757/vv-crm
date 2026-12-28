import {it,expect} from 'vitest';
import {budgetSchema,forecastBudget} from '../life/domain/budget';

const items=['2026-12-01','2027-01-01','2027-01-02'].map(date=>({
  id:crypto.randomUUID(), title:'Платіж', due:10001, date,
}));
it('includes overdue and last-day obligations without changing cash',()=>{
  expect(forecastBudget({days:2,items:[...items].reverse()},15000,'2026-12-31')).toEqual({
    liquid:15000,planned:20002,free:-5002,through:'2027-01-01',deficitDate:'2027-01-01',
  });
  expect(forecastBudget({days:1,items},10001,'2026-12-31').deficitDate).toBeNull();
});
it('rejects duplicate obligations, fractions and invalid dates',()=>{
  for(const rows of [[items[0],items[0]],[{...items[0],due:1.5}],[{...items[0],date:'2027-02-29'}]])
    expect(budgetSchema.safeParse({days:30,items:rows}).success).toBe(false);
});
