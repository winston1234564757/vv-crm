import { errorResponse, LifeApiError, ok } from '@/lib/life/api/response';
import { requireLifeApiUser } from '@/lib/life/auth';
import { deleteProject, updateProject } from '@/lib/life/services/projects';
import { idSchema, projectUpdateSchema } from '@/lib/life/validation/tasks';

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

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const { supabase, user } = await requireLifeApiUser(request);
    const { id } = await context.params;
    const projectId = parseId(id);
    const input = projectUpdateSchema.parse(await request.json().catch(() => ({})));
    const project = await updateProject(supabase, user.id, projectId, input);
    return ok({ project });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const { supabase, user } = await requireLifeApiUser(request);
    const { id } = await context.params;
    const projectId = parseId(id);
    await deleteProject(supabase, user.id, projectId);
    return ok({ deleted: true });
  } catch (error) {
    return errorResponse(error);
  }
}
