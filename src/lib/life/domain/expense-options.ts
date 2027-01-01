export const expenseCatalog = [
  'Продукти', 'Кава', 'Кафе й доставка', 'Дім', 'Оренда житла', 'Комунальні послуги',
  'Зв’язок та інтернет', 'Транспорт', 'Авто', 'Пальне', 'Здоров’я', 'Догляд за собою',
  'Одяг і взуття', 'Спорт', 'Освіта', 'Підписки', 'Дозвілля', 'Подарунки', 'Благодійність', 'Інше',
];

export function categoryKey(name: string) {
  return name.normalize('NFC').trim().toLowerCase().replace(/[’ʼ]/g, "'").replace(/\s+/g, ' ');
}

type Category = { id:string; name:string; kind:string; is_system:boolean; archived_at:string|null; deleted_at?:string|null };
export type ExpenseOption = { id:string|null; name:string; uses:number };

export function expenseOptions(categories: readonly Category[], postedIds: readonly (string|null)[]): ExpenseOption[] {
  return categoryOptions(categories, 'expense', expenseCatalog, postedIds);
}

export function incomeOptions(categories: readonly Category[]): ExpenseOption[] {
  return categoryOptions(categories, 'income', ['Зарплата', 'Підробіток', 'Оренда', 'Відсотки', 'Інші доходи'], []);
}

function categoryOptions(categories: readonly Category[], kind: 'expense' | 'income', catalog: string[], postedIds: readonly (string|null)[]) {
  const uses = new Map<string,number>();
  for (const id of postedIds) if (id) uses.set(id, (uses.get(id) ?? 0)+1);
  const existing = categories.filter(c => c.kind === kind && !c.deleted_at);
  const names = new Set(existing.map(c => categoryKey(c.name)));
  const options: ExpenseOption[] = existing.filter(c => !c.archived_at && !c.is_system)
    .map(c => ({id:c.id,name:c.name,uses:uses.get(c.id) ?? 0}));
  for (const name of catalog) {
    if (!names.has(categoryKey(name))) options.push({id:null,name,uses:0});
  }
  return options.sort((a,b) => b.uses - a.uses);
}

export type ResolvedCategoryOption = {
  id: string | null;
  name: string;
  isNew: boolean;
};

export function resolveSelectedCategoryOption(
  selectedKey: string,
  items: readonly ExpenseOption[],
): ResolvedCategoryOption | null {
  const matched = items.find((item) => (item.id ?? `preset:${item.name}`) === selectedKey);
  if (matched) {
    return { id: matched.id, name: matched.name, isNew: matched.id === null };
  }
  if (selectedKey.startsWith('preset:')) {
    const customName = selectedKey.slice('preset:'.length).trim();
    if (customName.length > 0) {
      const existingByName = items.find((item) => categoryKey(item.name) === categoryKey(customName));
      if (existingByName) {
        return {
          id: existingByName.id,
          name: existingByName.name,
          isNew: existingByName.id === null,
        };
      }
      return { id: null, name: customName, isNew: true };
    }
  }
  const fallback = items[0];
  if (!fallback) return null;
  return { id: fallback.id, name: fallback.name, isNew: fallback.id === null };
}
