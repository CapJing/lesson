import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { GameSession } from '../../src/app/session';
import { materializeWindows } from '../../src/core/alignment';
import type {
  ActorInput,
  ActorState,
  LevelConfig,
  LevelState,
  WindowPlacement,
} from '../../src/core/types';

const seedPath = resolve(process.cwd(), 'db/seed/levels.json');

let cachedLevels: LevelConfig[] | null = null;

export function loadLevels(): LevelConfig[] {
  if (!cachedLevels) {
    const parsed = JSON.parse(readFileSync(seedPath, 'utf8')) as {
      levels: LevelConfig[];
    };
    cachedLevels = parsed.levels;
  }
  return cachedLevels;
}

export function getLevel(slug: string): LevelConfig {
  const level = loadLevels().find((l) => l.slug === slug);
  if (!level) throw new Error(`找不到关卡 ${slug}`);
  return level;
}

export interface BotContext {
  actor: ActorState;
  state: LevelState;
  tick: number;
}

export type BotPolicy = (context: BotContext) => ActorInput;

export interface LevelSolution {
  windows?: WindowPlacement[];
  policy: BotPolicy;
  maxTicks?: number;
}

export interface SolveResult {
  session: GameSession;
  ticks: number;
  completed: boolean;
}

export function solveLevel(level: LevelConfig, solution: LevelSolution): SolveResult {
  const config: LevelConfig = solution.windows
    ? { ...level, initialWindows: solution.windows }
    : level;
  const session = new GameSession(config, {
    initialWindows: materializeWindows(config),
  });
  const maxTicks = solution.maxTicks ?? 1200;
  let ticks = 0;
  while (session.state.status === 'playing' && ticks < maxTicks) {
    const input = solution.policy({
      actor: session.state.actor,
      state: session.state,
      tick: ticks,
    });
    session.step(input, 1 / 60);
    ticks += 1;
  }
  return {
    session,
    ticks,
    completed: session.state.status === 'completed',
  };
}

export function walkRight(): ActorInput {
  return { move: 1, jumpPressed: false };
}

export interface JumpTrigger {
  roomId?: string;
  minX: number;
  maxX: number;
  minY?: number;
  maxY?: number;
}

/** 一直向右走，在给定位置区间且落地时起跳。 */
export function rightJumper(triggers: JumpTrigger[]): BotPolicy {
  return ({ actor }) => {
    const shouldJump =
      actor.onGround &&
      triggers.some(
        (t) =>
          (t.roomId === undefined || t.roomId === actor.roomId) &&
          actor.x >= t.minX &&
          actor.x <= t.maxX &&
          (t.minY === undefined || actor.y >= t.minY) &&
          (t.maxY === undefined || actor.y <= t.maxY),
      );
    return { move: 1, jumpPressed: shouldJump };
  };
}
