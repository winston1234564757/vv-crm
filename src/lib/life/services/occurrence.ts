import {createHash} from 'node:crypto';
import {z} from 'zod';
import {isValidIsoDate} from '../domain/dates';

// One primary key on both clients, even after a lost response or a restart.
export function occurrenceId(recurringId:string,day:string){
  const id=z.string().uuid().parse(recurringId).toLowerCase();
  const date=z.string().refine(isValidIsoDate).parse(day);
  const hex=createHash('sha256').update('life-recurring/'+id+'/'+date).digest('hex');
  return [hex.slice(0,8),hex.slice(8,12),'8'+hex.slice(13,16),'a'+hex.slice(17,20),hex.slice(20,32)].join('-');
}
