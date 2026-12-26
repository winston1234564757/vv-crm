import { errorResponse, ok } from '@/lib/life/api/response';
import { requireLifeApiUser } from '@/lib/life/auth';
import { createTask, listTasks } from '@/lib/life/services/tasks';
import { taskCreateSchema, taskQuerySchema } from '@/lib/life/validation/tasks';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const { supabase, user } = await requireLifeApiUser(request);
    const url = new URL(request.url);
    const query = taskQuerySchema.parse({
      project_id: url.searchParams.get('project_id') || undefined,
      parent_task_id: url.searchParams.get('parent_task_id') || undefined,
      status: url.searchParams.get('status') || undefined,
      from: url.searchParams.get('from') || undefined,
      to: url.searchParams.get('to') || undefined,
    });
    const tasks = await listTasks(supabase, user.id, query);
    return ok({ tasks });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const { supabase, user } = await requireLifeApiUser(request);
    const input = taskCreateSchema.parse(await request.json().catch(() => ({})));
    const { task, created } = await createTask(supabase, user.id, input);
    return ok({ task }, created ? 201 : 200);
  } catch (error) {
    return errorResponse(error);
  }
}
