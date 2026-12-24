import type {
  AchievementView,
  DailyRecord,
  LevelRecord,
  PlayerInfo,
  ProgressEntry,
  QuizAttemptRecord,
  QuizQuestionRecord,
  Repositories,
  RunRecord,
} from '../../src/app/ports';
import { loadLevels } from './game';

const ACHIEVEMENT_CODES = [
  ['first-clear', 'achievement.firstClear.title', 'achievement.firstClear.desc'],
  ['no-undo', 'achievement.noUndo.title', 'achievement.noUndo.desc'],
  ['quick-clear', 'achievement.quickClear.title', 'achievement.quickClear.desc'],
  ['window-master', 'achievement.windowMaster.title', 'achievement.windowMaster.desc'],
  ['all-clear', 'achievement.allClear.title', 'achievement.allClear.desc'],
  ['quiz-ace', 'achievement.quizAce.title', 'achievement.quizAce.desc'],
] as const;

const QUIZ_QUESTIONS: QuizQuestionRecord[] = [
  {
    id: 1,
    code: 'stub-db',
    category: 'database',
    difficulty: 1,
    prompt: 'MySQL 默认端口是？',
    options: ['3306', '3307', '5432', '6379'],
    answerIndex: 0,
    explanation: 'MySQL 默认使用 3306 端口。',
    sortOrder: 1,
  },
  {
    id: 2,
    code: 'stub-code',
    category: 'code',
    difficulty: 1,
    prompt: '二进制 1011 的十进制是？',
    options: ['9', '10', '11', '12'],
    answerIndex: 2,
    explanation: '1011₂ = 11。',
    sortOrder: 2,
  },
  {
    id: 3,
    code: 'stub-computer',
    category: 'computer',
    difficulty: 1,
    prompt: '1 KB 等于多少字节？',
    options: ['1000', '1024', '512', '2048'],
    answerIndex: 1,
    explanation: '1 KB = 1024 B。',
    sortOrder: 3,
  },
  {
    id: 4,
    code: 'stub-game',
    category: 'game',
    difficulty: 1,
    prompt: '撤销的快捷键是？',
    options: ['Ctrl+Z', 'Ctrl+R', 'Ctrl+C', 'Ctrl+X'],
    answerIndex: 0,
    explanation: 'Ctrl+Z 撤销。',
    sortOrder: 4,
  },
];

