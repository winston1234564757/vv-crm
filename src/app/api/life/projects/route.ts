import { errorResponse, ok } from '@/lib/life/api/response';
import { requireLifeApiUser } from '@/lib/life/auth';
import { createProject, listProjects } from '@/lib/life/services/projects';
import { projectCreateSchema } from '@/lib/life/validation/tasks';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const { supabase, user } = await requireLifeApiUser(request);
    const projects = await listProjects(supabase, user.id);
    return ok({ projects });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const { supabase, user } = await requireLifeApiUser(request);
    const input = projectCreateSchema.parse(await request.json().catch(() => ({})));
    const { project, created } = await createProject(supabase, user.id, input);
    return ok({ project }, created ? 201 : 200);
  } catch (error) {
    return errorResponse(error);
  }
}
