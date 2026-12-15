/*
 * Fills a development database with realistic demo data across every module so the UI has something to show.
 * Usage (from apps/backend): pnpm db:demo [--promote "First Last"]
 *   --promote  makes the ACTIVE user with that name an Administrator.
 * Safe to re-run: it stops if the demo projects already exist. Refuses to run when NODE_ENV=production.
 */
import { createHash, randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import { ACTIVITY_ACTIONS, NOTIFICATION_TYPES, SYSTEM_ROLES } from '@vellum/shared';
import { PrismaClient } from '../src/generated/prisma/client';

if (existsSync('.env')) process.loadEnvFile('.env');

const DAY = 86_400_000;
const HOUR = 3_600_000;
const now = Date.now();
const ago = (days: number, hours = 0) => new Date(now - days * DAY - hours * HOUR);
/** A local wall-clock time `days` from today, e.g. at(1, 10, 30) = tomorrow 10:30. */
const at = (days: number, hour: number, minute = 0) => {
  const d = new Date(now + days * DAY);
  d.setHours(hour, minute, 0, 0);
  return d;
};
/** A calendar date (stored as @db.Date) `days` from today. */
const dateOnly = (days: number) => {
  const d = new Date(now + days * DAY);
  return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
};
/** All-day events run from 00:00 UTC of the first day to 00:00 UTC of the day after the last. */
const allDay = (firstDay: number, days = 1) => ({ startsAt: dateOnly(firstDay), endsAt: dateOnly(firstDay + days) });

const TEAM = [
  { firstName: 'Aiko', lastName: 'Tanaka', jobTitle: 'Design lead', department: 'Product', role: SYSTEM_ROLES.MANAGER },
  { firstName: 'Ren', lastName: 'Kurosawa', jobTitle: 'Backend engineer', department: 'Engineering', role: SYSTEM_ROLES.MEMBER },
  { firstName: 'Sora', lastName: 'Hayashi', jobTitle: 'QA engineer', department: 'Engineering', role: SYSTEM_ROLES.MEMBER },
  { firstName: 'Mei', lastName: 'Lin', jobTitle: 'Product manager', department: 'Product', role: SYSTEM_ROLES.MANAGER },
  { firstName: 'Daichi', lastName: 'Mori', jobTitle: 'Operations', department: 'Operations', role: SYSTEM_ROLES.MEMBER },
] as const;

async function main(): Promise<void> {
  if (process.env.NODE_ENV === 'production') throw new Error('Refusing to load demo data in production.');
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set');
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url, options: '-c timezone=UTC' }) });
  const storageDir = resolve(process.env.STORAGE_DIR ?? './storage');

  try {
    const roles = Object.fromEntries((await prisma.role.findMany({ select: { id: true, key: true } })).map((r) => [r.key, r.id]));

    // 1. Optional promotion.
    const promoteIdx = process.argv.indexOf('--promote');
    const promoteName = promoteIdx > -1 ? process.argv[promoteIdx + 1] : undefined;
    let me = null as null | { id: string; firstName: string };
    if (promoteName) {
      const [firstName, ...rest] = promoteName.split(' ');
      const matches = await prisma.user.findMany({ where: { firstName, lastName: rest.join(' '), status: 'ACTIVE' }, select: { id: true, firstName: true } });
      if (matches.length !== 1) throw new Error(`Expected exactly one ACTIVE user named "${promoteName}", found ${matches.length}.`);
      me = matches[0];
      await prisma.user.update({ where: { id: me.id }, data: { roleId: roles[SYSTEM_ROLES.ADMIN] } });
      // Revoke existing sessions so the new role takes effect on the next sign-in.
      await prisma.session.updateMany({ where: { userId: me.id, revokedAt: null }, data: { revokedAt: new Date() } });
      console.info(`Promoted ${promoteName} to Administrator.`);
    }

    if (await prisma.project.findUnique({ where: { key: 'CRIM' } })) {
      console.info('Demo data already present; nothing else to do.');
      return;
    }
    const admin = await prisma.user.findFirstOrThrow({ where: { role: { key: SYSTEM_ROLES.ADMIN }, status: 'ACTIVE' }, orderBy: { createdAt: 'asc' } });
    me ??= admin;

    // 2. Teammates (demo accounts without a password: they cannot sign in).
    const team: Record<string, string> = {};
    for (const [i, t] of TEAM.entries()) {
      const email = `${t.firstName.toLowerCase()}.${t.lastName.toLowerCase()}@vellum.demo`;
      const user = await prisma.user.upsert({
        where: { email },
        update: {},
        create: {
          email,
          firstName: t.firstName,
          lastName: t.lastName,
          jobTitle: t.jobTitle,
          department: t.department,
          status: 'ACTIVE',
          emailVerifiedAt: ago(40 - i),
          lastLoginAt: ago(i, 3),
          roleId: roles[t.role],
          createdAt: ago(40 - i),
        },
      });
      team[t.firstName] = user.id;
    }
    const { Aiko, Ren, Sora, Mei, Daichi } = team;

    const activity: { action: string; actorId: string; entityType: string; entityId: string; entityLabel: string; createdAt: Date; metadata?: object }[] = [];

    // 3. Documents (small real files written to storage).
    const categories = Object.fromEntries((await prisma.category.findMany()).map((c) => [c.name, c.id]));
    const docs = [
      { title: 'Battle plan Q1', ext: 'md', mime: 'text/markdown', owner: me.id, cat: 'Product', vis: 'WORKSPACE', days: 2, tags: ['roadmap', 'q1'], body: '# Battle plan Q1\n\n## Objectives\n- Ship Crimson Launch\n- Harden the Iron Gate\n- Migrate the shadow archive\n' },
      { title: 'Vendor contract – Kage Logistics', ext: 'txt', mime: 'text/plain', owner: Mei, cat: 'Contracts', vis: 'SHARED', days: 5, tags: ['vendor'], body: 'Master services agreement between Vellum and Kage Logistics.\nTerm: 12 months. Renewal: automatic.\n', review: 12 },
      { title: 'Budget forecast', ext: 'csv', mime: 'text/csv', owner: Daichi, cat: 'Finance', vis: 'WORKSPACE', days: 8, tags: ['budget'], body: 'month,planned,actual\nJan,42000,40150\nFeb,42000,44320\nMar,45000,43980\n', review: 20 },
      { title: 'Security incident playbook', ext: 'md', mime: 'text/markdown', owner: Ren, cat: 'Legal', vis: 'WORKSPACE', days: 12, tags: ['security', 'policy'], body: '# Incident playbook\n\n1. Contain\n2. Assess\n3. Notify\n4. Recover\n5. Review\n' },
      { title: 'Onboarding handbook', ext: 'md', mime: 'text/markdown', owner: Aiko, cat: 'People & Policy', vis: 'WORKSPACE', days: 18, tags: ['onboarding'], body: '# Welcome to the front line\n\nYour first week: accounts, tools, mentors.\n' },
      { title: 'Release checklist', ext: 'txt', mime: 'text/plain', owner: me.id, cat: 'Product', vis: 'PRIVATE', days: 1, tags: ['release'], body: '[ ] Freeze\n[ ] Smoke test\n[ ] Tag\n[ ] Announce\n' },
    ] as const;
    await mkdir(join(storageDir, 'documents'), { recursive: true });
    for (const d of docs) {
      const key = randomUUID();
      const bytes = Buffer.from(d.body, 'utf8');
      await mkdir(join(storageDir, 'documents', key.slice(0, 2)), { recursive: true });
      await writeFile(join(storageDir, 'documents', key.slice(0, 2), key), bytes);
      const slug = d.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      const doc = await prisma.document.create({
        data: {
          title: d.title,
          originalName: `${slug}.${d.ext}`,
          storageKey: key,
          extension: d.ext,
          mimeType: d.mime,
          size: BigInt(bytes.length),
          checksum: createHash('sha256').update(bytes).digest('hex'),
          visibility: d.vis,
          tags: [...d.tags],
          reviewDate: 'review' in d ? dateOnly(d.review) : null,
          ownerId: d.owner,
          categoryId: categories[d.cat] ?? null,
          createdAt: ago(d.days, 2),
          shares: d.vis === 'SHARED' ? { create: [{ userId: me.id }, { userId: Aiko }] } : undefined,
        },
      });
      activity.push({ action: ACTIVITY_ACTIONS.DOCUMENT_UPLOADED, actorId: d.owner, entityType: 'document', entityId: doc.id, entityLabel: d.title, createdAt: ago(d.days, 2) });
    }

    // 4. Projects, tasks and comments.
    type T = { title: string; status: 'TODO' | 'IN_PROGRESS' | 'IN_REVIEW' | 'DONE'; priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT'; assignee?: string; due?: number; labels?: string[]; comments?: [string, string][] };
    const projects: { key: string; name: string; color: string; description: string; owner: string; members: [string, 'OWNER' | 'EDITOR' | 'VIEWER'][]; status?: 'ARCHIVED'; days: number; tasks: T[] }[] = [
      {
        key: 'CRIM', name: 'Crimson Launch', color: 'crimson', owner: me.id, days: 20,
        description: 'Public launch of the new workspace: landing page, onboarding and the release itself.',
        members: [[me.id, 'OWNER'], [Aiko, 'EDITOR'], [Ren, 'EDITOR'], [Sora, 'EDITOR'], [Mei, 'VIEWER']],
        tasks: [
          { title: 'Finalise launch announcement copy', status: 'IN_PROGRESS', priority: 'HIGH', assignee: me.id, due: 1, labels: ['copy'], comments: [[Mei, 'Keep it under 120 words for the newsletter.'], [me.id, 'Draft two is in the shared doc.']] },
          { title: 'Fix sign-up email deliverability', status: 'IN_REVIEW', priority: 'URGENT', assignee: Ren, due: -1, labels: ['email', 'bug'], comments: [[Ren, 'Switched to Gmail SMTP; waiting on DMARC check.']] },
          { title: 'Design the blood-moon hero illustration', status: 'DONE', priority: 'MEDIUM', assignee: Aiko, due: -6, labels: ['design'] },
          { title: 'Load-test the document upload path', status: 'TODO', priority: 'HIGH', assignee: Sora, due: 4, labels: ['performance'] },
          { title: 'Write release notes', status: 'TODO', priority: 'MEDIUM', assignee: me.id, due: 6, labels: ['docs'] },
          { title: 'Onboarding checklist for new members', status: 'IN_PROGRESS', priority: 'MEDIUM', assignee: Aiko, due: 3, labels: ['onboarding'] },
          { title: 'Smoke test on staging', status: 'TODO', priority: 'URGENT', assignee: me.id, due: 2, labels: ['qa'] },
          { title: 'Set up error alerting', status: 'DONE', priority: 'HIGH', assignee: Ren, due: -3, labels: ['ops'] },
          { title: 'Pick launch date', status: 'DONE', priority: 'LOW', assignee: Mei, due: -10 },
        ],
      },
      {
        key: 'IRON', name: 'Iron Gate Security', color: 'slate', owner: Ren, days: 15,
        description: 'Encrypt API payloads, audit every request, and close the remaining OWASP findings.',
        members: [[Ren, 'OWNER'], [me.id, 'EDITOR'], [Sora, 'EDITOR'], [Daichi, 'VIEWER']],
        tasks: [
          { title: 'Rotate exposed SMTP credentials', status: 'TODO', priority: 'URGENT', assignee: me.id, due: 0, labels: ['security'], comments: [[Ren, 'Please do this before Friday.']] },
          { title: 'Pen-test the handshake endpoint', status: 'IN_PROGRESS', priority: 'HIGH', assignee: Sora, due: 5, labels: ['security', 'qa'] },
          { title: 'Add request logging retention policy', status: 'DONE', priority: 'MEDIUM', assignee: Ren, due: -2, labels: ['logs'] },
          { title: 'Review CSP for inline previews', status: 'IN_REVIEW', priority: 'MEDIUM', assignee: me.id, due: 3, labels: ['security'] },
          { title: 'Document the encryption design', status: 'TODO', priority: 'LOW', assignee: Ren, due: 9, labels: ['docs'] },
        ],
      },
      {
        key: 'SHDW', name: 'Shadow Archive Migration', color: 'violet', owner: Mei, days: 10,
        description: 'Move ten years of legacy files into the vault, tagged and categorised.',
        members: [[Mei, 'OWNER'], [me.id, 'EDITOR'], [Daichi, 'EDITOR'], [Aiko, 'VIEWER']],
        tasks: [
          { title: 'Inventory legacy file shares', status: 'DONE', priority: 'MEDIUM', assignee: Daichi, due: -4 },
          { title: 'Map old folders to categories', status: 'IN_PROGRESS', priority: 'MEDIUM', assignee: me.id, due: 2, labels: ['planning'] },
          { title: 'Bulk import contracts', status: 'TODO', priority: 'HIGH', assignee: Daichi, due: 8, labels: ['import'] },
          { title: 'Decide retention for pre-2018 files', status: 'TODO', priority: 'LOW', assignee: Mei, due: 14 },
        ],
      },
      {
        key: 'FORT', name: 'Old Fortress Redesign', color: 'gold', owner: me.id, days: 60, status: 'ARCHIVED',
        description: 'The previous visual refresh. Archived after the blood-moon theme replaced it.',
        members: [[me.id, 'OWNER'], [Aiko, 'EDITOR']],
        tasks: [
          { title: 'Sakura colour palette', status: 'DONE', priority: 'LOW', assignee: Aiko, due: -40 },
          { title: 'Rounded component library', status: 'DONE', priority: 'MEDIUM', assignee: me.id, due: -35 },
        ],
      },
    ];

    const projectIds: Record<string, string> = {};
    for (const p of projects) {
      const project = await prisma.project.create({
        data: {
          key: p.key,
          name: p.name,
          description: p.description,
          color: p.color,
          status: p.status ?? 'ACTIVE',
          ownerId: p.owner,
          taskCounter: p.tasks.length,
          createdAt: ago(p.days),
          members: { create: p.members.map(([userId, role]) => ({ userId, role, createdAt: ago(p.days) })) },
        },
      });
      projectIds[p.key] = project.id;
      activity.push({ action: ACTIVITY_ACTIONS.PROJECT_CREATED, actorId: p.owner, entityType: 'project', entityId: project.id, entityLabel: p.name, createdAt: ago(p.days) });

      const positions: Record<string, number> = {};
      for (const [i, t] of p.tasks.entries()) {
        positions[t.status] = (positions[t.status] ?? 0) + 1000;
        const created = ago(Math.max(p.days - i - 1, 0), 4);
        const task = await prisma.task.create({
          data: {
            projectId: project.id,
            number: i + 1,
            title: t.title,
            status: t.status,
            priority: t.priority,
            position: positions[t.status],
            labels: t.labels ?? [],
            dueDate: t.due === undefined ? null : dateOnly(t.due),
            assigneeId: t.assignee ?? null,
            reporterId: p.owner,
            completedAt: t.status === 'DONE' ? ago(Math.max(-(t.due ?? -1), 1)) : null,
            createdAt: created,
          },
        });
        activity.push({ action: ACTIVITY_ACTIONS.TASK_CREATED, actorId: p.owner, entityType: 'task', entityId: task.id, entityLabel: `${p.key}-${i + 1} ${t.title}`, createdAt: created });
        for (const [j, [authorId, body]] of (t.comments ?? []).entries()) {
          await prisma.taskComment.create({ data: { taskId: task.id, authorId, body, createdAt: ago(1, 6 - j) } });
        }
      }
    }

    // 5. Calendar events.
    const events: { title: string; when: { startsAt: Date; endsAt: Date }; allDay?: boolean; color: string; vis: 'PRIVATE' | 'ATTENDEES' | 'WORKSPACE'; organizer: string; attendees: [string, 'PENDING' | 'ACCEPTED' | 'TENTATIVE' | 'DECLINED'][]; location?: string; description?: string; project?: string }[] = [
      { title: 'Daily stand-up', when: { startsAt: at(0, 9, 30), endsAt: at(0, 9, 45) }, color: 'ocean', vis: 'ATTENDEES', organizer: Mei, attendees: [[me.id, 'ACCEPTED'], [Ren, 'ACCEPTED'], [Aiko, 'ACCEPTED']], location: 'War room', project: 'CRIM' },
      { title: 'Launch go / no-go', when: { startsAt: at(1, 15), endsAt: at(1, 16) }, color: 'crimson', vis: 'ATTENDEES', organizer: me.id, attendees: [[Mei, 'ACCEPTED'], [Ren, 'TENTATIVE'], [Sora, 'PENDING']], location: 'Main hall', description: 'Final decision on the launch date.', project: 'CRIM' },
      { title: 'Security review', when: { startsAt: at(2, 11), endsAt: at(2, 12, 30) }, color: 'slate', vis: 'ATTENDEES', organizer: Ren, attendees: [[me.id, 'PENDING'], [Sora, 'ACCEPTED']], location: 'Video call', project: 'IRON' },
      { title: 'Design critique', when: { startsAt: at(3, 14), endsAt: at(3, 15) }, color: 'violet', vis: 'WORKSPACE', organizer: Aiko, attendees: [[me.id, 'PENDING'], [Mei, 'ACCEPTED']], location: 'Studio' },
      { title: 'Launch day', when: allDay(7), allDay: true, color: 'gold', vis: 'WORKSPACE', organizer: me.id, attendees: [[Aiko, 'ACCEPTED'], [Ren, 'ACCEPTED'], [Sora, 'ACCEPTED'], [Mei, 'ACCEPTED'], [Daichi, 'ACCEPTED']], description: 'All hands on deck.', project: 'CRIM' },
      { title: 'Archive migration workshop', when: { startsAt: at(5, 10), endsAt: at(5, 12) }, color: 'forest', vis: 'ATTENDEES', organizer: Mei, attendees: [[me.id, 'ACCEPTED'], [Daichi, 'ACCEPTED']], location: 'Room 4', project: 'SHDW' },
      { title: '1:1 with Aiko', when: { startsAt: at(4, 16), endsAt: at(4, 16, 30) }, color: 'sakura', vis: 'PRIVATE', organizer: me.id, attendees: [[Aiko, 'ACCEPTED']] },
      { title: 'Team retreat', when: allDay(12, 2), allDay: true, color: 'sunset', vis: 'WORKSPACE', organizer: Daichi, attendees: [[me.id, 'TENTATIVE'], [Aiko, 'ACCEPTED'], [Ren, 'DECLINED']], location: 'Mountain lodge' },
      { title: 'Sprint retrospective', when: { startsAt: at(-2, 15), endsAt: at(-2, 16) }, color: 'ocean', vis: 'ATTENDEES', organizer: Mei, attendees: [[me.id, 'ACCEPTED'], [Ren, 'ACCEPTED'], [Sora, 'ACCEPTED']], project: 'CRIM' },
      { title: 'Budget sign-off', when: { startsAt: at(9, 11), endsAt: at(9, 11, 30) }, color: 'gold', vis: 'ATTENDEES', organizer: Daichi, attendees: [[me.id, 'PENDING'], [Mei, 'PENDING']] },
    ];
    for (const e of events) {
      const event = await prisma.calendarEvent.create({
        data: {
          title: e.title,
          description: e.description ?? null,
          location: e.location ?? null,
          ...e.when,
          allDay: e.allDay ?? false,
          color: e.color,
          visibility: e.vis,
          organizerId: e.organizer,
          projectId: e.project ? projectIds[e.project] : null,
          createdAt: ago(3),
          attendees: { create: e.attendees.map(([userId, response]) => ({ userId, response, respondedAt: response === 'PENDING' ? null : ago(1) })) },
        },
      });
      activity.push({ action: ACTIVITY_ACTIONS.EVENT_CREATED, actorId: e.organizer, entityType: 'event', entityId: event.id, entityLabel: e.title, createdAt: ago(3) });
    }

    // 6. Notifications for the promoted user.
    const notes: { type: string; title: string; body: string; link: string; actor: string; hours: number; read?: boolean }[] = [
      { type: NOTIFICATION_TYPES.TASK_ASSIGNED, title: 'Ren assigned you IRON-1', body: 'Rotate exposed SMTP credentials', link: `/projects/${projectIds.IRON}`, actor: Ren, hours: 1 },
      { type: NOTIFICATION_TYPES.EVENT_INVITED, title: 'Ren invited you to Security review', body: 'In two days, 11:00 – 12:30', link: '/calendar', actor: Ren, hours: 3 },
      { type: NOTIFICATION_TYPES.TASK_COMMENTED, title: 'Mei commented on CRIM-1', body: 'Keep it under 120 words for the newsletter.', link: `/projects/${projectIds.CRIM}`, actor: Mei, hours: 5 },
      { type: NOTIFICATION_TYPES.DOCUMENT_SHARED, title: 'Mei shared “Vendor contract – Kage Logistics”', body: 'You can now view this document.', link: '/documents', actor: Mei, hours: 20 },
      { type: NOTIFICATION_TYPES.PROJECT_ADDED, title: 'You joined Shadow Archive Migration', body: 'Mei added you as an editor.', link: `/projects/${projectIds.SHDW}`, actor: Mei, hours: 30, read: true },
      { type: NOTIFICATION_TYPES.EVENT_UPDATED, title: 'Design critique moved', body: 'Now in three days at 14:00.', link: '/calendar', actor: Aiko, hours: 40, read: true },
      { type: NOTIFICATION_TYPES.ANNOUNCEMENT, title: 'Blood moon rising', body: 'The new battle theme is live. Steel your resolve.', link: '/dashboard', actor: admin.id, hours: 50, read: true },
      { type: NOTIFICATION_TYPES.TASK_DUE_SOON, title: 'CRIM-7 is due in two days', body: 'Smoke test on staging', link: `/projects/${projectIds.CRIM}`, actor: Mei, hours: 2 },
    ];
    await prisma.notification.createMany({
      data: notes.map((n) => ({ userId: me.id, type: n.type, title: n.title, body: n.body, link: n.link, actorId: n.actor, createdAt: ago(0, n.hours), readAt: n.read ? ago(0, n.hours - 1) : null })),
    });

    // 7. Activity trail.
    await prisma.activityLog.createMany({ data: activity.map((a) => ({ ...a, metadata: a.metadata ?? {} })) });

    // 8. A week of API request history, so the logs insights have a shape.
    const routes = [
      ['GET', '/api/v1/dashboard/summary', '/dashboard/summary'],
      ['GET', '/api/v1/projects', '/projects'],
      ['GET', '/api/v1/events', '/events'],
      ['GET', '/api/v1/notifications', '/notifications'],
      ['POST', '/api/v1/auth/login', '/auth/login'],
      ['PATCH', '/api/v1/tasks/:id', '/tasks/:id'],
      ['PUT', '/api/v1/tasks/:id/position', '/tasks/:id/position'],
      ['POST', '/api/v1/documents', '/documents'],
      ['DELETE', '/api/v1/notifications/:id', '/notifications/:id'],
    ] as const;
    const people = [me.id, Aiko, Ren, Sora, Mei, Daichi];
    const logs = Array.from({ length: 600 }, (_, i) => {
      const [method, path, route] = routes[i % routes.length];
      const roll = (i * 37) % 100;
      const status = roll < 3 ? 500 : roll < 9 ? 404 : roll < 14 ? 403 : method === 'POST' ? 201 : method === 'DELETE' ? 204 : 200;
      return {
        requestId: randomUUID(),
        method,
        path,
        route,
        status,
        durationMs: 8 + ((i * 53) % 140) + (method === 'POST' ? 60 : 0),
        encrypted: i % 5 !== 0,
        userId: people[i % people.length],
        ipAddress: '127.0.0.1',
        userAgent: 'Mozilla/5.0 (demo data)',
        createdAt: new Date(now - ((i * 7 * DAY) / 600 + ((i * 13) % 60) * 60_000)),
      };
    });
    await prisma.apiRequestLog.createMany({ data: logs });

    console.info(`Demo data loaded: ${TEAM.length} teammates, ${docs.length} documents, ${projects.length} projects, ${projects.reduce((n, p) => n + p.tasks.length, 0)} tasks, ${events.length} events, ${notes.length} notifications, ${logs.length} API log rows.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
