import { dateInTimeZone } from './dates';
import { nextActions, type FocusTask } from './next-action';

export type ReturnPayment = {
  id: string;
  title: string;
  date: string;
  due: number;
};

type ReturnTask = Pick<FocusTask, 'id' | 'title'>;

export function returnOverview(
  tasks: FocusTask[],
  archived: ReadonlySet<string>,
  now: Date,
  zone: string,
  previousTaskId: string | null,
  payments: readonly ReturnPayment[] | null,
) {
  const date = dateInTimeZone(zone, now);
  const { ready } = nextActions(tasks, archived, now, zone);
  const available: ReturnTask[] = ready.map(({ task: { id, title } }) => ({ id, title }));
  const previous = available.find(task => task.id === previousTaskId) ?? null;

  const primary = previous ?? available[0] ?? null;
  return {
    date,
    previous,
    primary,
    alternatives: available.filter(task => task.id !== primary?.id).slice(0, 2),
    payments: payments?.filter(payment => payment.date === date) ?? null,
  };
}
