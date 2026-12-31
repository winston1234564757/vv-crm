import {singleExpense,type Entry,type JournalExpenses} from './journal';

type Project = {id:string; passport?:{budget_minor:number|null}|null};
type ProjectCost = {spent:number; remaining:number|null; entries:string[]};

// Journal IDs are unique in the plan. Goals and tasks can reference the same project.
export function projectCosts(projects:Project[], journal:Entry[], payments:JournalExpenses|null) {
  if (!payments) return null;
  const totals:Record<string,ProjectCost> = {};
  for (const p of projects) totals[p.id]={spent:0,remaining:p.passport?.budget_minor??null,entries:[]};
  for (const row of journal) {
    const total = row.expenseProject && totals[row.expenseProject];
    const payment = payments[row.id];
    if (!total || !singleExpense(row.kind) || !payment || payment.voided) continue;
    total.spent += payment.amount;
    if (!Number.isSafeInteger(total.spent)) return null;
    if (total.remaining!==null) total.remaining -= payment.amount;
    total.entries.push(row.id);
  }
  return totals;
}
