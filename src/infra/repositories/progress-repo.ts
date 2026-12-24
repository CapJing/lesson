import type { Pool, RowDataPacket } from 'mysql2/promise';
import type { BestRecord } from '../../core/types';
import type { ProgressEntry, ProgressRepositoryPort } from '../../app/ports';

function nullableNumber(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  return Number(value);
}

function mapProgress(row: RowDataPacket): ProgressEntry {
  return {
    levelId: Number(row.level_id),
    completed: Boolean(row.completed),
    bestTimeMs: nullableNumber(row.best_time_ms),
    bestSteps: nullableNumber(row.best_steps),
    bestWindowMoves: nullableNumber(row.best_window_moves),
  };
}

export class MysqlProgressRepository implements ProgressRepositoryPort {
  constructor(private readonly pool: Pool) {}

  async get(playerId: number, levelId: number): Promise<ProgressEntry | null> {
    const [rows] = await this.pool.query<RowDataPacket[]>(
      `SELECT level_id, completed, best_time_ms, best_steps,
              best_window_moves
       FROM level_progress WHERE player_id = ? AND level_id = ?`,
      [playerId, levelId],
    );
    return rows[0] ? mapProgress(rows[0]) : null;
  }

  async listByPlayer(playerId: number): Promise<ProgressEntry[]> {
    const [rows] = await this.pool.query<RowDataPacket[]>(
      `SELECT level_id, completed, best_time_ms, best_steps,
              best_window_moves
       FROM level_progress WHERE player_id = ?`,
      [playerId],
    );
    return rows.map(mapProgress);
  }

  async saveBest(
    playerId: number,
    levelId: number,
    best: BestRecord,
  ): Promise<void> {
    await this.pool.query(
      `INSERT INTO level_progress
         (player_id, level_id, completed, best_time_ms, best_steps,
          best_window_moves, completed_at)
       VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
       ON DUPLICATE KEY UPDATE
         completed = VALUES(completed),
         best_time_ms = VALUES(best_time_ms),
         best_steps = VALUES(best_steps),
         best_window_moves = VALUES(best_window_moves),
         completed_at = COALESCE(level_progress.completed_at, VALUES(completed_at))`,
      [
        playerId,
        levelId,
        best.completed ? 1 : 0,
        best.bestTimeMs,
        best.bestSteps,
        best.bestWindowMoves,
      ],
    );
  }
}
