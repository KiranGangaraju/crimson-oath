import type { NestExpressApplication } from '@nestjs/platform-express';
import type { PrismaService } from '../src/database/prisma.service';
import { ADMIN, type Client, createApp, provisionUser, signedIn } from './helpers';

describe('Projects and tasks (integration)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let admin: Client;
  let owner: Client;
  let editor: Client;
  let viewer: Client;
  let outsider: Client;
  let editorId: string;
  let viewerId: string;
  let outsiderId: string;
  let ownerId: string;
  let projectId: string;

  const idOf = async (client: Client) => (await client.get('/auth/me').expect(200)).body.data.id as string;
  const columnIds = async (client: Client, status: string) => {
    const board = await client.get(`/projects/${projectId}/board`).expect(200);
    return (board.body.data.columns as { status: string; tasks: { id: string }[] }[]).find((c) => c.status === status)!.tasks.map((t) => t.id);
  };

  beforeAll(async () => {
    ({ app, prisma } = await createApp());
    admin = await signedIn(app, ADMIN.email, ADMIN.password);
    owner = await provisionUser(app, admin, 'member', 'pia.owner@vellum.test');
    editor = await provisionUser(app, admin, 'member', 'eli.editor@vellum.test');
    viewer = await provisionUser(app, admin, 'member', 'vic.viewer@vellum.test');
    outsider = await provisionUser(app, admin, 'member', 'oz.outsider@vellum.test');
    [ownerId, editorId, viewerId, outsiderId] = await Promise.all([idOf(owner), idOf(editor), idOf(viewer), idOf(outsider)]);
  });
  afterAll(async () => app.close());

  it('creates a project, makes the creator an owner and notifies added members', async () => {
    const res = await owner
      .post('/projects', {
        name: 'Moonlit Garden',
        key: 'mgd',
        description: 'Redesign the garden',
        color: 'violet',
        members: [
          { userId: editorId, role: 'EDITOR' },
          { userId: viewerId, role: 'VIEWER' },
        ],
      })
      .expect(201);
    projectId = res.body.data.id;
    expect(res.body.data).toMatchObject({ key: 'MGD', name: 'Moonlit Garden', color: 'violet', status: 'ACTIVE', myRole: 'OWNER', canManage: true, canEditTasks: true, memberCount: 3, progress: 0 });
    expect(res.body.data.members[0]).toMatchObject({ role: 'OWNER', user: { id: ownerId } });

    const notes = await prisma.notification.findMany({ where: { type: 'project.added', link: `/projects/${projectId}` } });
    expect(notes.map((n) => n.userId).sort()).toEqual([editorId, viewerId].sort());

    const activity = await prisma.activityLog.findFirst({ where: { action: 'project.created', entityId: projectId } });
    expect(activity?.actorId).toBe(ownerId);
  });

  it('validates keys and rejects duplicates with 409', async () => {
    const clash = await editor.post('/projects', { name: 'Clash', key: 'MGD', color: 'ocean' }).expect(409);
    expect(clash.body.error.details[0].field).toBe('key');
    await editor.post('/projects', { name: 'Bad key', key: 'M1', color: 'ocean' }).expect(400);
    await editor.post('/projects', { name: 'Bad colour', key: 'BADC', color: '#fff' }).expect(400);
    await editor.post('/projects', { name: 'Mass assign', key: 'MASS', color: 'ocean', taskCounter: 99 }).expect(400);
  });

  it('hides projects from non-members with 404 and lists them for members', async () => {
    await outsider.get(`/projects/${projectId}`).expect(404);
    await outsider.get(`/projects/${projectId}/board`).expect(404);
    await outsider.patch(`/projects/${projectId}`, { name: 'Hijack' }).expect(404);
    await outsider.post(`/projects/${projectId}/tasks`, { title: 'Sneaky' }).expect(404);
    const list = await outsider.get('/projects?pageSize=100').expect(200);
    expect(list.body.data.find((p: { id: string }) => p.id === projectId)).toBeUndefined();

    const mine = await viewer.get('/projects?scope=mine&search=moonlit').expect(200);
    expect(mine.body.data.map((p: { id: string }) => p.id)).toContain(projectId);
    expect(mine.body.meta.total).toBeGreaterThanOrEqual(1);
    await admin.get(`/projects/${projectId}`).expect(200);
  });

  it('numbers tasks, notifies assignees and keeps viewers read-only', async () => {
    const first = await editor.post(`/projects/${projectId}/tasks`, { title: 'Plant moss', assigneeId: viewerId, priority: 'HIGH', labels: [' Garden '], dueDate: '2099-05-01' }).expect(201);
    expect(first.body.data).toMatchObject({ key: 'MGD-1', number: 1, status: 'TODO', priority: 'HIGH', labels: ['garden'], dueDate: '2099-05-01', canEdit: true });
    const second = await owner.post(`/projects/${projectId}/tasks`, { title: 'Build bridge' }).expect(201);
    expect(second.body.data.key).toBe('MGD-2');

    const note = await prisma.notification.findFirst({ where: { userId: viewerId, type: 'task.assigned' } });
    expect(note?.link).toBe(`/projects/${projectId}?task=${first.body.data.id}`);

    await viewer.post(`/projects/${projectId}/tasks`, { title: 'Nope' }).expect(403);
    await viewer.patch(`/tasks/${first.body.data.id}`, { title: 'Nope' }).expect(403);
    await viewer.put(`/tasks/${first.body.data.id}/position`, { status: 'DONE' }).expect(403);
    await viewer.delete(`/tasks/${first.body.data.id}`).expect(403);
    const read = await viewer.get(`/tasks/${first.body.data.id}`).expect(200);
    expect(read.body.data.canEdit).toBe(false);
    await outsider.get(`/tasks/${first.body.data.id}`).expect(404);

    await editor.post(`/projects/${projectId}/tasks`, { title: 'Outside assignee', assigneeId: outsiderId }).expect(400);
  });

  it('updates tasks partially and notifies a new assignee', async () => {
    const created = await owner.post(`/projects/${projectId}/tasks`, { title: 'Hang lanterns' }).expect(201);
    const id = created.body.data.id as string;
    const updated = await owner.patch(`/tasks/${id}`, { assigneeId: editorId, description: 'Paper ones', status: 'IN_PROGRESS' }).expect(200);
    expect(updated.body.data).toMatchObject({ title: 'Hang lanterns', description: 'Paper ones', status: 'IN_PROGRESS', assignee: { id: editorId } });
    expect(await prisma.notification.count({ where: { userId: editorId, type: 'task.assigned', link: { contains: id } } })).toBe(1);

    const cleared = await owner.patch(`/tasks/${id}`, { assigneeId: null, dueDate: null, description: '' }).expect(200);
    expect(cleared.body.data).toMatchObject({ assignee: null, dueDate: null, description: null });
    await owner.patch(`/tasks/${id}`, { reporterId: outsiderId }).expect(400);

    const mine = await viewer.get('/tasks/mine').expect(200);
    expect(mine.body.data.map((t: { key: string }) => t.key)).toContain('MGD-1');
    expect(mine.body.data[0].project).toMatchObject({ id: projectId, key: 'MGD' });
  });

  it('moves tasks with fractional positions and tracks completion', async () => {
    const ids: string[] = [];
    for (const title of ['A', 'B', 'C']) {
      ids.push((await editor.post(`/projects/${projectId}/tasks`, { title, status: 'IN_REVIEW' }).expect(201)).body.data.id);
    }
    const [a, b, c] = ids as [string, string, string];
    expect(await columnIds(editor, 'IN_REVIEW')).toEqual([a, b, c]);

    // C to the top, then A between C and B.
    await editor.put(`/tasks/${c}/position`, { status: 'IN_REVIEW', beforeId: a }).expect(200);
    expect(await columnIds(editor, 'IN_REVIEW')).toEqual([c, a, b]);
    await editor.put(`/tasks/${b}/position`, { status: 'IN_REVIEW', afterId: c, beforeId: a }).expect(200);
    expect(await columnIds(editor, 'IN_REVIEW')).toEqual([c, b, a]);

    const done = await editor.put(`/tasks/${a}/position`, { status: 'DONE' }).expect(200);
    expect(done.body.data.status).toBe('DONE');
    expect(done.body.data.completedAt).not.toBeNull();
    const reopened = await editor.put(`/tasks/${a}/position`, { status: 'TODO' }).expect(200);
    expect(reopened.body.data.completedAt).toBeNull();

    // Anchors must be in the target column.
    await editor.put(`/tasks/${c}/position`, { status: 'DONE', beforeId: b }).expect(400);
    expect(await prisma.activityLog.count({ where: { action: 'task.moved', entityId: a } })).toBe(2);

    const filtered = await editor.get(`/projects/${projectId}/board?search=MGD-1&priority=HIGH`).expect(200);
    expect(filtered.body.data.filtered).toBe(true);
    expect(filtered.body.data.columns.flatMap((col: { tasks: { key: string }[] }) => col.tasks.map((t) => t.key))).toEqual(['MGD-1']);

    const page = await editor.get(`/projects/${projectId}/tasks?pageSize=2&sortBy=number&sortOrder=asc`).expect(200);
    expect(page.body.data.map((t: { number: number }) => t.number)).toEqual([1, 2]);
    expect(page.body.meta.total).toBeGreaterThanOrEqual(6);
  });

  it('threads comments with author-only edits and notifies the assignee and reporter', async () => {
    const task = (await owner.post(`/projects/${projectId}/tasks`, { title: 'Koi pond', assigneeId: editorId }).expect(201)).body.data;
    const comment = await editor.post(`/tasks/${task.id}/comments`, { body: 'Ordered the stones' }).expect(201);
    expect(comment.body.data).toMatchObject({ body: 'Ordered the stones', canEdit: true, canDelete: true, author: { id: editorId } });
    expect(await prisma.notification.count({ where: { userId: ownerId, type: 'task.commented', link: { contains: task.id } } })).toBe(1);

    await viewer.post(`/tasks/${task.id}/comments`, { body: 'Viewer says hi' }).expect(403);
    await owner.patch(`/tasks/${task.id}/comments/${comment.body.data.id}`, { body: 'Hijacked' }).expect(403);
    const edited = await editor.patch(`/tasks/${task.id}/comments/${comment.body.data.id}`, { body: 'Ordered 40 stones' }).expect(200);
    expect(edited.body.data.body).toBe('Ordered 40 stones');

    const thread = await viewer.get(`/tasks/${task.id}/comments`).expect(200);
    expect(thread.body.data).toHaveLength(1);
    expect(thread.body.data[0]).toMatchObject({ canEdit: false, canDelete: false });

    await viewer.delete(`/tasks/${task.id}/comments/${comment.body.data.id}`).expect(403);
    await owner.delete(`/tasks/${task.id}/comments/${comment.body.data.id}`).expect(204);
    await outsider.get(`/tasks/${task.id}/comments`).expect(404);
  });

  it('replaces members, requires an owner and protects settings', async () => {
    await editor.patch(`/projects/${projectId}`, { name: 'Editor rename' }).expect(403);
    await editor.put(`/projects/${projectId}/members`, { members: [{ userId: editorId, role: 'OWNER' }] }).expect(403);
    await owner.put(`/projects/${projectId}/members`, { members: [{ userId: editorId, role: 'EDITOR' }] }).expect(422);
    await owner.put(`/projects/${projectId}/members`, { members: [{ userId: ownerId, role: 'OWNER' }, { userId: ownerId, role: 'EDITOR' }] }).expect(400);

    const res = await owner
      .put(`/projects/${projectId}/members`, {
        members: [
          { userId: ownerId, role: 'OWNER' },
          { userId: editorId, role: 'EDITOR' },
          { userId: outsiderId, role: 'VIEWER' },
        ],
      })
      .expect(200);
    expect(res.body.data.memberCount).toBe(3);
    expect(await prisma.notification.count({ where: { userId: outsiderId, type: 'project.added' } })).toBe(1);
    await outsider.get(`/projects/${projectId}`).expect(200);
    await viewer.get(`/projects/${projectId}`).expect(404);
    expect((await viewer.get('/tasks/mine').expect(200)).body.data.find((t: { project: { id: string } }) => t.project.id === projectId)).toBeUndefined();
  });

  it('archives, unarchives and deletes', async () => {
    const archived = await owner.patch(`/projects/${projectId}`, { status: 'ARCHIVED', color: 'gold' }).expect(200);
    expect(archived.body.data).toMatchObject({ status: 'ARCHIVED', color: 'gold', canEditTasks: false });
    await editor.post(`/projects/${projectId}/tasks`, { title: 'While archived' }).expect(422);
    const archivedList = await owner.get('/projects?status=ARCHIVED').expect(200);
    expect(archivedList.body.data.map((p: { id: string }) => p.id)).toContain(projectId);
    await owner.patch(`/projects/${projectId}`, { status: 'ACTIVE' }).expect(200);
    expect(await prisma.activityLog.count({ where: { action: 'project.archived', entityId: projectId } })).toBe(2);

    await editor.delete(`/projects/${projectId}`).expect(403);
    await owner.delete(`/projects/${projectId}`).expect(204);
    await owner.get(`/projects/${projectId}`).expect(404);
    expect(await prisma.task.count({ where: { projectId } })).toBe(0);
  });
});
