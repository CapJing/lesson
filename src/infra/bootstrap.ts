import type { Pool } from 'mysql2/promise';
import { resolve } from 'node:path';
import type { Repositories } from '../app/ports';
import { createPool } from './db/pool';
import { runMigrations } from './db/migrator';
import { seedLevels, seedQuiz } from './db/seed';
import { getDbConfig, loadEnvFile } from './env';
import { createRepositories } from './repositories';

export interface DatabaseContext {
  pool: Pool;
  repositories: Repositories;
}

export interface InitDatabaseOptions {
  /** 读取 .env 的目录（开发环境为项目根目录，打包后为可执行文件所在目录） */
  configDir?: string;
  /** 读取 db/migrations 与 db/seed 的目录（开发/打包均为应用根或 app.asar） */
  assetDir?: string;
}

/** 启动数据库：读取配置、执行迁移、导入关卡种子、确保存在默认档案。 */
export async function initDatabase(
  options: InitDatabaseOptions = {},
): Promise<DatabaseContext> {
  const configDir = options.configDir ?? process.cwd();
  const assetDir = options.assetDir ?? configDir;
  loadEnvFile(resolve(configDir, '.env'));
  const config = getDbConfig();
  const pool = createPool(config);
  await runMigrations(pool, resolve(assetDir, 'db/migrations'));
  await seedLevels(pool, assetDir);
  await seedQuiz(pool, assetDir);
  const repositories = createRepositories(pool);
  const active = await repositories.players.getActive();
  if (!active) {
    const existing = await repositories.players.list();
    if (existing.length === 0) {
      await repositories.players.create('默认档案');
    } else {
      await repositories.players.setActive(existing[0].id);
    }
  }
  return { pool, repositories };
}
