import {z} from 'zod';
import {isValidIsoDate} from './dates';

const id=z.string().uuid();
const date=z.string().refine(s=>s===''||isValidIsoDate(s),'Невірна дата');
const title=z.string().trim().min(1).max(150);
const unique=(ids:string[])=>new Set(ids).size===ids.length;
export const widgetNames={money:'Фінанси',shop:'МобіМаркет',goals:'Цілі й мрії',debts:'Борги',habits:'Звички',discipline:'Дисципліна'};
const item=z.object({
  id,kind:z.enum(['dream','goal']),title,description:z.string().max(1500),date,
  parent:z.union([id,z.literal('')]),projects:z.array(id).max(100).refine(unique),
  target:z.number().nonnegative().max(1e12),current:z.number().nonnegative().max(1e12),
  unit:z.string().max(20),done:z.boolean(),archived:z.boolean(),
}).strict();
export const planSchema=z.object({
  items:z.array(item).max(300),
  widgets:z.array(z.enum(['money','shop','goals','debts','habits','discipline'])).refine(unique),
  auto:z.boolean(),name:z.string().trim().max(45),city:z.string().trim().max(80),
  limit:z.number().int().min(0).max(1e12),sleep:z.number().int().min(0).max(1440),night:date,
  habits:z.array(z.object({id,title,days:z.array(z.string().refine(isValidIsoDate)).max(366).refine(unique)})).max(20)
}).strict().refine(b=>unique(b.items.map(i=>i.id))&&unique(b.habits.map(h=>h.id))
  && b.items.every(i=>i.kind==='dream'? !i.parent && !i.projects.length :
      !i.parent || b.items.some(p=>p.id===i.parent && p.kind==='dream')),'Перевір зв’язки цілей та мрій');
export type Plan=z.infer<typeof planSchema>;
export type Aim=Plan['items'][number];
export const emptyPlan:Plan={items:[],widgets:['money','shop','goals','debts','habits','discipline'],name:'',city:'',auto:true,limit:0,sleep:0,night:'',habits:[]};
export function removeItem(plan:Plan,id:string):Plan {
  return {...plan,items:plan.items.filter(i=>i.id!==id).map(i=>i.parent===id?{...i,parent:''}:i)};
}
export function progress(plan:Plan,tasks:{project_id:string|null;status:string;parent_task_id:string|null}[]){
  const result:Record<string,number>={};
  for(const kind of ['goal','dream']){
    for(const i of plan.items.filter(i=>i.kind===kind)){
      const values=kind==='dream'?plan.items.filter(c=>c.parent===i.id&&!c.archived).map(c=>result[c.id]):
        tasks.filter(t=>!t.parent_task_id&&t.project_id&&i.projects.includes(t.project_id)&&['done','todo'].includes(t.status)).map(t=>t.status==='done'?100:0);
      result[i.id]=i.done?100:i.target>0?Math.min(100,Math.round(i.current*100/i.target)):
        values.length?Math.round(values.reduce((a,b)=>a+b,0)/values.length):0;
    }
  }
  return result;
}
