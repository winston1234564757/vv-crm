import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LifeApiError } from '@/lib/life/api/response';

const { mocks } = vi.hoisted(() => ({
  mocks: {
    requireLifeApiUser: vi.fn(),
    listTasks: vi.fn(),
    getTaskDetail: vi.fn(),
    createTask: vi.fn(),
    updateTask: vi.fn(),
    deleteTask: vi.fn(),
    listProjects: vi.fn(),
    createProject: vi.fn(),
    updateProject: vi.fn(),
    deleteProject: vi.fn(),
    getOrCreateSettings: vi.fn(),
    getTodayData: vi.fn(),
  },
}));

vi.mock('@/lib/life/auth', () => ({
  requireLifeApiUser: mocks.requireLifeApiUser,
}));
vi.mock('@/lib/life/services/tasks', () => ({
  listTasks: mocks.listTasks,
  getTaskDetail: mocks.getTaskDetail,
  createTask: mocks.createTask,
  updateTask: mocks.updateTask,
  deleteTask: mocks.deleteTask,
}));
vi.mock('@/lib/life/services/projects', () => ({
  listProjects: mocks.listProjects,
  createProject: mocks.createProject,
  updateProject: mocks.updateProject,
  deleteProject: mocks.deleteProject,
}));
vi.mock('@/lib/life/services/today', () => ({
  getTodayData: mocks.getTodayData,
}));
vi.mock('@/lib/life/services/settings', () => ({
  getOrCreateSettings: mocks.getOrCreateSettings,
}));

import { GET as tasksGET, POST as tasksPOST } from '@/app/api/life/tasks/route';
import {
  GET as taskGET,
  PATCH as taskPATCH,
  DELETE as taskDELETE,
} from '@/app/api/life/tasks/[id]/route';
import { GET as projectsGET, POST as projectsPOST } from '@/app/api/life/projects/route';
import {
  PATCH as projectPATCH,
  DELETE as projectDELETE,
} from '@/app/api/life/projects/[id]/route';
import { GET as todayGET } from '@/app/api/life/today/route';

const TASK_ID = '11111111-1111-4111-8111-111111111111';
const NEXT_TASK_ID = '33333333-3333-4333-8333-333333333333';
const PROJECT_ID = '22222222-2222-4222-8222-222222222222';
const PARENT_ID = '44444444-4444-4444-8444-444444444444';
const fakeSupabase = { __fake: true };

