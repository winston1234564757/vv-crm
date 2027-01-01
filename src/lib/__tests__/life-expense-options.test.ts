import { expect, it } from 'vitest';
import examples from '../../../tests/fixtures/life-os/expense-options.json';
import {
  expenseOptions,
  expenseCatalog,
  categoryKey,
  resolveSelectedCategoryOption,
} from '../life/domain/expense-options';

const coffee = { id: 'coffee', name: 'Кава', kind: 'expense', archived_at: null, is_system: false };
it('offers 20 starter expenses without protected categories or duplicates', () => {
  const names = expenseOptions([], []).map(o=>categoryKey(o.name));
  expect(new Set(names).size).toBe(20);
  expect(names).not.toContain(categoryKey('Погашення боргів'));
  expect(names).not.toContain(categoryKey('Невраховані витрати'));
  expect(expenseCatalog).toHaveLength(20);
});
it('preserves existing names, ranks by posted use and suppresses archived presets', () => {
  const items = expenseOptions([
    coffee,{...coffee, id:'health',name:"Здоров'я"},
    {...coffee, id:'old', name:'  ДІМ ',archived_at:'2026-01-01'},
    {...coffee, id:'sys', name:'Погашення боргів',is_system:true},
    {...coffee, id:'income', name:'Дохід',kind:'income'}
  ], ['coffee','coffee','coffee','health','sys','income',null]);
  expect(items.filter(o=>o.uses || o.name==='Пальне')).toEqual(examples);
  expect(items).toHaveLength(19);
  expect(items.some(o=>['Дім','Здоров’я','Погашення боргів','Дохід'].includes(o.name))).toBe(false);
});
it('normalizes spacing, case, and apostrophes without conflating arbitrary names', () => {
  expect(categoryKey("  ЗДОРОВʼЯ ")).toBe(categoryKey("Здоров’я"));
  expect(categoryKey('Кава')).not.toBe(categoryKey('Кава з молоком'));
});

it('resolves existing categories, catalog presets, custom names, and fallback cleanly', () => {
  const items = expenseOptions([coffee], []);
  expect(resolveSelectedCategoryOption('coffee', items)).toEqual({
    id: 'coffee',
    name: 'Кава',
    isNew: false,
  });
  expect(resolveSelectedCategoryOption('preset:Комунальні послуги', items)).toEqual({
    id: null,
    name: 'Комунальні послуги',
    isNew: true,
  });
  expect(resolveSelectedCategoryOption('preset:Охорона гаража', items)).toEqual({
    id: null,
    name: 'Охорона гаража',
    isNew: true,
  });
  expect(resolveSelectedCategoryOption('', items)).toEqual({
    id: items[0].id,
    name: items[0].name,
    isNew: items[0].id === null,
  });
});
