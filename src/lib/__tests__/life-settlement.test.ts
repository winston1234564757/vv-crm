import { describe, expect, it } from 'vitest';
import { interestQuote, splitPayment } from '../life/domain/settlement';
import { computeDebtBalance } from '../life/domain/debts';
const debt = {id:'d',start_date:'2026-01-01',remaining_minor:365000,interest_rate_bps:1000};
const paid = {debt_id:'d',amount_minor:100000,interest_minor:15000,fee_minor:5000,deleted_at:null};
describe('payment ledger',()=>{
  it('counts only principal and preserves old rows',()=>{
    expect(computeDebtBalance({id:'d',principal_minor:200000},[paid,{...paid,deleted_at:'x'},
      {debt_id:'d',amount_minor:5000,deleted_at:null}]).remaining_minor).toBe(115000);
  });
  it('accrues simple interest on remaining principal and carries arrears',()=>{
    expect(interestQuote(debt,[],'2026-01-31')).toEqual({days:30,interest:3000});
    expect(interestQuote(debt,[{paid_on:'2026-01-29',carry_minor:150}],'2026-01-31')).toEqual({days:2,interest:350});
  });
  it('rounds half up and rejects backdating',()=>{
    expect(interestQuote({...debt,remaining_minor:1825},[],'2026-01-02').interest).toBe(1);
    expect(()=>interestQuote(debt,[],'2025-12-31')).toThrow();
  });
  it('does not treat fees or unpaid interest as principal',()=>{
    expect(splitPayment(100000,15000,5000,80000)).toEqual({principal:80000,interest:15000,carry:0});
    expect(splitPayment(1000,1500,0,80000)).toEqual({principal:0,interest:1000,carry:500});
    expect(splitPayment(100001,15000,5000,80000)).toBeNull();
    expect(splitPayment(100,0,100,80000)).toBeNull();
  });
});