function jsonRequest(url: string, method: string, body?: unknown): Request {
  return new Request(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function routeContext(id: string) {
  return { params: Promise.resolve({ id }) };
}

function makeTask(overrides: Record<string, unknown> = {}) {
  return {
    id: TASK_ID,
    user_id: 'u1',
    project_id: null,
    parent_task_id: null,
    title: 'Підготувати звіт',
    notes: null,
    status: 'todo',
    priority: 0,
    due_date: null,
    remind_at: null,
    scheduled_start: null,
    scheduled_end: null,
    recurrence_rule: null,
    recurrence_series_id: null,
    recurrence_anchor_date: null,
    completed_at: null,
    sort_order: 0,
    created_at: '2026-12-26T00:00:00.000Z',
    updated_at: '2026-12-26T00:00:00.000Z',
    deleted_at: null,
    ...overrides,
  };
}

function makeProject(overrides: Record<string, unknown> = {}) {
  return {
    id: PROJECT_ID,
    user_id: 'u1',
    name: 'Проєкт',
    color: null,
    sort_order: 0,
    archived_at: null,
    created_at: '2026-12-26T00:00:00.000Z',
    updated_at: '2026-12-26T00:00:00.000Z',
    deleted_at: null,
    ...overrides,
  };
}

function makeTodayData(date: string) {
  return {
    date,
    tasks_due: [],
    tasks_overdue: [],
    tasks_no_date: [],
    time_blocks: [],
    finance_summary: null,
    recurring_due: [],
    debts_upcoming: [],
    net_worth_summary: null,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireLifeApiUser.mockResolvedValue({
    supabase: fakeSupabase,
    user: { id: 'u1' },
    accessToken: 'token',
  });
  mocks.getOrCreateSettings.mockResolvedValue({
    settings: { user_id: 'u1', timezone: 'Europe/Kyiv', week_starts_on: 1 },
    systemCategories: { debt_payment_category_id: 'c1', debt_return_category_id: 'c2' },
  });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('life task routes auth', () => {
  it('returns 401 UNAUTHENTICATED when auth fails on GET /api/life/tasks', async () => {
    mocks.requireLifeApiUser.mockRejectedValueOnce(
      new LifeApiError('UNAUTHENTICATED', 'Потрібна авторизація', 401),
    );

    const res = await tasksGET(new Request('http://localhost/api/life/tasks'));

    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error.code).toBe('UNAUTHENTICATED');
    expect(mocks.listTasks).not.toHaveBeenCalled();
  });

  it('returns 401 UNAUTHENTICATED on GET /api/life/today when auth fails', async () => {
    mocks.requireLifeApiUser.mockRejectedValueOnce(
      new LifeApiError('UNAUTHENTICATED', 'Потрібна авторизація', 401),
    );

    const res = await todayGET(new Request('http://localhost/api/life/today'));

    expect(res.status).toBe(401);
    expect((await res.json()).error.code).toBe('UNAUTHENTICATED');
    expect(mocks.getTodayData).not.toHaveBeenCalled();
  });
});

describe('life tasks collection route', () => {
  it('returns 400 VALIDATION_ERROR with title field error on invalid POST body', async () => {
    const res = await tasksPOST(
      jsonRequest('http://localhost/api/life/tasks', 'POST', { id: TASK_ID, title: '' }),
    );

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(body.error.fieldErrors.title).toBeTruthy();
    expect(mocks.createTask).not.toHaveBeenCalled();
  });

  it('returns 400 VALIDATION_ERROR when recurrence_rule has no due_date', async () => {
    const res = await tasksPOST(
      jsonRequest('http://localhost/api/life/tasks', 'POST', {
        id: TASK_ID,
        title: 'Повторювана',
        recurrence_rule: { freq: 'daily', interval: 1 },
      }),
    );

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(body.error.fieldErrors.due_date).toBeTruthy();
    expect(mocks.createTask).not.toHaveBeenCalled();
  });

  it('returns 201 with task on POST and passes the parsed payload to createTask', async () => {
    const createdTask = makeTask();
    mocks.createTask.mockResolvedValueOnce({ task: createdTask, created: true });
    const payload = {
      id: TASK_ID,
      title: ' Підготувати звіт ',
      due_date: '2026-12-27',
      priority: 2,
      project_id: PROJECT_ID,
    };

    const res = await tasksPOST(jsonRequest('http://localhost/api/life/tasks', 'POST', payload));

    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ data: { task: createdTask } });
    expect(mocks.createTask).toHaveBeenCalledWith(fakeSupabase, 'u1', {
      ...payload,
      title: 'Підготувати звіт',
    });
  });

  it('returns 200 when POST repeats an existing task idempotently', async () => {
    const existing = makeTask();
    mocks.createTask.mockResolvedValueOnce({ task: existing, created: false });

    const res = await tasksPOST(
      jsonRequest('http://localhost/api/life/tasks', 'POST', { id: TASK_ID, title: 'Задача' }),
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ data: { task: existing } });
  });

  it('returns 409 CONFLICT when POST conflicts with a foreign or deleted id', async () => {
    mocks.createTask.mockRejectedValueOnce(
      new LifeApiError('CONFLICT', 'Задачу з таким ідентифікатором уже створено', 409),
    );

    const res = await tasksPOST(
      jsonRequest('http://localhost/api/life/tasks', 'POST', { id: TASK_ID, title: 'Задача' }),
    );

    expect(res.status).toBe(409);
    expect((await res.json()).error.code).toBe('CONFLICT');
  });

  it('parses query filters for GET /api/life/tasks', async () => {
    const tasks = [makeTask()];
    mocks.listTasks.mockResolvedValueOnce(tasks);
    const url =
      `http://localhost/api/life/tasks?project_id=${PROJECT_ID}` +
      `&parent_task_id=${PARENT_ID}&status=todo&from=2026-12-01&to=2026-12-31`;

    const res = await tasksGET(new Request(url));

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ data: { tasks } });
    expect(mocks.listTasks).toHaveBeenCalledWith(fakeSupabase, 'u1', {
      project_id: PROJECT_ID,
      parent_task_id: PARENT_ID,
      status: 'todo',
      from: '2026-12-01',
      to: '2026-12-31',
    });
  });

  it('rejects invalid query filters with 400 VALIDATION_ERROR', async () => {
    const res = await tasksGET(
      new Request('http://localhost/api/life/tasks?project_id=not-a-uuid&from=2026-13-40'),
    );

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(body.error.fieldErrors.project_id).toBeTruthy();
    expect(body.error.fieldErrors.from).toBeTruthy();
    expect(mocks.listTasks).not.toHaveBeenCalled();
  });
});

