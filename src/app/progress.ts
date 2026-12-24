import { mergeBest } from '../core/scoring';
import type { BestRecord, RunResult } from '../core/types';
import type {
  AchievementRepositoryPort,
  LevelRepositoryPort,
  ProgressRepositoryPort,
  RunRepositoryPort,
} from './ports';

export interface CompletionOutcome {
  update: ReturnType<typeof mergeBest>;
  newAchievements: string[];
  completedCount: number;
  totalLevels: number;
}

const ALL_LEVELS_ACHIEVEMENT = 'all-clear';

function chooseAchievements(params: {
  result: RunResult;
  usedUndo: boolean;
  completedCount: number;
  totalLevels: number;
}): string[] {
  const codes = ['first-clear'];
  if (!params.usedUndo) codes.push('no-undo');
  if (params.result.timeMs <= 60_000) codes.push('quick-clear');
  if (params.result.windowMoves <= 2) codes.push('window-master');
  if (params.totalLevels > 0 && params.completedCount >= params.totalLevels) {
    codes.push(ALL_LEVELS_ACHIEVEMENT);
  }
  return codes;
}

/** 处理通关结算：写战绩、更新最佳成绩、解锁成就。 */
export class ProgressService {
  constructor(
    private readonly deps: {
      progress: ProgressRepositoryPort;
      runs: RunRepositoryPort;
      achievements: AchievementRepositoryPort;
      levels: LevelRepositoryPort;
    },
  ) {}

  async recordCompletion(
    playerId: number,
    levelId: number,
    result: RunResult,
    options: { usedUndo?: boolean } = {},
  ): Promise<CompletionOutcome> {
    const existing = await this.deps.progress.get(playerId, levelId);
    const base: BestRecord | null = existing
      ? {
          completed: existing.completed,
          bestTimeMs: existing.bestTimeMs,
          bestSteps: existing.bestSteps,
          bestWindowMoves: existing.bestWindowMoves,
        }
      : null;
    const update = mergeBest(base, result);
    await this.deps.progress.saveBest(playerId, levelId, update);
    await this.deps.runs.add({
      playerId,
      levelId,
      timeMs: result.timeMs,
      steps: result.steps,
      windowMoves: result.windowMoves,
      result: 'completed',
    });

    const [progressEntries, levels] = await Promise.all([
      this.deps.progress.listByPlayer(playerId),
      this.deps.levels.list(),
    ]);
    const completedCount = progressEntries.filter((p) => p.completed).length;
    const candidateCodes = chooseAchievements({
      result,
      usedUndo: options.usedUndo ?? false,
      completedCount,
      totalLevels: levels.length,
    });
    const newAchievements: string[] = [];
    for (const code of candidateCodes) {
      const isNew = await this.deps.achievements.unlock(playerId, code);
      if (isNew) newAchievements.push(code);
    }
    return {
      update,
      newAchievements,
      completedCount,
      totalLevels: levels.length,
    };
  }
}
