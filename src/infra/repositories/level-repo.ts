import type { Pool, RowDataPacket } from 'mysql2/promise';
import type { LevelRecord, LevelRepositoryPort } from '../../app/ports';
import type { LevelConfig } from '../../core/types';

const SELECT_COLUMNS =
  'id, slug, title_key, sort_order, is_daily, config_json';

function mapLevel(row: RowDataPacket): LevelRecord {
  const rawConfig =
    typeof row.config_json === 'string'
      ? (JSON.parse(row.config_json) as LevelConfig)
      : (row.config_json as LevelConfig);
  return {
    ...rawConfig,
    id: Number(row.id),
    slug: String(row.slug),
    titleKey: String(row.title_key),
    sortOrder: Number(row.sort_order),
    isDaily: Boolean(row.is_daily),
  };
}

export class MysqlLevelRepository implements LevelRepositoryPort {
  constructor(private readonly pool: Pool) {}

  async list(): Promise<LevelRecord[]> {
    const [rows] = await this.pool.query<RowDataPacket[]>(
      `SELECT ${SELECT_COLUMNS} FROM levels ORDER BY sort_order`,
    );
    return rows.map(mapLevel);
  }

  async getBySlug(slug: string): Promise<LevelRecord | null> {
    const [rows] = await this.pool.query<RowDataPacket[]>(
      `SELECT ${SELECT_COLUMNS} FROM levels WHERE slug = ? LIMIT 1`,
      [slug],
    );
    return rows[0] ? mapLevel(rows[0]) : null;
  }

  async getById(id: number): Promise<LevelRecord | null> {
    const [rows] = await this.pool.query<RowDataPacket[]>(
      `SELECT ${SELECT_COLUMNS} FROM levels WHERE id = ? LIMIT 1`,
      [id],
    );
    return rows[0] ? mapLevel(rows[0]) : null;
  }

  async getNext(currentLevelId: number): Promise<LevelRecord | null> {
    const [rows] = await this.pool.query<RowDataPacket[]>(
      `SELECT ${SELECT_COLUMNS} FROM levels
       WHERE sort_order > (SELECT sort_order FROM levels WHERE id = ?)
       ORDER BY sort_order LIMIT 1`,
      [currentLevelId],
    );
    return rows[0] ? mapLevel(rows[0]) : null;
  }
}
