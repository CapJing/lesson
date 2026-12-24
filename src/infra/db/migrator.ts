import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Pool, RowDataPacket } from 'mysql2/promise';

function splitSqlStatements(sql: string): string[] {
  const withoutComments = sql
    .split(/\r?\n/)
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n');
  return withoutComments
    .split(';')
    .map((stmt) => stmt.trim())
    .filter((stmt) => stmt.length > 0);
}

export interface MigrationResult {
  applied: string[];
  skipped: string[];
}

/** 按文件名顺序执行 db/migrations 下尚未应用的 SQL 迁移。 */
export async function runMigrations(
  pool: Pool,
  migrationsDir = resolve(process.cwd(), 'db/migrations'),
): Promise<MigrationResult> {
  const connection = await pool.getConnection();
  try {
    await connection.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version     VARCHAR(32)  NOT NULL,
        description VARCHAR(255) NOT NULL,
        applied_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (version)
      ) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci
    `);
    const [rows] = await connection.query<RowDataPacket[]>(
      'SELECT version FROM schema_migrations',
    );
    const appliedSet = new Set(rows.map((row) => String(row.version)));
    const files = readdirSync(migrationsDir)
      .filter((file) => file.endsWith('.sql'))
      .sort();

    const applied: string[] = [];
    const skipped: string[] = [];
    for (const file of files) {
      const version = file.replace(/\.sql$/, '');
      if (appliedSet.has(version)) {
        skipped.push(version);
        continue;
      }
      const sql = readFileSync(resolve(migrationsDir, file), 'utf8');
      for (const statement of splitSqlStatements(sql)) {
        if (/^INSERT IGNORE INTO schema_migrations/i.test(statement)) continue;
        await connection.query(statement);
      }
      await connection.query(
        'INSERT IGNORE INTO schema_migrations (version, description) VALUES (?, ?)',
        [version, `migration ${file}`],
      );
      applied.push(version);
    }
    return { applied, skipped };
  } finally {
    connection.release();
  }
}
