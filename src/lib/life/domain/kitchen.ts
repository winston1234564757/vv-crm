import {z} from 'zod';
import {isValidIsoDate} from './dates';
import type {Entry} from './journal';

const id=z.string().uuid();
const distinct=(rows:{id:string}[])=>new Set(rows.map(e=>e.id)).size===rows.length;
export const kitchenSchema=z.object({
  stock:z.array(z.object({id,name:z.string().trim().min(1).max(80),qty:z.number().positive().max(1e6),
    unit:z.string().trim().max(12)}).strict()).max(160).refine(distinct),
  menu:z.array(z.object({id,recipe:id,day:z.string().refine(isValidIsoDate),portions:z.number().int().min(1).max(100),
    packed:z.boolean()}).strict()).max(180).refine(distinct),
}).strict();
export type Kitchen=z.infer<typeof kitchenSchema>;
export const emptyKitchen:Kitchen={stock:[],menu:[]};

const starters=[
  {title:'Вівсянка з яблуком',minutes:12,equipment:'Каструля, плита',parts:[['Вівсяні пластівці',100,'г'],['Молоко',400,'мл'],['Яблуко',1,'шт']],
    text:'Нагрій молоко на середньому вогні. Додай пластівці й вари на малому вогні 5–7 хвилин або за інструкцією на пачці. Помішуй. Паралельно натри яблуко. Зніми з плити, накрий на 2 хвилини й додай яблуко. Молоко можна замінити водою.'},
  {title:'Гречка з грибами',minutes:30,equipment:'Каструля, сковорода, плита',parts:[['Гречка',150,'г'],['Печериці',200,'г'],['Цибуля',1,'шт'],['Олія',15,'мл']],
    text:'Промий гречку, додай 320 мл води й доведи до кипіння. Вари під кришкою на малому вогні 15–18 хвилин, дай постояти ще 5. Паралельно обсмаж нарізану цибулю на олії 3 хвилини, додай нарізані гриби й готуй на середньому вогні 8–10 хвилин. Змішай із гречкою. Замість грибів можна взяти терту моркву.'},
  {title:'Паста з квасолею',minutes:20,equipment:'Каструля, сковорода, плита',parts:[['Макарони',180,'г'],['Квасоля консервована',200,'г'],['Томати у власному соку',250,'г']],
    text:'Відвари макарони в киплячій воді за інструкцією на пачці. Паралельно прогрій томати на сковороді на середньому вогні 5 хвилин. Додай промиту квасолю або готовий нут і тушкуй ще 4 хвилини. Злий воду з макаронів, змішай із соусом і прогрій разом хвилину.'},
] as const;
function normalized(name:string,unit:string){
  const u=unit.toLowerCase().replace(/\.$/,'').trim();
  const base=u==='кг'?'г':u==='л'?'мл':u;
  return {key:JSON.stringify([name.trim().replace(/\s+/g,' ').toLocaleLowerCase('uk'),base]),unit:base,factor:base===u?1:1000};
}
const rounded=(n:number)=>Math.round(n*1e6)/1e6;
export function kitchenPreview(plan:{journal?:Entry[];kitchen?:Kitchen},today:string){
  const {stock,menu}=plan.kitchen??emptyKitchen;
  const recipes=plan.journal?.filter(e=>e.kind==='recipe'&&!e.archived)??[];
  const samples:Entry[]=starters.map((s,index)=>({
    id:'85179a5b-db86-4baa-a93a-3c781df53ba'+index,area:'kitchen',kind:'recipe',title:s.title,day:today,text:s.text,
    value:2,due:'',archived:false,completed:'',cook:{equipment:s.equipment,minutes:s.minutes,priced:''},
    ingredients:s.parts.map(([name,qty,unit])=>({name,qty,unit})),
  }));
  function calculate(rows:{recipe:string;portions:number}[]){
    const needed=new Map<string,{name:string;qty:number;unit:string}>();
    let missing=0;
    for(const row of rows){
      const e=recipes.find(r=>r.id===row.recipe);
      if(!e?.value||!e.ingredients?.length){missing++;continue}
      for(const p of e.ingredients){
        const {key,unit,factor}=normalized(p.name,p.unit);
        const qty=(needed.get(key)?.qty??0)+p.qty*factor*row.portions/e.value;
        needed.set(key,{name:p.name,unit,qty});
      }
    }
    const remaining:Kitchen['stock']=[];
    const used:{name:string;qty:number;unit:string}[]=[];
    for(const p of stock){
      const {key,factor}=normalized(p.name,p.unit);
      const requirement=needed.get(key);
      if(!requirement){remaining.push(p);continue}
      const amount=Math.min(p.qty*factor,requirement.qty);
      requirement.qty-=amount;
      if(amount>0)used.push({name:p.name,qty:rounded(amount),unit:requirement.unit});
      const qty=rounded(p.qty-amount/factor);
      if(qty>0)remaining.push({...p,qty});
    }
    const buy=[...needed.values()].map(p=>({...p,qty:rounded(p.qty)})).filter(p=>p.qty>0);
    return {buy,used,remaining,missing};
  }
  return {...calculate(menu.filter(m=>!m.packed)),samples,ready:recipes.filter(r=>{
    const result=calculate([{recipe:r.id,portions:r.value??1}]);
    return !result.missing&&!result.buy.length;
  }).map(r=>r.id)};
}
export type KitchenPreview=ReturnType<typeof kitchenPreview>;
