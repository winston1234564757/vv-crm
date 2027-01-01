import {z} from 'zod';
import {isValidIsoDate} from './dates';
import {addDaysIso} from './recurrence';
import {purchaseKey} from './week';
import {projectLogSchema} from './project-history';
import {tracks,reviewPrefs} from './growth';
import {kitchenSchema} from './kitchen';
import {dayRules} from './routines';
import {layoutSchema} from './project-passport';
import {choices,measurements} from './day-guide';
import {areaSchema as area,journalSchema,singleExpense,cardKinds} from './journal';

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
const widgets=z.array(z.enum(['money','shop','goals','debts','habits','discipline'])).refine(unique);
export const purchaseSchema = z.object({
  accountId:id,categoryId:id,amount:z.number().int().positive().max(Number.MAX_SAFE_INTEGER),quick:z.boolean(),
}).strict();
export const collectionSchema=z.object({
  id, name:z.string().trim().min(1).max(60), query:z.string().max(120),
  status:z.enum(['todo','done','cancelled','all']), projectId:z.union([id,z.literal('')]),
  readyOnly:z.boolean(), important:z.boolean(),
}).strict();
export type Collection=z.infer<typeof collectionSchema>;
export const areaNames={
  personal:'Особисте',money:'Фінанси',shop:'Магазин',health:'Здоров’я',kitchen:'Кухня',
  car:'Авто',home:'Дім',people:'Люди',growth:'Розвиток',
};
const visionSchema=z.object({
  area,priority:z.boolean(),current:z.string().max(500),one:z.string().max(500),
  three:z.string().max(500),five:z.string().max(500),reflection:z.string().max(500),
  goalId:z.union([id,z.literal('')]),
}).strict();
export type Vision=z.infer<typeof visionSchema>;
const incubatorSchema = z.object({
  limit: z.number().int().min(1).max(99),
  ideas: z.array(z.object({
    id, name: title, reviewAt: z.number().int().min(0).max(253402300799999),
  }).strict()).max(100).refine(rows => unique(rows.map(row => row.id))),
}).strict();
export type Incubator = z.infer<typeof incubatorSchema>;
export const reviewIn72Hours = (now: number) => now + 72 * 60 * 60 * 1000;
export function pendingIdeas(data: Incubator, projects: {id:string}[]) {
  const started = new Set(projects.map(p => p.id));
  return data.ideas.filter(i => !started.has(i.id)).sort((a,b)=>a.reviewAt-b.reviewAt);
}
const steps=z.array(z.enum(['areas','hours','goals','money','work','events','settings'])).max(7).refine(unique);
export const planSchema=z.object({
  capsules:z.array(z.object({
    id,title,body:z.string().trim().min(1).max(3000),created:z.string().refine(isValidIsoDate),
    on:date,goal:z.union([id,z.literal('')]),milestone:z.string().max(150),opened:date,
  }).strict().refine(c=>c.on?(!c.goal&&c.on>c.created):!!c.goal))
    .max(60).refine(list=>unique(list.map(c=>c.id))).optional(),
  setup:steps.optional(),
  workTime:z.array(z.object({
    month:z.string().refine(s=>isValidIsoDate(s+'-01')),minutes:z.number().int().min(0).max(44640),
    through:z.string().refine(isValidIsoDate),included:z.array(id).max(100).refine(unique),
  }).strict().refine(w=>w.through.slice(0,7)===w.month&&w.minutes<=Number(w.through.slice(-2))*1440))
    .max(120).refine(rows=>unique(rows.map(r=>r.month))).optional(),
  skipped:steps.optional(),
  tracks:tracks.optional(),
  review:reviewPrefs.optional(),
  kitchen:kitchenSchema.optional(),
  rules:dayRules.optional(),
  layouts:z.array(layoutSchema).max(20).refine(rows=>unique(rows.map(r=>r.id))).optional(),
  meals:z.array(z.object({
    id,recipe:z.union([id,z.literal('')]),day:z.string().refine(isValidIsoDate),
    title:z.string().trim().min(1).max(140),tenths:z.number().int().min(1).max(1000),
    kcal:z.number().int().min(0).max(50000).nullable(),protein:z.number().int().min(0).max(5000).nullable(),
  }).strict()).max(1000).refine(rows=>unique(rows.map(e=>e.id))).optional(),
  projectLog:projectLogSchema.optional(),
  measurements:measurements.optional(),
  dayChoices:choices.optional(),
  incubator:incubatorSchema.optional(),
  journal:journalSchema.optional(),
  visions:z.array(visionSchema).max(9).refine(rows=>unique(rows.map(row=>row.area))).optional(),
  collections:z.array(collectionSchema).max(30).refine(rows=>unique(rows.map(row=>row.id))).optional(),
  items:z.array(item).max(300),
  widgets,
  phoneWidgets:widgets.nullable().optional(),
  rhythm:z.object({
    shifts:z.array(z.string().refine(isValidIsoDate)).max(366).refine(unique),
    sessions:z.array(z.string().refine(isValidIsoDate)).max(1000),
    blocks:z.number().int().min(1).max(14),
    minutes:z.number().int().min(5).max(180).multipleOf(5),
  }).strict().optional(),
  purchases:z.array(purchaseSchema).max(20)
    .refine(list=>unique(list.map(purchaseKey)) && list.filter(p=>p.quick).length<=3).optional(),
  auto:z.boolean(),name:z.string().trim().max(45),city:z.string().trim().max(80),
  limit:z.number().int().min(0).max(1e12),sleep:z.number().int().min(0).max(1440),night:date,
  habits:z.array(z.object({id,title,area:area.optional(),days:z.array(z.string().refine(isValidIsoDate)).max(366).refine(unique)})).max(20)
}).strict().refine(b=>unique(b.items.map(i=>i.id))&&unique(b.habits.map(h=>h.id))
  && unique([...(b.projectLog??[]),...(b.journal??[])].map(e=>e.id))
  && b.items.every(i=>i.kind==='dream'? !i.parent && !i.projects.length :
      !i.parent || b.items.some(p=>p.id===i.parent && p.kind==='dream')),'Перевір зв’язки цілей та мрій');
