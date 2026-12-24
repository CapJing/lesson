import type { WindowPlacement } from '../../src/core/types';
import type { LevelSolution } from '../helpers/game';
import { rightJumper, walkRight } from '../helpers/game';

const aligned2 = (
  secondY = 0,
  secondX = 320,
): WindowPlacement[] => [
  { roomId: 'r-a', x: 0, y: 0 },
  { roomId: 'r-b', x: secondX, y: secondY },
];

const aligned3 = (
  bY = 0,
  cY = 0,
): WindowPlacement[] => [
  { roomId: 'r-a', x: 0, y: 0 },
  { roomId: 'r-b', x: 320, y: bY },
  { roomId: 'r-c', x: 640, y: cY },
];

const solutions: Record<string, LevelSolution> = {
  'level-01': { policy: walkRight, maxTicks: 400 },
  'level-02': {
    policy: rightJumper([{ minX: 154, maxX: 165 }]),
    maxTicks: 500,
  },
  'level-03': {
    windows: aligned2(),
    policy: walkRight,
    maxTicks: 600,
  },
  'level-04': {
    windows: aligned2(-64),
    policy: rightJumper([{ roomId: 'r-a', minX: 138, maxX: 148 }]),
    maxTicks: 700,
  },
  'level-05': {
    windows: aligned2(),
    policy: walkRight,
    maxTicks: 600,
  },
  'level-06': {
    windows: aligned2(),
    policy: walkRight,
    maxTicks: 600,
  },
  'level-07': {
    windows: aligned3(),
    policy: walkRight,
    maxTicks: 800,
  },
  'level-08': {
    policy: rightJumper([
      { minX: 76, maxX: 86 },
      { minX: 198, maxX: 208 },
    ]),
    maxTicks: 600,
  },
  'level-09': {
    windows: aligned2(-64),
    policy: rightJumper([{ roomId: 'r-a', minX: 116, maxX: 132 }]),
    maxTicks: 700,
  },
  'level-10': {
    windows: aligned2(),
    policy: rightJumper([
      { roomId: 'r-a', minX: 112, maxX: 122 },
      { roomId: 'r-b', minX: 90, maxX: 102 },
    ]),
    maxTicks: 800,
  },
  'level-11': {
    windows: aligned3(64, 0),
    policy: rightJumper([
      { roomId: 'r-b', minX: 176, maxX: 190, minY: 180 },
    ]),
    maxTicks: 900,
  },
  'level-12': {
    windows: aligned3(0, -64),
    policy: rightJumper([
      { roomId: 'r-a', minX: 104, maxX: 116 },
      { roomId: 'r-b', minX: 136, maxX: 148, minY: 180 },
      { roomId: 'r-c', minX: 84, maxX: 96 },
    ]),
    maxTicks: 1200,
  },
};

export function getSolution(slug: string): LevelSolution {
  const solution = solutions[slug];
  if (!solution) throw new Error(`缺少关卡 ${slug} 的官方解法`);
  return solution;
}
