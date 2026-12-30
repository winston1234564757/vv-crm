import {it,expect} from 'vitest';
import {emptyPlan, planSchema, pendingIdeas, preservePlanFields, reviewIn72Hours} from '../life/domain/plan';
import {projectPassportSchema, projectScope, projectTemplate} from '../life/domain/project-passport';

const original = projectPassportSchema.parse({
  result:'', next_action:'', metric:'', pause_reason:'', notes:'private',
  criteria:['A','A','B'].map(title=>({title,done:true})), stages:[{title:'Launch',done:true}],
  baseline:['A','B','C'], budget_minor:12345, hidden:['budget'], fields:[{label:'Users',value:'10'}],
  later:[{title:'Next',done:false}],
});

it('matches duplicates once each and ignores progress and order',()=>{
  expect(projectScope(original.criteria,original.baseline)).toEqual({added:[1],removed:['C']});
  expect(projectScope(original.criteria,['B','A','A'])).toEqual({added:[],removed:[]});
  expect(projectScope(original.criteria)).toEqual({added:[],removed:[]});
});
it('preserves deferred ideas from older clients and excludes started projects',()=>{
  const now=Date.parse('2027-03-27T08:00:00Z');
  const idea={name:'Test', id:crypto.randomUUID(),reviewAt:reviewIn72Hours(now)};
  expect(idea.reviewAt-now).toBe(259200000);
  const incubator={limit:4,ideas:[idea]};
  const stored=planSchema.parse({...emptyPlan,incubator});
  expect(preservePlanFields(emptyPlan,stored).incubator).toEqual(incubator);
  expect(pendingIdeas(incubator,[])).toEqual([idea]);
  expect(pendingIdeas(incubator,[{id:idea.id}])).toEqual([]);
  expect(planSchema.safeParse({...emptyPlan,incubator:{...incubator,limit:0}}).success).toBe(false);
  expect(planSchema.safeParse({...emptyPlan,incubator:{...incubator,ideas:[idea,idea]}}).success).toBe(false);
});
it('copies only structure and clears checklist progress',()=>{
  const fresh=projectPassportSchema.parse(projectTemplate(original));
  expect([...fresh.criteria,...fresh.stages].every(c=>!c.done)).toBe(true);
  expect(fresh.fields).toEqual([{label:'Users',value:''}]);
  expect(fresh.hidden).toEqual(['budget']);
  expect(fresh.budget_minor).toBeNull();
  expect(fresh).not.toHaveProperty('notes');
  expect(fresh).not.toHaveProperty('baseline');
  expect(fresh).not.toHaveProperty('later');
  expect(original.budget_minor).toBe(12345);
});
it('rejects unknown sections, empty labels and oversized lists',()=>{
  for (const change of [{hidden:['x']},{hidden:['stages','stages']},{fields:[{label:'  ',value:''}]},
    {baseline:Array(51).fill('A')},{later:Array(51).fill(original.criteria[0])}]) {
    expect(projectPassportSchema.safeParse({...original,...change}).success).toBe(false);
  }
});
