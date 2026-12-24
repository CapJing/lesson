import mysql from 'mysql2/promise';
import type { Pool } from 'mysql2/promise';
import type { DbConfig } from '../env';

export function createPool(config: DbConfig): Pool {
  return mysql.createPool({
    host: config.host,
    port: config.port,
    user: config.user,
    password: config.password,
    database: config.database,
    waitForConnections: true,
    connectionLimit: 8,
    queueLimit: 0,
    charset: 'utf8mb4',
    dateStrings: true,
    multipleStatements: false,
    // MySQL 8.4 的 caching_sha2_password 在本地非 TLS 连接时需允许取公钥
    allowPublicKeyRetrieval: true,
  });
}

export async function closePool(pool: Pool): Promise<void> {
  await pool.end();
}
