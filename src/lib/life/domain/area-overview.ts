import {areaSchema, isAction, type Area, type Entry} from './journal';
import type {Plan} from './plan';
import {addDaysIso} from './recurrence';

type LinkedTask = {id:string; status:string; due_date?:string|null; title:string};
export type AreaStep = {id:string; title:string; due:string; linked:boolean};
export type AreaOverview = {
  area:Area; priority:boolean; queue:AreaStep[]; overdue:number; today:number;
  week:number[]; habitCount:number; habitsDone:number; summary:string;
  latest:{id:string; title:string; day:string}|null;
};

const prompts:Record<Area,string>={
  personal:'Що з цього дня хочеш запам’ятати?',
  money:'Що хочеш придбати й до якого дня?',
  shop:'Запиши тривалість зміни або рішення для команди.',
  health:'Додай заміри, рівень енергії або тренування.',
  kitchen:'Вибери рецепт і склади список покупок.',
  car:'Додай авто, пробіг або дату наступного сервісу.',
  home:'Познач кімнату й заплануй ремонт чи покупку.',
  people:'Кому обіцяв написати чи допомогти?',
  growth:'Що сьогодні практикував і скільки хвилин?',
};

function summaryFor(area:Area, entries:Entry[], queue:AreaStep[], plan:Plan, today:string, start:string) {
  const meals=area==='kitchen'?(plan.kitchen?.menu??[]).filter(row=>row.day===today):[];
  if(!entries.length && !meals.length && !(area==='health'&&(plan.measurements?.length||plan.night===today&&plan.sleep))){
    return plan.visions?.find(v=>v.area===area)?.current.trim() || prompts[area];
  }
  const count=(kind:string)=>entries.filter(e=>e.kind===kind).length;
  const week=entries.filter(e=>e.day>=start && e.day<=today);
  const totalValue=(kind:string)=>week.reduce((total,e)=>total+(e.kind===kind ? e.value??0 : 0),0);
  const active=new Map(queue.map(s=>[s.id,s]));
  const pending=(kind:string)=>entries.filter(e=>e.kind===kind && active.has(e.id)).length;
  const near=(kind:string)=>entries.filter(e=>{
    const due=active.get(e.id)?.due;
    return e.kind===kind&&due&&due>=today&&due<=addDaysIso(today,6);
  }).length;
  switch(area){
    case 'personal':return 'Щоденник сьогодні · '+week.filter(e=>e.day===today&&e.kind==='diary').length+' · перемог за 7 днів '+week.filter(e=>e.kind==='win').length;
    case 'money':return 'У списку бажань · '+pending('wish')+' · на 7 днів '+near('wish');
    case 'shop':return 'Зміни за 7 днів · '+totalValue('shift')+' год · рішень '+pending('decision')+' · делеговано '+pending('delegate');
    case 'health':{
      const m=plan.measurements?.find(m=>m.day===today);
      const energy=m?.energy??entries.find(e=>e.kind==='energy'&&e.day===today)?.value;
      const sleep=m?.sleep??(plan.night===today?plan.sleep:0);
      const training=m?.training??week.filter(e=>e.day===today&&e.kind==='training').reduce((n,e)=>n+(e.value??0),0);
      return [m?.steps!=null?'Кроки сьогодні · '+m.steps:null,energy?'Енергія · '+energy+'/5':null,
        sleep?'Сон '+Math.floor(sleep/60)+' год '+sleep%60+' хв':null,training?'Тренування '+training+' хв':null].filter(Boolean).join(' · ')
        || 'Днів із замірами за тиждень · '+(plan.measurements??[]).filter(m=>m.day>=start&&m.day<=today).length;
    }
    case 'kitchen':{
      const menu=meals.map(m=>entries.find(e=>e.id===m.recipe&&e.kind==='recipe')?.title).filter(Boolean);
      return (menu.length?'Меню сьогодні · '+menu.join(', '):'Рецептів '+count('recipe'))+' · купити '+pending('buy');
    }
    case 'car':{
      const last=entries.find(e=>e.kind==='service'&&e.day<=today&&e.value&&(!e.due||e.completed));
      return 'Авто '+count('vehicle')+' · дефектів '+pending('defect')+' · ремонтів у плані '+pending('repair')+
        (last&&count('vehicle')<=1?' · сервіс '+last.value+' км':'');
    }
    case 'home':return 'Купити '+pending('buy')+' · ремонтів '+pending('repair')+' · обслуговувань '+pending('upkeep');
    case 'people':return 'Обіцянок '+pending('promise')+' · зв’язатися '+pending('contact')+' · дат на 7 днів '+near('occasion');
    case 'growth':return 'Практика за 7 днів · '+totalValue('practice')+' хв · експериментів '+pending('experiment');
  }
}

// A linked task owns its deadline, including an explicit removal of the date.
export function areaOverview(plan:Plan,today:string,tasks:LinkedTask[]):AreaOverview[] {
  const links=new Map(tasks.map(t=>[t.id,t]));
  const days=Array.from({length:7},(_,i)=>addDaysIso(today,i-6));
  const data=areaSchema.options.map((area):AreaOverview=>{
    const entries=(plan.journal??[]).filter(e=>e.area===area&&!e.archived).sort((a,b)=>b.day.localeCompare(a.day));
    const queue=entries.flatMap(e=>{
      const task=links.get(e.id);
      if(task ? task.status!=='todo' : e.completed||!isAction(e))return [];
      const related=e.detail?.card&&entries.find(row=>row.id===e.detail?.card)?.title;
      const title=task?.title??(related?related+' · '+e.title:e.title);
      return [{id:e.id,title,due:task?.due_date===undefined?e.due:task.due_date??'',linked:!!task}];
    }).sort((a,b)=>(a.due||'9999-99-99').localeCompare(b.due||'9999-99-99'));
    const latest=entries.find(e=>e.day<=today);
    const habits=plan.habits.filter(h=>(h.area??'personal')===area);
    return {area,priority:!!plan.visions?.some(v=>v.area===area&&v.priority),
      queue,overdue:queue.filter(s=>s.due&&s.due<today).length,today:queue.filter(s=>s.due===today).length,
      week:days.map(d=>entries.filter(e=>e.day===d).length),
      habitCount:habits.length,habitsDone:habits.filter(h=>h.days.includes(today)).length,
      latest:latest?{id:latest.id,title:latest.title,day:latest.day}:null,
      summary:summaryFor(area,entries,queue,plan,today,days[0])};
  });
  const rank=(s:AreaOverview)=>s.overdue?0:s.today?1:s.priority?2:s.queue.length?3:4;
  return data.sort((a,b)=>rank(a)-rank(b)|| (a.queue[0]?.due||'9999-99-99').localeCompare(b.queue[0]?.due||'9999-99-99')||Number(b.priority)-Number(a.priority));
}
