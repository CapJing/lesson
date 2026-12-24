import { resolve } from 'node:path';
import mysql from 'mysql2/promise';
import type { Pool } from 'mysql2/promise';
import type { Repositories } from '../../src/app/ports';
import { createPool } from '../../src/infra/db/pool';
import { runMigrations } from '../../src/infra/db/migrator';
import { seedLevels, seedQuiz } from '../../src/infra/db/seed';
import { getDbConfig, loadEnvFile } from '../../src/infra/env';
import { createRepositories } from '../../src/infra/repositories';

loadEnvFile(resolve(process.cwd(), '.env'));

export const DB_ENABLED = Boolean(process.env.DB_PASSWORD);

export interface TestDatabase {
  pool: Pool;
  repositories: Repositories;
  databaseName: string;
}

function testDatabaseName(): string {
  const name = process.env.TEST_DB_NAME ?? 'window_outside_test';
  if (!/^[A-Za-z0-9_]+$/.test(name)) {
    throw new Error(`非法测试数据库名: ${name}`);
  }
  return name;
}

async function withAdminConnection<T>(
  action: (connection: mysql.Connection) => Promise<T>,
): Promise<T> {
  const config = getDbConfig();
  const connection = await mysql.createConnection({
    host: config.host,
    port: config.port,
    user: config.user,
    password: config.password,
    allowPublicKeyRetrieval: true,
  });
  try {
    return await action(connection);
  } finally {
    await connection.end();
  }
}

/** 重建独立测试库、从零执行迁移并导入关卡种子。 */
export async function setupTestDatabase(): Promise<TestDatabase> {
  const config = getDbConfig();
  const testDatabase = testDatabaseName();
  await withAdminConnection(async (admin) => {
    await admin.query(`DROP DATABASE IF EXISTS \`${testDatabase}\``);
    await admin.query(
      `CREATE DATABASE \`${testDatabase}\`
       CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci`,
    );
  });

  const pool = createPool({ ...config, database: testDatabase });
  await runMigrations(pool, resolve(process.cwd(), 'db/migrations'));
  await seedLevels(pool, process.cwd());
  await seedQuiz(pool, process.cwd());
  const repositories = createRepositories(pool);
  return { pool, repositories, databaseName: testDatabase };
}

export async function teardownTestDatabase(db: TestDatabase): Promise<void> {
  await db.pool.end();
  try {
    await withAdminConnection(async (admin) => {
      await admin.query(`DROP DATABASE IF EXISTS \`${db.databaseName}\``);
    });
  } catch {
    // 清理失败不覆盖真正的测试失败
  }
}

/** 每个测试前清理业务数据，保留关卡、成就与迁移记录。 */
export async function resetBusinessData(pool: Pool): Promise<void> {
  const tables = [
    'player_achievements',
    'run_history',
    'level_progress',
    'settings',
    'daily_challenges',
    'quiz_attempts',
    'players',
  ];
  for (const table of tables) {
    await pool.query(`DELETE FROM ${table}`);
  }
}
