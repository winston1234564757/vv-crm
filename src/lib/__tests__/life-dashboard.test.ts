import {describe,expect,it} from 'vitest';
import {agendaPreview,durationLabel,fixedEvents} from '../life/domain/dashboard';
const task={id:'a',title:'Зустріч',scheduled_start:'2026-12-31T09:20:00Z',scheduled_end:'2026-12-31T09:45:00Z'};
const now=Date.parse('2026-12-31T07:00:00Z');
const blocks=fixedEvents([task],'2026-12-31','Europe/Kyiv',now);
const suggestions=['09','10','11','12'].map(h=>({taskId:'',label:h,start:h+':00',end:h+':15'}));
describe('dashboard agenda',()=>{
  it('keeps fixed commitments visible even when many suggestions come first',()=>{
    const shown=agendaPreview(blocks,suggestions,false);
    expect(shown.map(s=>s.start)).toEqual(['09:00','10:00','11:20']);
    expect(shown[2]).toMatchObject({fixed:true,range:'11:20–11:45',id:'a'});
  });
  it('keeps fixed blocks and drops flexible ones during rest',()=>{
    expect(agendaPreview(blocks,suggestions,true)).toEqual(blocks);
  });
  it('skips ended and malformed events and clips an overnight block to the local day',()=>{
    const overnight={...task,scheduled_start:'2026-12-30T20:20:00Z'};
    const ended={...task,scheduled_start:'2026-12-31T06:30:00Z',scheduled_end:new Date(now).toISOString()};
    expect(fixedEvents([overnight,ended,{...task,scheduled_end:null}],'2026-12-31','Europe/Kyiv',now)
      .map(e=>e.range)).toEqual(['00:00–11:45']);
  });
  it('shows human durations including an empty window',()=>{
    expect([0,5,60,95,600].map(durationLabel)).toEqual(['0 хв','5 хв','1 год','1 год 35 хв','10 год']);
  });
});
