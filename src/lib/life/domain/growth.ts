import {z} from 'zod';
import {areaSchema} from './journal';
import {dateInTimeZone,isValidIsoDate} from './dates';
import {addDaysIso} from './recurrence';
import type {Plan} from './plan';
import type {LifeTaskRow} from './tasks';

const day=z.string().refine(isValidIsoDate);
export const indicators={
  manual:'Моє значення',habit:'Вибрана звичка',steps:'Кроки',sleep:'Хвилини сну',
  training:'Хвилини тренувань',energy:'Енергія',weight:'Вага, кг',practice:'Хвилини практики',
  blocks:'Стратегічні блоки',wins:'Досягнення у сфері',tasks:'Виконані задачі',work:'Години проєктів',
  goal:'Показник цілі',meals:'Записані прийоми їжі',
};
export const methods={
  sum:'Накопичити',latest:'Досягти значення',lower:'Знизити до',minimum:'Днів не менше порога',
  maximum:'Днів не більше порога',avoid:'Днів утримання',count:'Днів з дією',
};
const value=z.number().finite().nonnegative().max(1e12);
const track=z.object({
  id:z.string().uuid(),area:areaSchema,title:z.string().trim().min(1).max(100),
  source:z.enum(Object.keys(indicators) as [keyof typeof indicators,...(keyof typeof indicators)[]]),
  method:z.enum(Object.keys(methods) as [keyof typeof methods,...(keyof typeof methods)[]]),
  ref:z.union([z.literal(''),z.string().uuid()]),start:day,end:day,
  threshold:value,misses:z.number().int().min(0).max(3650),
  levels:z.array(value).min(1).max(15),unit:z.string().trim().max(20),
  values:z.record(day,value).refine(items=>Object.keys(items).length<=730),archived:z.boolean(),
}).strict().refine(t=>t.start<=t.end&&t.levels.every((n,i)=>!i||(t.method==='lower'?n<t.levels[i-1]:n>t.levels[i-1]))
  &&(!['goal','habit'].includes(t.source)||!!t.ref)&& (t.source!=='goal'||['lower','latest'].includes(t.method)));
export type Track=z.infer<typeof track>;
export const tracks=z.array(track).max(50).refine(a=>new Set(a.map(t=>t.id)).size===a.length);
export const panels={tasks:'Задачі',blocks:'Стратегічні блоки',work:'Час проєктів, хв',habits:'Відмітки звичок',
  wins:'Досягнення',training:'Тренування, хв',sleep:'Сон, хв за добу',steps:'Кроки',energy:'Енергія за день',
  shifts:'Важкі зміни',meals:'Прийоми їжі',practice:'Практика, хв',weight:'Остання вага, кг'};
export const panelKeys=Object.keys(panels) as (keyof typeof panels)[];
export const reviewPrefs=z.object({
  period:z.enum(['week','month','quarter','year']),until:z.union([day,z.literal('')]),
  compare:z.union([day,z.literal('')]),order:z.array(z.enum(panelKeys as [keyof typeof panels,...(keyof typeof panels)[]]))
    .min(1).max(panelKeys.length).refine(a=>a.length===new Set(a).size),
}).strict();
export type ReviewPrefs=z.infer<typeof reviewPrefs>;
export const defaultReview:ReviewPrefs={period:'week',until:'',compare:'',order:['tasks','blocks','work','habits','wins','training','energy']};
const days=(a:string,b:string)=>Math.floor((Date.parse(b)-Date.parse(a))/86400000)+1;
const round=(v:number)=>Math.round(v*100)/100;

