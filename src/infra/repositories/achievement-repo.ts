import type { Pool, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import type {
  AchievementRepositoryPort,
  AchievementView,
} from '../../app/ports';

export class MysqlAchievementRepository implements AchievementRepositoryPort {
  constructor(private readonly pool: Pool) {}

  async listForPlayer(playerId: number): Promise<AchievementView[]> {
    const [rows] = await this.pool.query<RowDataPacket[]>(
      `SELECT a.code, a.title_key, a.description_key, pa.unlocked_at
       FROM achievements a
       LEFT JOIN player_achievements pa
         ON pa.achievement_id = a.id AND pa.player_id = ?
       ORDER BY a.sort_order`,
      [playerId],
    );
    return rows.map((row) => ({
      code: String(row.code),
      titleKey: String(row.title_key),
      descriptionKey: String(row.description_key),
      unlockedAt:
        row.unlocked_at === null || row.unlocked_at === undefined
          ? null
          : String(row.unlocked_at),
    }));
  }

  async unlock(playerId: number, code: string): Promise<boolean> {
    const [rows] = await this.pool.query<RowDataPacket[]>(
      'SELECT id FROM achievements WHERE code = ? LIMIT 1',
      [code],
    );
    if (!rows[0]) return false;
    const [result] = await this.pool.query<ResultSetHeader>(
      `INSERT IGNORE INTO player_achievements (player_id, achievement_id)
       VALUES (?, ?)`,
      [playerId, Number(rows[0].id)],
    );
    return result.affectedRows > 0;
  }
}
