/* Idempotent seed: permissions, built-in roles, starter categories and the first administrator. */
import { existsSync } from 'node:fs';
import { hash } from 'argon2';
import { PrismaPg } from '@prisma/adapter-pg';
import {
  DEFAULT_ROLE_PERMISSIONS,
  PERMISSION_DEFINITIONS,
  SYSTEM_ROLES,
  normalizeEmail,
  passwordIssues,
} from '@vellum/shared';
import { PrismaClient } from '../src/generated/prisma/client';
import { ARGON_OPTIONS } from '../src/auth/argon';

if (existsSync('.env')) process.loadEnvFile('.env');

const ROLES = [
  { key: SYSTEM_ROLES.ADMIN, name: 'Administrator', description: 'Full access to every part of the workspace.' },
  { key: SYSTEM_ROLES.MANAGER, name: 'Manager', description: 'Manages documents and categories and oversees activity.' },
  { key: SYSTEM_ROLES.MEMBER, name: 'Member', description: 'Uploads and works with their own and shared documents.' },
] as const;

const CATEGORIES = [
  { name: 'Contracts', color: 'teal', description: 'Signed agreements, NDAs and statements of work.' },
  { name: 'Finance', color: 'amber', description: 'Invoices, budgets and financial reports.' },
  { name: 'People & Policy', color: 'violet', description: 'Handbooks, policies and HR records.' },
  { name: 'Product', color: 'sky', description: 'Specifications, research and roadmaps.' },
  { name: 'Legal', color: 'rose', description: 'Compliance, filings and legal correspondence.' },
] as const;

async function main(): Promise<void> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set');
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url, options: '-c timezone=UTC' }) });

  try {
    const known = new Set((await prisma.permission.findMany({ select: { key: true } })).map((p) => p.key));
    const introduced = new Set(PERMISSION_DEFINITIONS.map((p) => p.key).filter((key) => !known.has(key)));
    for (const p of PERMISSION_DEFINITIONS) {
      await prisma.permission.upsert({
        where: { key: p.key },
        create: { key: p.key, description: p.description },
        update: { description: p.description },
      });
    }
    const permissions = new Map((await prisma.permission.findMany()).map((p) => [p.key, p.id]));

    for (const role of ROLES) {
      const record = await prisma.role.upsert({
        where: { key: role.key },
        create: { ...role, isSystem: true },
        update: { isSystem: true },
      });
      // Administrator always holds every permission; other built-in roles are only populated on first seed.
      const existing = await prisma.rolePermission.count({ where: { roleId: record.id } });
      // Permissions added by a release are granted to built-in roles once, so upgrades keep working without
      // overriding later edits an administrator made to those roles.
      const keys =
        role.key === SYSTEM_ROLES.ADMIN || existing === 0
          ? DEFAULT_ROLE_PERMISSIONS[role.key]
          : DEFAULT_ROLE_PERMISSIONS[role.key].filter((key) => introduced.has(key));
      if (keys.length) {
        const data = keys.map((key) => ({ roleId: record.id, permissionId: permissions.get(key)! }));
        await prisma.rolePermission.createMany({ data, skipDuplicates: true });
      }
    }

    for (const category of CATEGORIES) {
      await prisma.category.upsert({ where: { name: category.name }, create: category, update: {} });
    }

    const email = normalizeEmail(process.env.SEED_ADMIN_EMAIL ?? '');
    const password = process.env.SEED_ADMIN_PASSWORD ?? '';
    if (!email || !password) {
      console.info('Seed: SEED_ADMIN_EMAIL/SEED_ADMIN_PASSWORD not set; skipping administrator.');
    } else if (await prisma.user.findUnique({ where: { email }, select: { id: true } })) {
      console.info('Seed: administrator already exists.');
    } else {
      const issues = passwordIssues(password, email);
      if (issues.length) throw new Error(`SEED_ADMIN_PASSWORD is too weak: ${issues.join('; ')}`);
      const adminRole = await prisma.role.findUniqueOrThrow({ where: { key: SYSTEM_ROLES.ADMIN } });
      await prisma.user.create({
        data: {
          email,
          firstName: 'Workspace',
          lastName: 'Admin',
          passwordHash: await hash(password, ARGON_OPTIONS),
          passwordChangedAt: new Date(),
          emailVerifiedAt: new Date(),
          status: 'ACTIVE',
          roleId: adminRole.id,
        },
      });
      console.info(`Seed: created administrator ${email}.`);
    }
    console.info('Seed complete.');
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
