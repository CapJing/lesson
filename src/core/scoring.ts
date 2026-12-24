import type { BestRecord, RunResult } from './types';

export interface BestUpdate extends BestRecord {
  newBestTime: boolean;
  newBestSteps: boolean;
  newBestWindowMoves: boolean;
}

function isBetter(candidate: number, existing: number | null): boolean {
  return existing === null || candidate < existing;
}

/** 合并历史最佳成绩与本次结算结果，返回更新后的记录及刷新项。 */
export function mergeBest(
  existing: BestRecord | null | undefined,
  result: RunResult,
): BestUpdate {
  const base: BestRecord = existing ?? {
    bestTimeMs: null,
    bestSteps: null,
    bestWindowMoves: null,
    completed: false,
  };
  const newBestTime = isBetter(result.timeMs, base.bestTimeMs);
  const newBestSteps = isBetter(result.steps, base.bestSteps);
  const newBestWindowMoves = isBetter(result.windowMoves, base.bestWindowMoves);
  return {
    completed: true,
    bestTimeMs: newBestTime ? result.timeMs : base.bestTimeMs,
    bestSteps: newBestSteps ? result.steps : base.bestSteps,
    bestWindowMoves: newBestWindowMoves ? result.windowMoves : base.bestWindowMoves,
    newBestTime,
    newBestSteps,
    newBestWindowMoves,
  };
}
