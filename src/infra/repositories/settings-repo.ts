import type { Pool, RowDataPacket } from 'mysql2/promise';
import type { SettingsRepositoryPort } from '../../app/ports';

export class MysqlSettingsRepository implements SettingsRepositoryPort {
  constructor(private readonly pool: Pool) {}

  async getAll(playerId: number): Promise<Record<string, string>> {
    const [rows] = await this.pool.query<RowDataPacket[]>(
      `SELECT setting_key, setting_value FROM settings
       WHERE player_id = ?`,
      [playerId],
    );
    const result: Record<string, string> = {};
    for (const row of rows) {
      result[String(row.setting_key)] = String(row.setting_value);
    }
    return result;
  }

  async set(playerId: number, key: string, value: string): Promise<void> {
    await this.pool.query(
      `INSERT INTO settings (player_id, setting_key, setting_value)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
      [playerId, key, value],
    );
  }
}