/** 内存版仓储桩，用于不依赖 MySQL 的应用层测试。 */
export function createRepositoriesStub(): Repositories {
  const levels: LevelRecord[] = loadLevels().map((level, index) => ({
    ...level,
    id: index + 1,
    sortOrder: index + 1,
    isDaily: true,
  }));
  let nextPlayerId = 1;
  const players: PlayerInfo[] = [];
  const progress = new Map<string, ProgressEntry>();
  const runs: RunRecord[] = [];
  const settings = new Map<number, Record<string, string>>();
  const unlocked = new Set<string>();
  const daily = new Map<string, DailyRecord>();
  const quizAttempts: QuizAttemptRecord[] = [];
  let nextQuizAttemptId = 1;
  const progressKey = (playerId: number, levelId: number) => `${playerId}:${levelId}`;

  return {
    players: {
      async list() {
        return players.map((p) => ({ ...p }));
      },
      async create(nickname: string) {
        const trimmed = nickname.trim();
        if (!trimmed) throw new Error('昵称不能为空');
        if (players.some((p) => p.nickname === trimmed)) {
          throw new Error('该昵称已存在');
        }
        const player: PlayerInfo = {
          id: nextPlayerId,
          nickname: trimmed,
          isActive: players.length === 0,
          createdAt: '2026-12-17 00:00:00',
          lastPlayedAt: null,
        };
        nextPlayerId += 1;
        players.push(player);
        return { ...player };
      },
      async remove(id: number) {
        if (players.length <= 1) throw new Error('至少保留一个档案');
        const target = players.find((p) => p.id === id);
        if (!target) return;
        const index = players.indexOf(target);
        players.splice(index, 1);
        if (target.isActive && players[0]) players[0].isActive = true;
        for (const key of [...progress.keys()]) {
          if (key.startsWith(`${id}:`)) progress.delete(key);
        }
      },
      async setActive(id: number) {
        for (const player of players) player.isActive = player.id === id;
      },
      async getActive() {
        const active = players.find((p) => p.isActive);
        return active ? { ...active } : null;
      },
      async touchLastPlayed(id: number) {
        const target = players.find((p) => p.id === id);
        if (target) target.lastPlayedAt = '2026-12-17 12:00:00';
      },
    },
    levels: {
      async list() {
        return levels.map((l) => ({ ...l }));
      },
      async getBySlug(slug: string) {
        const found = levels.find((l) => l.slug === slug);
        return found ? { ...found } : null;
      },
      async getById(id: number) {
        const found = levels.find((l) => l.id === id);
        return found ? { ...found } : null;
      },
      async getNext(currentLevelId: number) {
        const current = levels.find((l) => l.id === currentLevelId);
        if (!current) return null;
        const next = levels.find((l) => l.sortOrder > current.sortOrder);
        return next ? { ...next } : null;
      },
    },
    progress: {
      async get(playerId: number, levelId: number) {
        const found = progress.get(progressKey(playerId, levelId));
        return found ? { ...found } : null;
      },
      async listByPlayer(playerId: number) {
        return [...progress.entries()]
          .filter(([key]) => key.startsWith(`${playerId}:`))
          .map(([, value]) => ({ ...value }));
      },
      async saveBest(playerId: number, levelId: number, best) {
        progress.set(progressKey(playerId, levelId), {
          levelId,
          completed: best.completed,
          bestTimeMs: best.bestTimeMs,
          bestSteps: best.bestSteps,
          bestWindowMoves: best.bestWindowMoves,
        });
      },
    },
    runs: {
      async add(input) {
        runs.push({
          id: runs.length + 1,
          ...input,
          createdAt: '2026-12-17 12:00:00',
        });
      },
      async listByPlayer(playerId: number, limit = 20) {
        return runs
          .filter((run) => run.playerId === playerId)
          .slice(-limit)
          .reverse()
          .map((run) => ({ ...run }));
      },
    },
    settings: {
      async getAll(playerId: number) {
        return { ...(settings.get(playerId) ?? {}) };
      },
      async set(playerId: number, key: string, value: string) {
        const current = settings.get(playerId) ?? {};
        current[key] = value;
        settings.set(playerId, current);
      },
    },
    achievements: {
      async listForPlayer(playerId: number): Promise<AchievementView[]> {
        return ACHIEVEMENT_CODES.map(([code, titleKey, descriptionKey]) => ({
          code,
          titleKey,
          descriptionKey,
          unlockedAt: unlocked.has(`${playerId}:${code}`)
            ? '2026-12-17 12:00:00'
            : null,
        }));
      },
      async unlock(playerId: number, code: string) {
        const known = ACHIEVEMENT_CODES.some(([c]) => c === code);
        if (!known) return false;
        const key = `${playerId}:${code}`;
        if (unlocked.has(key)) return false;
        unlocked.add(key);
        return true;
      },
    },
    daily: {
      async getByDate(date: string) {
        const found = daily.get(date);
        return found ? { ...found } : null;
      },
      async create(record: DailyRecord) {
        daily.set(record.date, { ...record });
      },
    },
    quiz: {
      async listQuestions(): Promise<QuizQuestionRecord[]> {
        return QUIZ_QUESTIONS.map((question) => ({
          ...question,
          options: [...question.options],
        }));
      },
      async addAttempt(input) {
        quizAttempts.push({
          id: nextQuizAttemptId,
          ...input,
          createdAt: '2026-12-17 12:00:00',
        });
        nextQuizAttemptId += 1;
      },
      async listAttempts(playerId: number, limit = 5) {
        return quizAttempts
          .filter((attempt) => attempt.playerId === playerId)
          .slice(-limit)
          .reverse()
          .map((attempt) => ({ ...attempt }));
      },
      async bestScore(playerId: number) {
        const scores = quizAttempts
          .filter((attempt) => attempt.playerId === playerId)
          .map((attempt) => attempt.score);
        return scores.length > 0 ? Math.max(...scores) : null;
      },
      async attemptsCount(playerId: number) {
        return quizAttempts.filter((attempt) => attempt.playerId === playerId)
          .length;
      },
    },
  };
}
