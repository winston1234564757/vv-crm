import {z} from 'zod';
import {isValidIsoDate} from './dates';
import {addDaysIso} from './recurrence';

export const areaSchema=z.enum(['personal','money','shop','health','kitchen','car','home','people','growth']);
export type Area=z.infer<typeof areaSchema>;
export const entryNames={
  thought:'Думка', note:'Нотатка', diary:'Щоденник', win:'Досягнення', experiment:'Експеримент',
  shift:'Зміна', training:'Тренування', energy:'Енергія', recipe:'Рецепт', buy:'Покупка',
  service:'Сервіс', repair:'Ремонт', promise:'Обіцянка', practice:'Практика', wish:'Бажана покупка',
};
export type Kind=keyof typeof entryNames;
export const areaKinds:Record<Area,Kind[]>={
  personal:['diary','win','experiment'],money:['wish'],shop:['shift'],health:['training','energy'],
  kitchen:['recipe','buy'],car:['service','repair'],home:['buy','repair'],people:['promise'],growth:['practice','experiment'],
};
export const unit:Partial<Record<Kind,string>>={
  training:'хв',practice:'хв',energy:'з 5',shift:'год',service:'км',recipe:'порцій',
};
export const costKinds:Kind[]=['service','repair','buy','wish','recipe'];
// Recipes are reusable. An individual service, repair or purchase has one expense.
export const singleExpense = (kind:Kind) => kind !== 'recipe' && costKinds.includes(kind);
export type JournalExpenses = Record<string,{amount:number; day:string; voided:boolean}>;
const day=z.string().refine(isValidIsoDate);
const id=z.string().uuid();
export const entrySchema=z.object({
  id,area:areaSchema,kind:z.enum(Object.keys(entryNames) as [Kind,...Kind[]]),
  title:z.string().trim().min(1).max(140),text:z.string().trim().max(1000),
  day,due:z.union([day,z.literal('')]),archived:z.boolean(),completed:z.union([day,z.literal('')]),
  value:z.number().int().min(1).max(9999999).optional(),
  estimate:z.number().int().positive().max(1e12).optional(),
  ingredients:z.array(z.object({name:z.string().trim().min(1).max(80),qty:z.number().positive().max(100000),unit:z.string().trim().max(12)}).strict()).max(24).optional(),
  source:id.optional(),
}).strict().refine(e=>{
  if(!['thought','note','diary','win','experiment'].includes(e.kind)&&!areaKinds[e.area].includes(e.kind))return false;
  if(e.estimate!==undefined&&!costKinds.includes(e.kind))return false;
  if(e.kind!=='recipe'&&e.ingredients)return false;
  const limits:Partial<Record<Kind,number>>={energy:5,recipe:100,training:1440,practice:1440,shift:24,service:9999999};
  const max=limits[e.kind];
  return max ? e.value!==undefined&&e.value<=max : e.value===undefined;
});
export type Entry=z.infer<typeof entrySchema>;
export const journalSchema=z.array(entrySchema).max(300).refine(rows=>new Set(rows.map(r=>r.id)).size===rows.length);
export function isAction(e:Entry){
  return ['buy','repair','promise','wish','experiment'].includes(e.kind)||!!e.due;
}
export function shoppingRows(recipe:Entry,portions:number,day:string,uuid:()=>string):Entry[]{
  if(recipe.kind!=='recipe'||!recipe.value||!Number.isInteger(portions)||portions<1||portions>100)return [];
  const base=recipe.value;
  return (recipe.ingredients??[]).map(i=>({
    id:uuid(),day,source:recipe.id,kind:'buy',area:'kitchen',title:i.name,
    text:[new Intl.NumberFormat('uk-UA',{maximumFractionDigits:4}).format(i.qty*portions/base),i.unit].join(' ').trim()+' · '+recipe.title,
    due:'',archived:false,completed:'',
  }));
}
export function periodData(entries:Entry[],end:string,length:number) {
  const start=addDaysIso(end,1-length);
  const events=entries.filter(e=>!e.archived&&e.day>=start&&e.day<=end);
  const energy=events.filter(e=>e.kind==='energy');
  const total=(kind:Kind)=>events.filter(e=>e.kind===kind).reduce((sum,e)=>sum+(e.value??0),0);
  return {
    start,end,events,days:new Set(events.map(e=>e.day)).size,
    training:total('training'),practice:total('practice'),shift:total('shift'),
    energy:energy.length?Math.round(total('energy')*10/energy.length)/10:null,
    actions:entries.filter(e=>!e.archived&&isAction(e)&&e.completed>=start&&e.completed<=end).length,
  };
}
