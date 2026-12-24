import type { Pool, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import type {
  QuizAttemptInput,
  QuizAttemptRecord,
  QuizQuestionRecord,
  QuizRepositoryPort,
} from '../../app/ports';

function parseOptions(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.map((item) => String(item));
  if (typeof raw === 'string') {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.map((item) => String(item));
    } catch {
      return [];
    }
  }
  return [];
}

export class MysqlQuizRepository implements QuizRepositoryPort {
  constructor(private readonly pool: Pool) {}

  async listQuestions(): Promise<QuizQuestionRecord[]> {
    const [rows] = await this.pool.query<RowDataPacket[]>(
      `SELECT id, code, category, difficulty, prompt, options_json,
              answer_index, explanation, sort_order
       FROM quiz_questions
       ORDER BY sort_order, id`,
    );
    return rows.map((row) => ({
      id: Number(row.id),
      code: String(row.code),
      category: String(row.category),
      difficulty: Number(row.difficulty),
      prompt: String(row.prompt),
      options: parseOptions(row.options_json),
      answerIndex: Number(row.answer_index),
      explanation: String(row.explanation),
      sortOrder: Number(row.sort_order),
    }));
  }

  async addAttempt(input: QuizAttemptInput): Promise<void> {
    await this.pool.query<ResultSetHeader>(
      `INSERT INTO quiz_attempts
        (player_id, category, total_questions, correct_count, score, max_streak, duration_ms)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        input.playerId,
        input.category,
        input.totalQuestions,
        input.correctCount,
        input.score,
        input.maxStreak,
        input.durationMs,
      ],
    );
  }

  async listAttempts(playerId: number, limit = 5): Promise<QuizAttemptRecord[]> {
    const safeLimit = Math.max(1, Math.min(50, Math.floor(limit)));
    const [rows] = await this.pool.query<RowDataPacket[]>(
      `SELECT id, player_id, category, total_questions, correct_count,
              score, max_streak, duration_ms, created_at
       FROM quiz_attempts
       WHERE player_id = ?
       ORDER BY created_at DESC, id DESC
       LIMIT ${safeLimit}`,
      [playerId],
    );
    return rows.map((row) => ({
      id: Number(row.id),
      playerId: Number(row.player_id),
      category: String(row.category),
      totalQuestions: Number(row.total_questions),
      correctCount: Number(row.correct_count),
      score: Number(row.score),
      maxStreak: Number(row.max_streak),
      durationMs: Number(row.duration_ms),
      createdAt: String(row.created_at),
    }));
  }

  async bestScore(playerId: number): Promise<number | null> {
    const [rows] = await this.pool.query<RowDataPacket[]>(
      `SELECT MAX(score) AS best_score, COUNT(*) AS total
       FROM quiz_attempts
       WHERE player_id = ?`,
      [playerId],
    );
    const row = rows[0];
    if (!row || Number(row.total) === 0) return null;
    return Number(row.best_score ?? 0);
  }

  async attemptsCount(playerId: number): Promise<number> {
    const [rows] = await this.pool.query<RowDataPacket[]>(
      'SELECT COUNT(*) AS total FROM quiz_attempts WHERE player_id = ?',
      [playerId],
    );
    return Number(rows[0]?.total ?? 0);
  }
}
