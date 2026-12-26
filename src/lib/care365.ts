import { z } from "zod";

export const parts = {display:"Дисплей",battery:"Акумулятор"} as const;
export const tiers = {standard:"Стандарт",optimal:"Оптимальний",original:"Оригінал"} as const;
export const cover = {
 display:"Замінимо, якщо розіб’єте екран або він працюватиме з дефектами.",
 battery:"Замінимо за вашим бажанням, незалежно від зносу.",
};
export const policy = "Одна заміна кожної обраної деталі протягом 365 днів із дня видачі. За погоджений клас доплати немає. За вищий клас сплачуєте лише попередньо узгоджену різницю.";
export const kindSchema = z.enum(["display","battery"]);
export const tierSchema = z.enum(["standard","optimal","original"]);
export type CarePart = keyof typeof parts;
export type CareTier = keyof typeof tiers;
export type CareDevice = {id:string;type:string;brand:string|null;model:string|null;storage:string|null;color:string|null;price:number};
export const priceSchema=z.number().int().positive().max(2147483647);
export const offerSchema=z.object({
  device_id:z.string().uuid(),kind:kindSchema,tier:tierSchema,price:priceSchema,
  model_id:z.string(),model_label:z.string(),revision:z.number().int().positive(),
  active:z.boolean(),changed_at:z.string(),current:z.boolean()
});
export type CareOffer=z.infer<typeof offerSchema>;
export type CarePrice={kind:CarePart;tier:CareTier;price:number};
export type CareReference={id:string;label:string;category:string;brand:string;aliases?:readonly string[];entry?:import("./repair-supplement").RepairEntry};
export type CareEstimate={part:number;work:number;recommended:number};
export type CareWorkspace={devices:CareDevice[];models:CareReference[];offers:CareOffer[];owner:boolean;ready:boolean};
export function publicCarePrices(rows:CareOffer[]):CarePrice[]{
  return rows.filter(r=>r.active && r.current).map(({kind,tier,price})=>({kind,tier,price}));
}

export function careUpgrade(included:CareTier,selected:CareTier,difference:number,confirmed:boolean) {
  const rank={standard:0,optimal:1,original:2};
  if(selected===included) return 0;
  if(rank[selected]<rank[included] || !confirmed || !Number.isSafeInteger(difference) || difference<0) return null;
  return difference;
}

/** Calendar days in the Kyiv time zone. The day of handover is day one. */
export function careCoverage(issuedAt:Date,now:Date) {
  const fmt=new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Kyiv",year:"numeric",month:"2-digit",day:"2-digit"});
  const start=fmt.format(issuedAt);
  const today=fmt.format(now);
  const lastDay=new Date(Date.parse(start+"T00:00:00Z")+364*86400000).toISOString().slice(0,10);
  return {start,lastDay,valid:now>=issuedAt && today<=lastDay};
}
