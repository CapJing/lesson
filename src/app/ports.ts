import type { QuizQuestion } from '../core/quiz';
import type { BestRecord, LevelConfig } from '../core/types';

export interface PlayerInfo {
  id: number;
  nickname: string;
  isActive: boolean;
  createdAt: string;
  lastPlayedAt: string | null;
}

export interface LevelRecord extends LevelConfig {
  id: number;
  sortOrder: number;
  isDaily: boolean;
}

export interface ProgressEntry extends BestRecord {
  levelId: number;
}

export interface RunRecord {
  id: number;
  playerId: number;
  levelId: number;
  timeMs: number;
  steps: number;
  windowMoves: number;
  result: 'completed' | 'failed' | 'abandoned';
  createdAt: string;
}

export interface RunInput {
  playerId: number;
  levelId: number;
  timeMs: number;
  steps: number;
  windowMoves: number;
  result: 'completed' | 'failed' | 'abandoned';
}

export interface AchievementView {
  code: string;
  titleKey: string;
  descriptionKey: string;
  unlockedAt: string | null;
}

export interface DailyRecord {
  date: string;
  seed: string;
  levelId: number | null;
}

export interface QuizQuestionRecord extends QuizQuestion {
  sortOrder: number;
}

export interface QuizAttemptInput {
  playerId: number;
  category: string;
  totalQuestions: number;
  correctCount: number;
  score: number;
  maxStreak: number;
  durationMs: number;
}

export interface QuizAttemptRecord extends QuizAttemptInput {
  id: number;
  createdAt: string;
}

export interface PlayerRepositoryPort {
  list(): Promise<PlayerInfo[]>;
  create(nickname: string): Promise<PlayerInfo>;
  remove(id: number): Promise<void>;
  setActive(id: number): Promise<void>;
  getActive(): Promise<PlayerInfo | null>;
  touchLastPlayed(id: number): Promise<void>;
}

export interface LevelRepositoryPort {
  list(): Promise<LevelRecord[]>;
  getBySlug(slug: string): Promise<LevelRecord | null>;
  getById(id: number): Promise<LevelRecord | null>;
  getNext(currentLevelId: number): Promise<LevelRecord | null>;
}

export interface ProgressRepositoryPort {
  get(playerId: number, levelId: number): Promise<ProgressEntry | null>;
  listByPlayer(playerId: number): Promise<ProgressEntry[]>;
  saveBest(
    playerId: number,
    levelId: number,
    best: BestRecord,
  ): Promise<void>;
}

export interface RunRepositoryPort {
  add(input: RunInput): Promise<void>;
  listByPlayer(playerId: number, limit?: number): Promise<RunRecord[]>;
}

export interface SettingsRepositoryPort {
  getAll(playerId: number): Promise<Record<string, string>>;
  set(playerId: number, key: string, value: string): Promise<void>;
}

export interface AchievementRepositoryPort {
  listForPlayer(playerId: number): Promise<AchievementView[]>;
  unlock(playerId: number, code: string): Promise<boolean>;
}

export interface DailyRepositoryPort {
  getByDate(date: string): Promise<DailyRecord | null>;
  create(record: DailyRecord): Promise<void>;
}

export interface QuizRepositoryPort {
  listQuestions(): Promise<QuizQuestionRecord[]>;
  addAttempt(input: QuizAttemptInput): Promise<void>;
  listAttempts(playerId: number, limit?: number): Promise<QuizAttemptRecord[]>;
  bestScore(playerId: number): Promise<number | null>;
  attemptsCount(playerId: number): Promise<number>;
}

export interface Repositories {
  players: PlayerRepositoryPort;
  levels: LevelRepositoryPort;
  progress: ProgressRepositoryPort;
  runs: RunRepositoryPort;
  settings: SettingsRepositoryPort;
  achievements: AchievementRepositoryPort;
  daily: DailyRepositoryPort;
  quiz: QuizRepositoryPort;
}
