import { describe, expect, it } from 'vitest';
import catalog from '../../../apps/life-os/app/src/main/assets/entry-forms.json';
import {entryNames, entrySchema, blankDetails, areaKinds, type Entry} from '../life/domain/journal';
import {areaOverview} from '../life/domain/area-overview';
import {emptyPlan, preservePlanFields} from '../life/domain/plan';

const person:Entry={id:'11111111-1111-4111-8111-111111111111',area:'people',kind:'person',
  title:'Тест',text:'',day:'2027-01-01',archived:false,completed:'',due:'',facts:{birthday:'1991-09-10',phone:'+380000000000'}};
const todo:Entry={...person,id:'22222222-2222-4222-8222-222222222222',title:'Віддати книгу',kind:'promise',
  due:'2027-01-02',facts:undefined,detail:{...blankDetails,card:person.id}};
const board={...emptyPlan,journal:[person,todo]};
describe('Life OS · сценарії сфер',()=>{
  it('має сценарій для кожного типу обох платформ',()=>{
    expect(Object.keys(catalog).sort()).toEqual(Object.keys(entryNames).sort());
    for(const [kind,form] of Object.entries(catalog)){
      expect(form.title.length).toBeGreaterThan(0);
      expect(form.action.length).toBeGreaterThan(0);
      expect(form.note.length).toBeGreaterThan(0);
      expect(Object.keys(form.fields).length).toBeLessThanOrEqual(16);
      if(kind==='fuel')expect(areaKinds.car).toContain(kind);
    }
  });
  it('зберігає профіль при оновленні зі старого клієнта й дозволяє очистити поля',()=>{
    expect(entrySchema.safeParse(person).success).toBe(true);
    expect(entrySchema.safeParse({...person,facts:{birthday:'2025-02-29'}}).success).toBe(false);
    for(const facts of [undefined,{}]){
      const next=preservePlanFields({...board,journal:[{...person,facts},todo]},board);
      expect(next.journal?.[0].facts).toEqual(facts??person.facts);
    }
  });
  it('у людини й у плані один ідентифікатор, завершення прибирає обіцянку',()=>{
    const queue=(row:Entry)=>areaOverview({...board,journal:[person,row]},todo.due,[]).find(a=>a.area==='people')!;
    expect(queue(todo).today).toBe(1);
    expect(queue(todo).queue[0]).toMatchObject({id:todo.id,due:todo.due,title:'Тест · Віддати книгу'});
    expect(queue({...todo,completed:todo.due}).queue).toEqual([]);
    expect(areaOverview(board,todo.due,[{id:todo.id,status:'done',title:todo.title}]).find(a=>a.area==='people')!.queue).toEqual([]);
  });
  it('зберігає обсяг і пробіг окремо від суми в копійках',()=>{
    const fuel={...person,area:'car',kind:'fuel',facts:{volume:'35,7',odometer:'230000'},estimate:150000};
    expect(entrySchema.parse(fuel)).toEqual(fuel);
  });
});
