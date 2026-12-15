/* Empties every application table in the *_test database (guarded by global-setup). */
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client';

async function main(): Promise<void> {
  const dbName = new URL(process.env.DATABASE_URL ?? 'postgresql://x/none').pathname.slice(1);
  if (!dbName.endsWith('_test')) throw new Error(`Refusing to truncate "${dbName}": not a *_test database`);
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL!, options: '-c timezone=UTC' }) });
  try {
    await prisma.$executeRawUnsafe(
      'TRUNCATE TABLE api_request_logs, app_settings, notifications, notification_preferences, event_attendees, calendar_events, task_comments, tasks, project_members, projects, activity_logs, document_shares, documents, categories, verification_tokens, sessions, users, role_permissions, roles, permissions RESTART IDENTITY CASCADE',
    );
  } finally {
    await prisma.$disconnect();
  }
}

void main();
