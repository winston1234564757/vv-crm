import { z } from 'zod';

export const adaptiveInput = z.object({
  endTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  busyMinutes: z.number().int().min(0).max(1440),
  strategicMinutes: z.number().int().min(0).max(480),
}).strict();

type Interval = { from: number; to: number };
const minute = 60_000;

export function adaptiveScenarios(now: number, end: number, occupied: Interval[], minimum: number) {
  const clipped = occupied
    .map(({from,to}) => ({from:Math.max(now,from),to:Math.min(end,to)}))
    .filter(({from,to}) => to > from)
    .sort((a,b) => a.from-b.from);

  let cursor = now;
  let available = 0;
  for (const {from,to} of clipped) {
    available += Math.max(0,from-cursor);
    cursor = Math.max(cursor,to);
  }
  const freeMinutes = Math.floor((available + Math.max(0,end-cursor))/minute);
  const protectedMinutes = Math.min(minimum,freeMinutes);
  const conflict = protectedMinutes < minimum;
  const remaining = freeMinutes-protectedMinutes;
  const scenarios = [
    {id:'balance',label:'Баланс',strategyMinutes:protectedMinutes+Math.floor(remaining/3)},
    {id:'income',label:'Дохід',strategyMinutes:protectedMinutes},
    {id:'strategic',label:'Стратегічний розвиток',strategyMinutes:protectedMinutes+Math.floor(remaining*2/3)},
  ].map(option => ({...option,flexibleMinutes:freeMinutes-option.strategyMinutes}));
  return {freeMinutes,strategicMinutes:protectedMinutes,conflict,scenarios};
}
