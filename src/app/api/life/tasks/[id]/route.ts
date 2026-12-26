import { errorResponse, LifeApiError, ok } from '@/lib/life/api/response';
import { requireLifeApiUser } from '@/lib/life/auth';
import { deleteTask, getTaskDetail, updateTask } from '@/lib/life/services/tasks';
import { idSchema, taskUpdateSchema } from '@/lib/life/validation/tasks';

export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ id: string }> };

function parseId(value: string): string {
  const result = idSchema.safeParse(value);
  if (!result.success) {
    throw new LifeApiError('VALIDATION_ERROR', 'Некоректний ідентифікатор', 400, {
      id: 'Некоректний ідентифікатор',
    });
  }
  return result.data;
}

export async function GET(request: Request, context: RouteContext) {
  try {
    const { supabase, user } = await requireLifeApiUser(request);
    const { id } = await context.params;
    const taskId = parseId(id);
    const { task, subtasks } = await getTaskDetail(supabase, user.id, taskId);
    return ok({ task, subtasks });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const { supabase, user } = await requireLifeApiUser(request);
    const { id } = await context.params;
    const taskId = parseId(id);
    const input = taskUpdateSchema.parse(await request.json().catch(() => ({})));
    const { task, next_task } = await updateTask(supabase, user.id, taskId, input);
    return ok({ task, next_task });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const { supabase, user } = await requireLifeApiUser(request);
    const { id } = await context.params;
    const taskId = parseId(id);
    await deleteTask(supabase, user.id, taskId);
    return ok({ deleted: true });
  } catch (error) {
    return errorResponse(error);
  }
}