describe('life task detail route', () => {
  it('returns task and subtasks on GET /api/life/tasks/[id]', async () => {
    const task = makeTask({ project_id: PROJECT_ID });
    const subtasks = [makeTask({ id: PARENT_ID, parent_task_id: TASK_ID, project_id: PROJECT_ID })];
    mocks.getTaskDetail.mockResolvedValueOnce({ task, subtasks });

    const res = await taskGET(
      new Request(`http://localhost/api/life/tasks/${TASK_ID}`),
      routeContext(TASK_ID),
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ data: { task, subtasks } });
    expect(mocks.getTaskDetail).toHaveBeenCalledWith(fakeSupabase, 'u1', TASK_ID);
  });

  it('returns 404 NOT_FOUND when the task service throws NOT_FOUND', async () => {
    mocks.getTaskDetail.mockRejectedValueOnce(
      new LifeApiError('NOT_FOUND', 'Задачу не знайдено', 404),
    );

    const res = await taskGET(
      new Request(`http://localhost/api/life/tasks/${TASK_ID}`),
      routeContext(TASK_ID),
    );

    expect(res.status).toBe(404);
    expect((await res.json()).error.code).toBe('NOT_FOUND');
  });

  it('returns 400 VALIDATION_ERROR for an invalid uuid param without calling services', async () => {
    const res = await taskGET(
      new Request('http://localhost/api/life/tasks/not-a-uuid'),
      routeContext('not-a-uuid'),
    );

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(body.error.fieldErrors.id).toBeTruthy();
    expect(mocks.getTaskDetail).not.toHaveBeenCalled();
  });

  it('returns task and next_task on PATCH /api/life/tasks/[id]', async () => {
    const task = makeTask({ status: 'done', completed_at: '2026-12-26T10:00:00.000Z' });
    const nextTask = makeTask({ id: NEXT_TASK_ID, due_date: '2026-12-27' });
    mocks.updateTask.mockResolvedValueOnce({ task, next_task: nextTask });

    const res = await taskPATCH(
      jsonRequest(`http://localhost/api/life/tasks/${TASK_ID}`, 'PATCH', { status: 'done' }),
      routeContext(TASK_ID),
    );

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.task).toEqual(task);
    expect(body.data).toHaveProperty('next_task', nextTask);
    expect(mocks.updateTask).toHaveBeenCalledWith(fakeSupabase, 'u1', TASK_ID, { status: 'done' });
  });

  it('returns next_task null on PATCH when no next occurrence was generated', async () => {
    const task = makeTask();
    mocks.updateTask.mockResolvedValueOnce({ task, next_task: null });

    const res = await taskPATCH(
      jsonRequest(`http://localhost/api/life/tasks/${TASK_ID}`, 'PATCH', { title: 'Нова назва' }),
      routeContext(TASK_ID),
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ data: { task, next_task: null } });
  });

  it('rejects an empty PATCH body with 400 VALIDATION_ERROR', async () => {
    const res = await taskPATCH(
      jsonRequest(`http://localhost/api/life/tasks/${TASK_ID}`, 'PATCH', {}),
      routeContext(TASK_ID),
    );

    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe('VALIDATION_ERROR');
    expect(mocks.updateTask).not.toHaveBeenCalled();
  });

  it('rejects invalid uuid on PATCH with 400 VALIDATION_ERROR', async () => {
    const res = await taskPATCH(
      jsonRequest('http://localhost/api/life/tasks/bad-id', 'PATCH', { title: 'Нова назва' }),
      routeContext('bad-id'),
    );

    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe('VALIDATION_ERROR');
    expect(mocks.updateTask).not.toHaveBeenCalled();
  });

  it('returns 200 with deleted flag on DELETE /api/life/tasks/[id]', async () => {
    mocks.deleteTask.mockResolvedValueOnce(undefined);

    const res = await taskDELETE(
      new Request(`http://localhost/api/life/tasks/${TASK_ID}`, { method: 'DELETE' }),
      routeContext(TASK_ID),
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ data: { deleted: true } });
    expect(mocks.deleteTask).toHaveBeenCalledWith(fakeSupabase, 'u1', TASK_ID);
  });

  it('rejects invalid uuid on DELETE with 400 VALIDATION_ERROR', async () => {
    const res = await taskDELETE(
      new Request('http://localhost/api/life/tasks/bad-id', { method: 'DELETE' }),
      routeContext('bad-id'),
    );

    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe('VALIDATION_ERROR');
    expect(mocks.deleteTask).not.toHaveBeenCalled();
  });
});

