export const postponementReasons = {
  customers: 'Клієнти',
  tired: 'Втома',
  unclear: 'Не знаю, з чого почати',
  not_needed: 'Уже не треба',
} as const;

export type PostponementReason = keyof typeof postponementReasons;

export function needsPostponementReview(task: {
  status: string;
  priority: number;
  postponement_count?: number;
  postponement_reason?: PostponementReason | null;
}): boolean {
  return task.status === 'todo' && task.priority === 3 &&
    (task.postponement_count ?? 0) >= 3 && !task.postponement_reason;
}
