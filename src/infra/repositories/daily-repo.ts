import type { Pool, RowDataPacket } from 'mysql2/promise';
import type { DailyRecord, DailyRepositoryPort } from '../../app/ports';

export class MysqlDailyRepository implements DailyRepositoryPort {
  constructor(private readonly pool: Pool) {}

  async getByDate(date: string): Promise<DailyRecord | null> {
    const [rows] = await this.pool.query<RowDataPacket[]>(
      `SELECT challenge_date, seed, level_id
       FROM daily_challenges WHERE challenge_date = ? LIMIT 1`,
      [date],
    );
    if (!rows[0]) return null;
    return {
      date: String(rows[0].challenge_date).slice(0, 10),
      seed: String(rows[0].seed),
      levelId:
        rows[0].level_id === null || rows[0].level_id === undefined
          ? null
          : Number(rows[0].level_id),
    };
  }

  async create(record: DailyRecord): Promise<void> {
    await this.pool.query(
      `INSERT INTO daily_challenges (challenge_date, seed, level_id)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE seed = VALUES(seed), level_id = VALUES(level_id)`,
      [record.date, record.seed, record.levelId],
    );
  }
}