describe('life projects routes', () => {
  it('returns projects on GET /api/life/projects', async () => {
    const projects = [makeProject()];
    mocks.listProjects.mockResolvedValueOnce(projects);

    const res = await projectsGET(new Request('http://localhost/api/life/projects'));

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ data: { projects } });
    expect(mocks.listProjects).toHaveBeenCalledWith(fakeSupabase, 'u1');
  });

  it('returns 201 on created project and 200 on idempotent repeat', async () => {
    const project = makeProject();
    mocks.createProject.mockResolvedValueOnce({ project, created: true });

    const created = await projectsPOST(
      jsonRequest('http://localhost/api/life/projects', 'POST', {
        id: PROJECT_ID,
        name: 'Проєкт',
      }),
    );
    expect(created.status).toBe(201);
    expect(await created.json()).toEqual({ data: { project } });

    mocks.createProject.mockResolvedValueOnce({ project, created: false });
    const repeated = await projectsPOST(
      jsonRequest('http://localhost/api/life/projects', 'POST', {
        id: PROJECT_ID,
        name: 'Проєкт',
      }),
    );
    expect(repeated.status).toBe(200);
    expect(await repeated.json()).toEqual({ data: { project } });
  });

  it('returns 400 VALIDATION_ERROR with name field error on invalid project POST', async () => {
    const res = await projectsPOST(
      jsonRequest('http://localhost/api/life/projects', 'POST', {
        id: PROJECT_ID,
        name: '   ',
      }),
    );

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(body.error.fieldErrors.name).toBeTruthy();
    expect(mocks.createProject).not.toHaveBeenCalled();
  });

  it('returns 400 VALIDATION_ERROR on invalid project POST id', async () => {
    const res = await projectsPOST(
      jsonRequest('http://localhost/api/life/projects', 'POST', { id: 'bad', name: 'Проєкт' }),
    );

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(body.error.fieldErrors.id).toBeTruthy();
  });

  it('returns 200 with updated project on PATCH /api/life/projects/[id]', async () => {
    const project = makeProject({ archived_at: '2026-12-26T12:00:00.000Z' });
    mocks.updateProject.mockResolvedValueOnce(project);

    const res = await projectPATCH(
      jsonRequest(`http://localhost/api/life/projects/${PROJECT_ID}`, 'PATCH', {
        name: 'Нова назва',
        archived: true,
      }),
      routeContext(PROJECT_ID),
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ data: { project } });
    expect(mocks.updateProject).toHaveBeenCalledWith(fakeSupabase, 'u1', PROJECT_ID, {
      name: 'Нова назва',
      archived: true,
    });
  });

  it('returns 404 NOT_FOUND on PATCH when the project is missing', async () => {
    mocks.updateProject.mockRejectedValueOnce(
      new LifeApiError('NOT_FOUND', 'Проєкт не знайдено', 404),
    );

    const res = await projectPATCH(
      jsonRequest(`http://localhost/api/life/projects/${PROJECT_ID}`, 'PATCH', { name: 'X' }),
      routeContext(PROJECT_ID),
    );

    expect(res.status).toBe(404);
    expect((await res.json()).error.code).toBe('NOT_FOUND');
  });

  it('rejects invalid uuid on PATCH /api/life/projects/[id] with 400 VALIDATION_ERROR', async () => {
    const res = await projectPATCH(
      jsonRequest('http://localhost/api/life/projects/bad-id', 'PATCH', { name: 'X' }),
      routeContext('bad-id'),
    );

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(body.error.fieldErrors.id).toBeTruthy();
    expect(mocks.updateProject).not.toHaveBeenCalled();
  });

  it('returns 200 with deleted flag on DELETE /api/life/projects/[id]', async () => {
    mocks.deleteProject.mockResolvedValueOnce(undefined);

    const res = await projectDELETE(
      new Request(`http://localhost/api/life/projects/${PROJECT_ID}`, { method: 'DELETE' }),
      routeContext(PROJECT_ID),
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ data: { deleted: true } });
    expect(mocks.deleteProject).toHaveBeenCalledWith(fakeSupabase, 'u1', PROJECT_ID);
  });

  it('returns 409 ARCHIVE_REQUIRED when deleting a project with active tasks', async () => {
    mocks.deleteProject.mockRejectedValueOnce(
      new LifeApiError(
        'ARCHIVE_REQUIRED',
        'Спочатку архівуйте або перенесіть задачі проєкту',
        409,
      ),
    );

    const res = await projectDELETE(
      new Request(`http://localhost/api/life/projects/${PROJECT_ID}`, { method: 'DELETE' }),
      routeContext(PROJECT_ID),
    );

    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.error.code).toBe('ARCHIVE_REQUIRED');
    expect(body.error.message).toBe('Спочатку архівуйте або перенесіть задачі проєкту');
  });

  it('rejects invalid uuid on DELETE /api/life/projects/[id] with 400 VALIDATION_ERROR', async () => {
    const res = await projectDELETE(
      new Request('http://localhost/api/life/projects/bad-id', { method: 'DELETE' }),
      routeContext('bad-id'),
    );

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(body.error.fieldErrors.id).toBeTruthy();
    expect(mocks.deleteProject).not.toHaveBeenCalled();
  });
});

