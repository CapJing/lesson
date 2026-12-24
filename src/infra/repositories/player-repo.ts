import type { Pool, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import type { PlayerInfo, PlayerRepositoryPort } from '../../app/ports';

function mapPlayer(row: RowDataPacket): PlayerInfo {
  return {
    id: Number(row.id),
    nickname: String(row.nickname),
    isActive: Boolean(row.is_active),
    createdAt: String(row.created_at),
    lastPlayedAt: row.last_played_at === null ? null : String(row.last_played_at),
  };
}

export class MysqlPlayerRepository implements PlayerRepositoryPort {
  constructor(private readonly pool: Pool) {}

  async list(): Promise<PlayerInfo[]> {
    const [rows] = await this.pool.query<RowDataPacket[]>(
      `SELECT id, nickname, is_active, created_at, last_played_at
       FROM players ORDER BY id`,
    );
    return rows.map(mapPlayer);
  }

  async create(nickname: string): Promise<PlayerInfo> {
    const trimmed = nickname.trim();
    if (!trimmed) throw new Error('昵称不能为空');
    if (trimmed.length > 32) throw new Error('昵称最多 32 个字符');
    const [rows] = await this.pool.query<RowDataPacket[]>(
      'SELECT id FROM players',
    );
    const isFirst = rows.length === 0;
    try {
      const [result] = await this.pool.query<ResultSetHeader>(
        'INSERT INTO players (nickname, is_active) VALUES (?, ?)',
        [trimmed, isFirst ? 1 : 0],
      );
      const created = await this.getById(Number(result.insertId));
      if (!created) throw new Error('创建档案失败');
      return created;
    } catch (error) {
      const code = (error as { code?: string }).code;
      if (code === 'ER_DUP_ENTRY') {
        throw new Error('该昵称已存在，请换一个');
      }
      throw error;
    }
  }

  async remove(id: number): Promise<void> {
    const [rows] = await this.pool.query<RowDataPacket[]>(
      'SELECT id, is_active FROM players',
    );
    if (rows.length <= 1) {
      throw new Error('至少保留一个档案');
    }
    const target = rows.find((row) => Number(row.id) === id);
    if (!target) return;
    await this.pool.query('DELETE FROM players WHERE id = ?', [id]);
    if (Number(target.is_active) === 1) {
      const remaining = rows.filter((row) => Number(row.id) !== id);
      const nextId = Number(remaining[0].id);
      await this.pool.query('UPDATE players SET is_active = 0');
      await this.pool.query('UPDATE players SET is_active = 1 WHERE id = ?', [
        nextId,
      ]);
    }
  }

  async setActive(id: number): Promise<void> {
    await this.pool.query('UPDATE players SET is_active = IF(id = ?, 1, 0)', [
      id,
    ]);
  }

  async getActive(): Promise<PlayerInfo | null> {
    const [rows] = await this.pool.query<RowDataPacket[]>(
      `SELECT id, nickname, is_active, created_at, last_played_at
       FROM players WHERE is_active = 1 ORDER BY id LIMIT 1`,
    );
    return rows[0] ? mapPlayer(rows[0]) : null;
  }

  async touchLastPlayed(id: number): Promise<void> {
    await this.pool.query(
      'UPDATE players SET last_played_at = CURRENT_TIMESTAMP WHERE id = ?',
      [id],
    );
  }

  private async getById(id: number): Promise<PlayerInfo | null> {
    const [rows] = await this.pool.query<RowDataPacket[]>(
      `SELECT id, nickname, is_active, created_at, last_played_at
       FROM players WHERE id = ?`,
      [id],
    );
    return rows[0] ? mapPlayer(rows[0]) : null;
  }
}
