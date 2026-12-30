import {z} from 'zod';
import type {LifeSupabase} from '../supabase/server';
import {dateInTimeZone,zonedDayRangeUtc} from '../domain/dates';
import {addDaysIso} from '../domain/recurrence';
import {planSchema,emptyPlan,progress,readStoredPlan,sleepWeek,updateSleepHistory} from '../domain/plan';
import {parseMoneyToMinor} from '../domain/money';
import {LifeApiError} from '../api/response';
import {listProjects} from './projects';
import {listTasks} from './tasks';
import {preservePlanFields} from '../domain/plan';
import {cache} from 'react';
import {singleExpense, type JournalExpenses} from '../domain/journal';

// Only confirmed transactions are facts. Never write amounts or payment flags into plan JSON.
export async function journalExpenses(db:LifeSupabase, uid:string, body:ReturnType<typeof planSchema.parse>):Promise<JournalExpenses|null> {
  const ids = (body.journal ?? []).filter(row=>singleExpense(row.kind)).map(row=>row.id);
  const expenses: JournalExpenses = {};
  try {
    for (let offset=0; offset<ids.length; offset+=50) {
      const {data,error}=await db.from('life_transactions').select('id,amount_minor,occurred_on,kind,deleted_at')
        .eq('user_id',uid).in('id',ids.slice(offset,offset+50));
      if (error || !data) return null;
      for (const row of data) {
        const voided = !!row.deleted_at || row.kind!=='expense';
        expenses[row.id] = {voided, day: row.occurred_on, amount: voided ? 0 : Number(row.amount_minor)};
      }
    }
    return expenses;
  } catch {
    return null;
  }
}

// Request-scoped cache for the authenticated shell and the current page.
export const planSnapshot = cache(async (db:LifeSupabase,uid:string) => {
  const {data,error}=await db.from('life_plans').select('body,revision').eq('user_id',uid).maybeSingle();
  if(error) throw error;
  return {revision:data?.revision ?? 0,body:planSchema.parse(data?.body ?? emptyPlan)};
});

async function sales(db:LifeSupabase,uid:string,date:string,zone:string){
  const days=Array.from({length:7},(_,i)=>addDaysIso(date,i-6));
  const {data,error,count}=await db.from('sales').select('total_amount,created_at',{count:'exact'})
    .eq('created_by',uid).eq('status','completed').gte('created_at',zonedDayRangeUtc(zone,days[0]).startUtc)
    .lt('created_at',zonedDayRangeUtc(zone,date).endUtc);
  if(error||!data||count!==data.length) return null;
  const week=days.map(()=>0);
  let todayCount = 0;
  for(const row of data){
    const index=days.indexOf(dateInTimeZone(zone,new Date(row.created_at)));
    const sum=parseMoneyToMinor(String(row.total_amount));
    if(index<0||sum===null)return null;
    week[index]+=sum;
    if(index===6)todayCount++;
  }
  return {week,count,todayCount,total:week.reduce((a,b)=>a+b,0)};
}

async function weather(city:string){
  if(!city) return null;
  const get=async(url:string, revalidate:number)=>{
    const res=await fetch(url,{signal:AbortSignal.timeout(1200),next:{revalidate}});
    if(!res.ok)throw Error();
    return res.json();
  };
  try{
    const geo=await get('https://geocoding-api.open-meteo.com/v1/search?countryCode=UA&language=uk&count=1&name='+encodeURIComponent(city),86400);
    const place=geo.results?.[0];
    if(!place)return null;
    const data=await get('https://api.open-meteo.com/v1/forecast?current=temperature_2m,weather_code&latitude='+Number(place.latitude)+'&longitude='+Number(place.longitude),1800);
    if(!Number.isFinite(data.current?.temperature_2m))return null;
    const code=data.current.weather_code;
    return {place:String(place.name),degrees:Math.round(data.current.temperature_2m),sky:code<2?'Сонячно':code<4?'Хмарно':code<50?'Туман':code>=95?'Гроза':code>=71&&code<=77?'Сніг':'Опади'};
  }catch{return null;}
}

export async function loadPlan(db:LifeSupabase,uid:string,date:string,zone:string){
  const [row,projects,tasks,shop]=await Promise.all([
    db.from('life_plans').select('body,revision,sleep_history').eq('user_id',uid).maybeSingle(),
    listProjects(db,uid),listTasks(db,uid),sales(db,uid,date,zone).catch(()=>null)
  ]);
  if(row.error)throw row.error;
  const {plan: body, history}=readStoredPlan(row.data?.body ?? emptyPlan,row.data?.sleep_history);
  const ids=new Set(projects.map(p=>p.id));
  const clean={...body,items:body.items.map(i=>({...i,projects:i.projects.filter(id=>ids.has(id))}))};
  const active=new Set(projects.filter(p=>!p.archived_at).map(p=>p.id));
  const visible=tasks.filter(t=>!t.project_id||active.has(t.project_id));
  const completed=visible.filter(t=>t.status==='done'&&t.completed_at&&dateInTimeZone(zone,new Date(t.completed_at))===date).length;
  const spending=body.limit?await db.from('life_transactions').select('amount_minor',{count:'exact'})
    .eq('user_id',uid).eq('kind','expense').eq('occurred_on',date).is('deleted_at',null):null;
  const available=spending?.data && spending.data.length===spending.count?
    body.limit-spending.data.reduce((sum,row)=>sum+Number(row.amount_minor),0):null;
  const [forecast,expenses]=await Promise.all([weather(clean.city),journalExpenses(db,uid,body)]);
  return {available,body:clean,sleepWeek:sleepWeek(history,date),revision:row.data?.revision??0,progress:progress(clean,visible),date,shop,weather:forecast,completed,expenses};
}
export type DayPlan=Awaited<ReturnType<typeof loadPlan>>;

export async function savePlan(db:LifeSupabase,uid:string,input:unknown){
  const {body:submitted,revision}=z.object({body:planSchema,revision:z.number().int().min(0)}).strict().parse(input);
  let body=submitted;
  const projects=new Set((await listProjects(db,uid)).map(p=>p.id));
  if(body.items.some(i=>i.projects.some(id=>!projects.has(id))))throw new LifeApiError('PROJECT_MISSING','Проєкт недоступний. Онови плани.',409);
  let history: Record<string, number> = {};
  if (revision > 0) {
    const previous = await db.from('life_plans').select('body,sleep_history')
      .eq('user_id', uid).eq('revision', revision).maybeSingle();
    if (previous.error) throw previous.error;
    if (!previous.data) throw new LifeApiError('STALE_PLAN','Плани змінилися на іншому пристрої. Онови й повтори зміни.',409);
    const stored = readStoredPlan(previous.data.body,previous.data.sleep_history);
    history = stored.history;
    body = preservePlanFields(body, stored.plan);
  }
  const row={body,sleep_history:updateSleepHistory(history,body),revision:revision+1,updated_at:new Date().toISOString()};
  const query=revision===0?db.from('life_plans').insert({...row,user_id:uid}):
    db.from('life_plans').update(row).eq('user_id',uid).eq('revision',revision);
  const {data,error}=await query.select('revision').maybeSingle();
  if(error&&error.code!=='23505')throw error;
  if(!data)throw new LifeApiError('STALE_PLAN','Плани змінилися на іншому пристрої. Онови й повтори зміни.',409);
  return data;
}
