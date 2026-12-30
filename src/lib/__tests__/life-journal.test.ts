import {describe,it,expect} from 'vitest';
import {emptyPlan,planSchema,preservePlanFields} from '../life/domain/plan';
import {entrySchema,journalSchema,shoppingRows,periodData,type Entry} from '../life/domain/journal';
const day='2027-01-02';
const recipe:Entry={
  id:crypto.randomUUID(),area:'kitchen',kind:'recipe',day,title:'Каша',text:'',archived:false,due:'',completed:'',
  ingredients:[{name:'Крупа',qty:125,unit:'г'},{name:'Молоко',qty:0.4,unit:'л'}],value:2,
};
describe('journal',()=>{
  it('preserves journal across old clients but allows explicit removal',()=>{
    const previous=planSchema.parse({...emptyPlan,journal:[recipe]});
    expect(preservePlanFields(emptyPlan,previous).journal).toEqual([recipe]);
    expect(preservePlanFields({...emptyPlan,journal:[]},previous).journal).toEqual([]);
  });
  it('scales a recipe once, retaining the source without generating a financial transaction',()=>{
    const list=shoppingRows(recipe,3,day,()=>crypto.randomUUID());
    expect(list.map(e=>e.text)).toEqual(['187,5 г · Каша','0,6 л · Каша']);
    expect(journalSchema.parse([recipe,...list])[1].source).toBe(recipe.id);
    expect(list.every(e=>!e.estimate&&e.kind==='buy'&&!e.completed)).toBe(true);
    expect(shoppingRows(recipe,0,day,()=>crypto.randomUUID())).toEqual([]);
    expect(recipe.ingredients?.[0].qty).toBe(125);
  });
  it('rejects duplicates, invalid amounts, field combinations, dates and energy ratings',()=>{
    expect(journalSchema.safeParse([recipe,recipe]).success).toBe(false);
    for(const bad of [{area:'money'},{day:'2026-02-29'},{value:0},{estimate:1.5},{estimate:-1},{title:'   '},
      {kind:'energy',area:'health',ingredients:undefined,value:6}]){
      expect(entrySchema.safeParse({...recipe,...bad}).success).toBe(false);
    }
  });
  it('separates creation and completion dates, ignores gaps and archived rows',()=>{
    const rows:Entry[]=[
      {...recipe,day:'2026-12-26',kind:'promise',area:'people',ingredients:undefined,value:undefined,completed:day},
      ...[2,5,1].map((value,i):Entry=>({...recipe,area:'health',kind:'energy',ingredients:undefined,value,day:'2026-12-27',archived:i===2})),
    ];
    expect(periodData(rows,day,7)).toMatchObject({days:1,energy:3.5,actions:1});
    expect(periodData(rows,'2026-12-26',7)).toMatchObject({days:1,energy:null,actions:0});
  });
});
