import type { Pool, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import type { RunInput, RunRecord, RunRepositoryPort } from '../../app/ports';

function mapRun(row: RowDataPacket): RunRecord {
  return {
    id: Number(row.id),
    playerId: Number(row.player_id),
    levelId: Number(row.level_id),
    timeMs: Number(row.time_ms),
    steps: Number(row.steps),
    windowMoves: Number(row.window_moves),
    result: row.result as RunRecord['result'],
    createdAt: String(row.created_at),
  };
}

export class MysqlRunRepository implements RunRepositoryPort {
  constructor(private readonly pool: Pool) {}

  async add(input: RunInput): Promise<void> {
    await this.pool.query<ResultSetHeader>(
      `INSERT INTO run_history
         (player_id, level_id, time_ms, steps, window_moves, result)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        input.playerId,
        input.levelId,
        input.timeMs,
        input.steps,
        input.windowMoves,
        input.result,
      ],
    );
  }

  async listByPlayer(playerId: number, limit = 20): Promise<RunRecord[]> {
    const safeLimit = Math.max(1, Math.min(100, Math.trunc(limit)));
    const [rows] = await this.pool.query<RowDataPacket[]>(
      `SELECT id, player_id, level_id, time_ms, steps, window_moves,
              result, created_at
       FROM run_history WHERE player_id = ?
       ORDER BY id DESC LIMIT ?`,
      [playerId, safeLimit],
    );
    return rows.map(mapRun);
  }
}