type Series=Map<string,number>;
export function activityReport(b:Plan,today:string,tasks:LifeTaskRow[],zone:string,sleep:Record<string,number>={}){
  const data=Object.fromEntries(panelKeys.map(k=>[k,new Map<string,number>()])) as Record<keyof typeof panels,Series>;
  function add(key:keyof typeof panels,date:string,n=1){data[key].set(date,(data[key].get(date)??0)+n);}
  const activity=new Map<string,Set<string>>();
  function visit(area:string,date:string){
    if(!activity.has(area))activity.set(area,new Set());
    activity.get(area)!.add(date);
  }
  for(const task of tasks)if(task.status==='done'&&task.completed_at&&!task.parent_task_id){
    const date=dateInTimeZone(zone,new Date(task.completed_at));
    add('tasks',date);
    for(const v of b.visions??[])if(task.project_id&&b.items.find(i=>i.id===v.goalId)?.projects.includes(task.project_id))visit(v.area,date);
  }
  for(const h of b.habits)for(const d of h.days){add('habits',d);visit(h.area??'personal',d);}
  for(const d of b.rhythm?.sessions??[])add('blocks',d);
  for(const d of b.rhythm?.shifts??[])add('shifts',d);
  for(const e of b.projectLog??[])if(e.minutes)add('work',e.day,e.minutes);
  for(const e of b.meals??[]){add('meals',e.day);visit('kitchen',e.day);}
  const journal=(b.journal??[]).filter(e=>!e.archived);
  for(const e of journal){
    visit(e.area,e.day);
    if(e.kind==='win')add('wins',e.day);
    if(e.kind==='training'||e.kind==='practice')add(e.kind,e.day,e.value??0);
    if(e.kind==='energy'&&e.value&&!data.energy.has(e.day))data.energy.set(e.day,e.value);
  }
  for(const m of b.measurements??[]){
    visit('health',m.day);
    if(m.grams!=null)data.weight.set(m.day,m.grams/1000);
    for(const k of ['steps','energy','training','sleep'] as const)if(m[k]!=null)data[k].set(m.day,m[k]);
  }
  for(const [date,n] of Object.entries(sleep))data.sleep.set(date,n);
  if(b.night&&b.sleep)data.sleep.set(b.night,b.sleep);
  const prefs=b.review??defaultReview;
  const until=prefs.until&&prefs.until<=today?prefs.until:today;
  const width={week:7,month:30,quarter:90,year:365}[prefs.period];
  const from=addDaysIso(until,1-width);
  const previous=prefs.compare&&prefs.compare<until?prefs.compare:addDaysIso(from,-1);
  const before=addDaysIso(previous,1-width);
  const subset=(s:Series,a:string,z:string)=>Array.from(s).filter(([d])=>d>=a&&d<=z).sort(([x],[y])=>x.localeCompare(y));
  function metric(k:keyof typeof panels,a:string,z:string){
    const values=subset(data[k],a,z);
    if(!values.length)return null;
    const total=values.reduce((n,[,v])=>n+v,0);
    return k==='weight'?values[values.length-1][1]:['energy','sleep'].includes(k)?round(total/values.length):round(total);
  }
  const metrics=panelKeys.map(key=>({key,label:panels[key],now:metric(key,from,until),was:metric(key,before,previous),
    samples:subset(data[key],from,until).length}));
  const areas=areaSchema.options.map(area=>{
    const seen=Array.from(activity.get(area)??[]);
    return {area,priority:b.visions?.some(v=>v.area===area&&v.priority)??false,
      now:seen.filter(d=>d>=from&&d<=until).length,was:seen.filter(d=>d>=before&&d<=previous).length};
  });
  const paired=subset(data.energy,from,until).filter(([d])=>data.sleep.has(d));
  const average=(above:boolean)=>{
    const group=paired.filter(([d])=>(data.sleep.get(d)!>=420)===above);
    return group.length>=3?round(group.reduce((n,[,v])=>n+v,0)/group.length):null;
  };
  const results=(b.tracks??[]).map(t=>{
    let series:Series;
    if(t.source==='manual')series=new Map(Object.entries(t.values));
    else if(t.source==='goal'){
      const goal=b.items.find(i=>i.id===t.ref);
      series=goal?new Map([[today,goal.current]]):new Map();
    }else if(t.source==='habit')series=new Map((b.habits.find(h=>h.id===t.ref)?.days??[]).map(d=>[d,1] as const));
    else if(t.source==='wins'){
      series=new Map();
      for(const row of journal.filter(e=>e.kind==='win'&&e.area===t.area))series.set(row.day,(series.get(row.day)??0)+1);
    }else if(t.source==='work')series=new Map(Array.from(data.work,([d,n])=>[d,n/60] as const));
    else series=data[t.source];
    const score=(date:string)=>{
      const entries=subset(series,t.start,date<t.end?date:t.end);
      if(!entries.length)return null;
      if(t.method==='lower'||t.method==='latest')return entries[entries.length-1][1];
      if(t.method==='sum')return round(entries.reduce((n,[,v])=>n+v,0));
      return entries.filter(([,v])=>t.method==='avoid'?v===0:t.method==='maximum'?v<=t.threshold:t.method==='minimum'?v>=t.threshold:v>0).length;
    };
    const actual=score(today),was=score(previous);
    const daily=['count','avoid','minimum','maximum'].includes(t.method);
    const samples=subset(series,t.start,t.end<today?t.end:today).length;
    const unknown=Math.max(0,days(t.start,t.end<today?t.end:today)-samples);
    const failed=daily?samples-(actual??0):0;
    const level=actual===null?null:t.levels.filter(n=>t.method==='lower'?actual<=n:actual>=n).length;
    const status=t.start>today?'Попереду':failed>t.misses?'Перевищено ліміт пропусків':
      actual===null?'Немає даних':level===t.levels.length?'Цілі досягнуто':t.end<today?'Період завершено':'У процесі';
    return {id:t.id,actual:actual===null?null:round(actual),was:was===null?null:round(was),level,
      next:level===null?t.levels[0]:t.levels[level]??null,status,samples,unknown,failed,daily};
  });
  return {from,until,before,previous,metrics,areas,results,pairs:paired.length,shortSleep:average(false),longSleep:average(true)};
}
export type ActivityReport=ReturnType<typeof activityReport>;
