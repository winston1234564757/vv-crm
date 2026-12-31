import {utcIsoToZonedLocalInput} from './dates';

type Scheduled={id:string;title:string;scheduled_start:string|null;scheduled_end:string|null};
type Slot={taskId:string;label:string;start:string;end:string};
export type DayEvent={id:string;label:string;range:string;start:string;fixed:boolean};

export function fixedEvents(blocks:Scheduled[],today:string,zone:string,now:number):DayEvent[]{
  return blocks.flatMap(t=>{
    if(!t.scheduled_start||!t.scheduled_end||!(Date.parse(t.scheduled_end)>now)
      ||!(Date.parse(t.scheduled_start)<Date.parse(t.scheduled_end)))return [];
    const from=utcIsoToZonedLocalInput(t.scheduled_start,zone);
    const to=utcIsoToZonedLocalInput(t.scheduled_end,zone);
    const start=from.slice(0,10)<today?'00:00':from.slice(11,16);
    const end=to.slice(0,10)>today?'24:00':to.slice(11,16);
    return [{id:t.id,label:t.title,start,range:start+'–'+end,fixed:true}];
  });
}

export function agendaPreview(fixed:DayEvent[],suggestions:Slot[],quiet:boolean){
  const byStart=(a:DayEvent,b:DayEvent)=>a.start.localeCompare(b.start)||Number(b.fixed)-Number(a.fixed);
  const required=[...fixed].sort(byStart).slice(0,3);
  const flexible=quiet?[]:suggestions.map(t=>({
    id:t.taskId,label:t.label,range:t.start+'–'+t.end,start:t.start,fixed:false,
  })).sort(byStart).slice(0,3-required.length);
  return [...required,...flexible].sort(byStart);
}

export function durationLabel(minutes:number){
  return [minutes>=60?Math.floor(minutes/60)+' год':'',minutes%60||minutes===0?minutes%60+' хв':''].filter(Boolean).join(' ');
}
