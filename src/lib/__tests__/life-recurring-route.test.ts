import {beforeEach,expect,it,vi} from 'vitest';
import {POST} from '@/app/api/life/recurring/route';
import {requireLifeApiUser} from '@/lib/life/auth';
import {LifeApiError} from '@/lib/life/api/response';
import {createRecurring,confirmRecurringOccurrence,deleteRecurring} from '@/lib/life/services/finance';

vi.mock('@/lib/life/auth',()=>({requireLifeApiUser:vi.fn()}));
vi.mock('@/lib/life/services/finance',()=>({
  createRecurring:vi.fn(),confirmRecurringOccurrence:vi.fn(),deleteRecurring:vi.fn(),
}));
vi.mock('@/lib/life/services/settings',()=>({getOrCreateSettings:async()=>({settings:{timezone:'Europe/Kyiv'}})}));

const db={};
const userId=crypto.randomUUID();
const id=crypto.randomUUID();
const send=(input:unknown)=>POST(new Request('https://example.invalid/api/life/recurring',{method:'POST',body:JSON.stringify(input)}));
beforeEach(()=>{
  vi.clearAllMocks();
  vi.mocked(requireLifeApiUser).mockResolvedValue({user:{id:userId},supabase:db} as Awaited<ReturnType<typeof requireLifeApiUser>>);
});
it('requires owner authentication before parsing input',async()=>{
  vi.mocked(requireLifeApiUser).mockRejectedValueOnce(new LifeApiError('UNAUTHORIZED','Увійди',401));
  expect((await send({action:'stop',id})).status).toBe(401);
  expect(deleteRecurring).not.toHaveBeenCalled();
});
it('uses the authenticated owner and rejects caller-defined amount on confirmation',async()=>{
  const input={action:'confirm',id,date:'2020-01-01'};
  expect((await send({...input,amount_minor:25})).status).toBe(400);
  expect((await send({...input,date:'2999-01-01'})).status).toBe(400);
  expect(confirmRecurringOccurrence).not.toHaveBeenCalled();
  expect((await send(input)).status).toBe(200);
  expect(confirmRecurringOccurrence).toHaveBeenCalledWith(db,userId,id,{occurrence_date:input.date});
  expect((await send({action:'stop',id})).status).toBe(200);
  expect(deleteRecurring).toHaveBeenCalledWith(db,userId,id);
});
it('accepts templates and rejects invalid ranges and owner overrides',async()=>{
  const row={id,action:'create',kind:'expense',account_id:crypto.randomUUID(),category_id:crypto.randomUUID(),
    amount_minor:12345,new_category:'Кава',freq:'monthly',anchor_date:'2027-01-31'};
  for(const invalid of [{user_id:userId},{amount_minor:1.3},{end_date:'2027-01-30'},{new_category:'  '}]){
    expect((await send({...row,...invalid})).status).toBe(400);
  }
  expect(createRecurring).not.toHaveBeenCalled();
  expect((await send(row)).status).toBe(200);
  expect(createRecurring).toHaveBeenCalledWith(db,userId,expect.objectContaining({id,interval:1,amount_minor:12345}),'Кава');
});
