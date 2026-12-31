import {describe,it,expect} from 'vitest';
import {emptyPlan, type Plan} from '../life/domain/plan';
import {type Entry} from '../life/domain/journal';
import {blankDetails} from '../life/domain/journal';
import {areaOverview} from '../life/domain/area-overview';

const today='2027-01-02';
const base:Entry={id:'a',area:'car',kind:'defect',title:'Сервіс',day:today,archived:false,text:'',due:'',completed:''};
const read=(journal:Entry[],extra:Partial<Plan>={})=>areaOverview({...emptyPlan,journal,...extra},today,[]);
describe('area overview',()=>{
  it('includes all nine areas even before the first entry',()=>{
    const rows=read([]);
    expect(new Set(rows.map(r=>r.area)).size).toBe(9);
    expect(rows.every(r=>!r.queue.length&&r.latest===null&&r.week.length===7)).toBe(true);
    expect(new Set(rows.map(r=>r.summary)).size).toBe(9);
    expect(rows.find(r=>r.area==='kitchen')?.summary).toContain('рецепт');
  });
  it('ranks overdue, today, priorities and undated work without changing the board',()=>{
    const entries:Entry[]=[base,{...base,id:'b',area:'people',kind:'promise',due:today},
      {...base,id:'c',area:'home',kind:'repair',due:'2026-12-31'}];
    const rows=read(entries,{visions:[{area:'growth',priority:true,current:'',one:'',three:'',five:'',reflection:'',goalId:''}]});
    expect(rows.slice(0,4).map(r=>r.area)).toEqual(['home','people','growth','car']);
    expect(rows[0].overdue).toBe(1);
    expect(rows[1].today).toBe(1);
    expect(entries[0]).toEqual(base);
  });
  it('uses the current linked task even for an undated note, skips archived, done and cancelled',()=>{
    const journal=['a','b','c','d','e','f'].map((id):Entry=>({...base,id,kind:id==='b'?'note':'defect',
      archived:id==='f',completed:id==='e'?today:'',due:id==='b'?'':'2026-12-31'}));
    const tasks=['todo','todo','done','cancelled'].map((status,i)=>({id:journal[i].id,title:'Крок '+i,status,due_date:i===1?today:null}));
    const [row]=areaOverview({...emptyPlan,journal},today,tasks);
    expect(row.queue.map(s=>[s.id,s.title,s.due])).toEqual([['b','Крок 1',today],['a','Крок 0','']]);
    expect(row.overdue).toBe(0);
    expect(row.summary).toContain('дефектів 1');
  });
  it('counts seven local dates across years, excludes archived and future records',()=>{
    const entries=['2026-12-26','2026-12-27','2027-01-01',today,'2027-01-03'].map((day,i):Entry=>({
      ...base,day,id:String(i),area:'growth',kind:'practice',value:15,archived:i===2}));
    const row=read(entries,{habits:[{id:'h',title:'Вправа',area:'growth',days:[today]}]}).find(s=>s.area==='growth')!;
    expect(row.week).toEqual([1,0,0,0,0,0,1]);
    expect(row.latest?.day).toBe(today);
    expect(row.summary).toContain('30 хв');
    expect(row.habitsDone).toBe(1);
    expect(row.queue).toEqual([]);
  });
  it('preserves an explicit zero step count',()=>{
    const row=read([],{measurements:[{day:today,grams:null,steps:0,energy:4,training:null,sleep:null,note:''}]}).find(s=>s.area==='health')!;
    expect(row.summary).toBe('Кроки сьогодні · 0 · Енергія · 4/5');
  });
  it('shows the person and only upcoming dates within seven days',()=>{
    const card:Entry={...base,area:'people',kind:'person',title:'Контакт'};
    const action:Entry={...card,kind:'occasion',title:'Річниця',id:'b',due:'2027-01-08',detail:{...blankDetails,card:card.id}};
    const row=read([card,action,{...action,id:'c',due:'2027-01-09'}]).find(r=>r.area==='people')!;
    expect(row.queue[0].title).toBe('Контакт · Річниця');
    expect(row.summary).toContain('дат на 7 днів 1');
    expect(read([{...card,archived:true},action])[0].queue[0].title).toBe('Річниця');
  });
  it('keeps archived recipes off the dashboard and ignores tomorrow’s menu',()=>{
    const recipe:Entry={...base,kind:'recipe',area:'kitchen',title:'Рис',value:2};
    const menu={id:'m',day:today,recipe:'a',packed:false,portions:2};
    const row=read([recipe,{...recipe,id:'b',archived:true,title:'Суп'},{...recipe,id:'c',title:'Паста'}],
      {kitchen:{stock:[],menu:[menu,{...menu,id:'n',recipe:'b'},{...menu,id:'o',recipe:'c',day:'2027-01-03'}]}})
      .find(r=>r.area==='kitchen')!;
    expect(row.summary).toBe('Меню сьогодні · Рис · купити 0');
  });
  it('prefers a consolidated measurement over manual training and preserves the sleep log',()=>{
    const training:Entry={...base,area:'health',kind:'training',value:30};
    const row=read([training],{night:today,sleep:465,measurements:[{day:today,grams:null,steps:null,energy:null,
      training:45,sleep:null,note:''}]}).find(r=>r.area==='health')!;
    expect(row.summary).toBe('Сон 7 год 45 хв · Тренування 45 хв');
  });
});
