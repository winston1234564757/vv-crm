import { z } from 'zod';
import { isValidIsoDate } from './dates';

const checklist = z.array(z.object({
  title: z.string().trim().min(1).max(200),
  done: z.boolean(),
}).strict()).max(50);

export const passportSections = {
  description: 'Опис', budget: 'Бюджет', resources: 'Ресурси', risks: 'Ризики',
  notes: 'Рішення й нотатки', stages: 'Етапи', fields: 'Власні поля',
};
export type PassportSection = keyof typeof passportSections;
const section = z.enum(Object.keys(passportSections) as [PassportSection, ...PassportSection[]]);
export const projectPassportSchema = z.object({
  result: z.string().trim().max(1500),
  criteria: checklist,
  stages: checklist,
  budget_minor: z.number().int().nonnegative().max(1e12).nullable(),
  next_action: z.string().trim().max(500),
  pause_reason: z.string().trim().max(500),
  metric: z.string().trim().max(500),
  description: z.string().trim().max(1500).optional(),
  deadline: z.string().refine(value => value === '' || isValidIsoDate(value)).optional(),
  resources: z.string().trim().max(1500).optional(),
  risks: z.string().trim().max(1500).optional(),
  notes: z.string().trim().max(1500).optional(),
  hidden: z.array(section).max(7).refine(keys => new Set(keys).size === keys.length).optional(),
  baseline: z.array(z.string().trim().min(1).max(200)).max(50).optional(),
  later: checklist.optional(),
  fields: z.array(z.object({
    label: z.string().trim().min(1).max(60), value: z.string().trim().max(500),
  }).strict()).max(12).optional(),
}).strict();

export type ProjectPassport = z.infer<typeof projectPassportSchema>;

export const layoutSchema=z.object({
  id:z.string().uuid(),name:z.string().trim().min(1).max(60),
  fields:z.array(z.string().trim().min(1).max(60)).max(12),
  stages:z.array(z.string().trim().min(1).max(200)).max(50),
  criteria:z.array(z.string().trim().min(1).max(200)).max(50),
  hidden:z.array(section).max(7).refine(s=>new Set(s).size===s.length),
}).strict();
export type PassportLayout=z.infer<typeof layoutSchema>;
export const basicLayouts:PassportLayout[]=[
  {id:'370b58ef-1646-42aa-a540-20c71002e610',name:'Перевірка бізнес-ідеї',
    fields:['Проблема','Для кого','Очікувана віддача','Межа витрат на перевірку'],hidden:[],
    stages:['Дослідження','Пробний запуск','Рішення'],criteria:['Зібрано відгуки','Рішення зафіксовано']},
  {id:'370b58ef-1646-42aa-a540-20c71002e611',name:'Ремонт',
    fields:['Виконавець','Гарантія'],hidden:[],stages:['Огляд','Кошторис','Роботи','Приймання'],
    criteria:['Узгоджено вартість','Результат оглянуто','Витрати записано']},
  {id:'370b58ef-1646-42aa-a540-20c71002e612',name:'Опанувати навичку',
    fields:['Початковий рівень','Практика','Як перевірю результат'],hidden:['budget'],
    stages:['Вибір матеріалів','Практика','Самоперевірка'],criteria:['Є самостійна робота']},
];

export function projectTemplate(source: ProjectPassport): ProjectPassport {
  const reset = (rows: ProjectPassport['criteria']) => rows.map(({ title }) => ({ title, done: false }));
  return {
    result: '', budget_minor: null, next_action: '', metric: '', pause_reason: '',
    criteria: reset(source.criteria), stages: reset(source.stages),
    hidden: [...(source.hidden ?? [])], fields: source.fields?.map(({ label }) => ({ label, value: '' })) ?? [],
  };
}

// Match duplicate titles one by one. Checking an item or reordering it never changes scope.
export function projectScope(criteria: ProjectPassport['criteria'], baseline: string[] = []) {
  const removed = [...baseline];
  const added: number[] = [];
  if (baseline.length) criteria.forEach(({ title }, index) => {
    const pos = removed.indexOf(title.trim());
    if (pos >= 0) removed.splice(pos, 1);
    else if (title.trim()) added.push(index);
  });
  return { added, removed };
}