export type Plan=z.infer<typeof planSchema>;

export function preservePlanFields(input:Plan, previous:Plan):Plan {
  const links=new Map(previous.journal?.map(row=>[row.id,row.expenseProject]));
  const original=new Map(previous.journal?.map(row=>[row.id,row]));
  return {
    ...input,
    projectLog:input.projectLog??previous.projectLog,
    tracks:input.tracks??previous.tracks,
    review:input.review??previous.review,
    kitchen:input.kitchen??previous.kitchen,
    rules:input.rules??previous.rules,
    layouts:input.layouts??previous.layouts,
    capsules:input.capsules??previous.capsules,
    setup:input.setup??previous.setup,
    workTime:input.workTime??previous.workTime,
    skipped:input.skipped??previous.skipped,
    meals:input.meals??previous.meals,
    measurements:input.measurements??previous.measurements,
    dayChoices:input.dayChoices??previous.dayChoices,
    journal:input.journal?.map(row=>{
      const previousLink=links.get(row.id);
      const old=original.get(row.id);
      const detail=row.detail??(old?.kind===row.kind&&old.area===row.area?old.detail:undefined);
      // Older clients omit structured fields. An explicit empty object clears them.
      const facts=row.facts??(old?.kind===row.kind&&old.area===row.area?old.facts:undefined);
      return {...row,...(facts?{facts}:{}),cook:row.kind==='recipe'?row.cook??old?.cook:undefined,
        ...(previousLink && row.expenseProject===undefined && singleExpense(row.kind)?{expenseProject:previousLink}:{}),
        ...(detail?{detail:{...detail,card:cardKinds.includes(row.kind)?'':detail.card,
          reserve:!!(detail.reserve&&row.estimate&&row.due&&singleExpense(row.kind))}}:{})};
    })??previous.journal,
    incubator:input.incubator??previous.incubator,
    phoneWidgets: input.phoneWidgets ?? previous.phoneWidgets,
    rhythm: input.rhythm ?? previous.rhythm,
    purchases: input.purchases ?? previous.purchases,
    collections: input.collections ?? previous.collections,
    visions: input.visions ?? previous.visions,
    habits:input.habits.map(h=>({...h,area:h.area??previous.habits.find(old=>old.id===h.id)?.area})),
  };
}

// History is owned by the server. Older clients submit only the latest night.
export function readStoredPlan(value: unknown, stored: unknown = {}) {
  const history = z.record(z.string().refine(isValidIsoDate), z.number().int().min(1).max(1440)).parse(stored);
  const plan = planSchema.parse(value);
  return { plan, history: updateSleepHistory(history, plan) };
}

export function updateSleepHistory(previous: Record<string, number>, plan: Plan) {
  const history = { ...previous };
  if (plan.night) {
    if (plan.sleep) history[plan.night] = plan.sleep;
    else delete history[plan.night];
  }
  return history;
}

export function sleepWeek(history: Record<string, number>, today: string) {
  return Array.from({ length: 7 }, (_, index) => {
    const day = addDaysIso(today, index - 6);
    return { day, minutes: history[day] ?? null };
  });
}
export type Aim=Plan['items'][number];
export const emptyPlan:Plan={items:[],widgets:['money','shop','goals','debts','habits','discipline'],name:'',city:'',auto:true,limit:0,sleep:0,night:'',habits:[]};
export function removeItem(plan:Plan,id:string):Plan {
  return {...plan,items:plan.items.filter(i=>i.id!==id).map(i=>i.parent===id?{...i,parent:''}:i),
    visions:plan.visions?.map(v=>v.goalId===id?{...v,goalId:''}:v)};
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
