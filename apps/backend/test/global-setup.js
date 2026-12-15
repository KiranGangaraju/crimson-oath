/* Prepares an isolated, freshly migrated and seeded test database before integration tests. */
const { execSync } = require('node:child_process');
const { existsSync, rmSync } = require('node:fs');
const { join } = require('node:path');

module.exports = async () => {
  const root = join(__dirname, '..');
  process.env.NODE_ENV = 'test';
  if (!existsSync(join(root, '.env.test'))) {
    throw new Error('apps/backend/.env.test is missing. Copy .env.test.example and point it at a *_test database.');
  }
  process.loadEnvFile(join(root, '.env.test'));
  const dbName = new URL(process.env.DATABASE_URL).pathname.slice(1);
  if (!dbName.endsWith('_test')) {
    throw new Error(`Refusing to reset "${dbName}": integration tests only run against a database ending in _test.`);
  }
  rmSync(join(root, process.env.STORAGE_DIR ?? './storage-test'), { recursive: true, force: true });
  const run = (cmd) => execSync(cmd, { cwd: root, stdio: 'pipe', env: process.env });
  try {
    run('npx prisma migrate deploy');
    run('npx tsx test/reset-db.ts');
    run('npx tsx prisma/seed.ts');
  } catch (error) {
    throw new Error(`Test database setup failed:\n${error.stderr?.toString() || error.message}`);
  }
};
