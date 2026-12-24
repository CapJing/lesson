import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/** 读取并解析 .env 文件（项目根目录），已存在的环境变量优先。 */
export function loadEnvFile(filePath = resolve(process.cwd(), '.env')): void {
  if (!existsSync(filePath)) return;
  const content = readFileSync(filePath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

export interface DbConfig {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
}

export function getDbConfig(env: NodeJS.ProcessEnv = process.env): DbConfig {
  const database = env.DB_NAME ?? 'window_outside';
  const user = env.DB_USER ?? 'mysqlAdmin';
  const password = env.DB_PASSWORD;
  if (!password) {
    throw new Error(
      '缺少数据库密码：请在项目根目录创建 .env（可参考 .env.example）并填写 DB_PASSWORD。',
    );
  }
  const port = Number(env.DB_PORT ?? '3306');
  return {
    host: env.DB_HOST ?? '127.0.0.1',
    port: Number.isFinite(port) && port > 0 ? port : 3306,
    user,
    password,
    database,
  };
}