describe('life today route', () => {
  it('calls getTodayData with the date from query and timezone from settings', async () => {
    const data = makeTodayData('2026-12-26');
    mocks.getTodayData.mockResolvedValueOnce(data);

    const res = await todayGET(
      new Request('http://localhost/api/life/today?date=2026-12-26'),
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ data });
    expect(mocks.getOrCreateSettings).toHaveBeenCalledWith(fakeSupabase, 'u1');
    expect(mocks.getTodayData).toHaveBeenCalledWith(
      fakeSupabase,
      'u1',
      'Europe/Kyiv',
      '2026-12-26',
    );
  });

  it('defaults the date to today in the settings timezone', async () => {
    vi.useFakeTimers();
    // 22:30 UTC on Dec 26 is already 00:30 on Dec 27 in Europe/Kyiv (UTC+2 in winter).
    vi.setSystemTime(new Date('2026-12-26T22:30:00.000Z'));
    const data = makeTodayData('2026-12-27');
    mocks.getTodayData.mockResolvedValueOnce(data);

    const res = await todayGET(new Request('http://localhost/api/life/today'));

    expect(res.status).toBe(200);
    expect(mocks.getTodayData).toHaveBeenCalledWith(
      fakeSupabase,
      'u1',
      'Europe/Kyiv',
      '2026-12-27',
    );
    expect((await res.json()).data.date).toBe('2026-12-27');
  });

  it('rejects an invalid date query with 400 VALIDATION_ERROR', async () => {
    const res = await todayGET(
      new Request('http://localhost/api/life/today?date=2026-02-30'),
    );

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(body.error.fieldErrors.date).toBeTruthy();
    expect(mocks.getTodayData).not.toHaveBeenCalled();
  });
});
