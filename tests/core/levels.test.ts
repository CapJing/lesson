import { describe, expect, it } from 'vitest';
import {
  computeConnections,
  findSnapSuggestion,
  materializeWindows,
} from '../../src/core/alignment';
import type { LevelConfig, Rect, RoomConfig, WindowState } from '../../src/core/types';
import { getSolution } from '../fixtures/solutions';
import { loadLevels, solveLevel } from '../helpers/game';

function expectRectInsideRoom(
  room: RoomConfig,
  rect: Rect,
  label: string,
): void {
  expect(rect.x, `${label}.x`).toBeGreaterThanOrEqual(0);
  expect(rect.y, `${label}.y`).toBeGreaterThanOrEqual(0);
  expect(rect.width, `${label}.width`).toBeGreaterThan(0);
  expect(rect.height, `${label}.height`).toBeGreaterThan(0);
  expect(rect.x + rect.width, `${label}.right`).toBeLessThanOrEqual(room.width);
  expect(rect.y + rect.height, `${label}.bottom`).toBeLessThanOrEqual(room.height);
}

function validateLevelData(level: LevelConfig): void {
  const roomIds = new Set(level.rooms.map((r) => r.id));
  expect(level.rooms.length).toBeGreaterThan(0);
  expect(level.rooms.length).toBeLessThanOrEqual(4);
  expect(roomIds.size).toBe(level.rooms.length);
  expect(roomIds.has(level.startRoomId)).toBe(true);
  expect(level.tolerance ?? 10).toBeGreaterThan(0);

  // 初始窗口与房间一一对应且坐标唯一
  const windowRoomIds = level.initialWindows.map((w) => w.roomId);
  expect(new Set(windowRoomIds)).toEqual(roomIds);

  // 关卡内所有 id 唯一
  const doorIds = level.rooms.flatMap((r) => r.doors.map((d) => d.id));
  expect(new Set(doorIds).size).toBe(doorIds.length);
  const keyIds = level.rooms.flatMap((r) => r.keys.map((k) => k.id));
  expect(new Set(keyIds).size).toBe(keyIds.length);
  const buttonIds = level.rooms.flatMap((r) => r.buttons.map((b) => b.id));
  expect(new Set(buttonIds).size).toBe(buttonIds.length);

  let exitCount = 0;
  for (const room of level.rooms) {
    expect(room.width).toBe(320);
    expect(room.height).toBe(240);
    for (const platform of room.platforms) {
      expectRectInsideRoom(room, platform, `${room.id}.platform`);
    }
    for (const spike of room.spikes) {
      expectRectInsideRoom(room, spike, `${room.id}.spike`);
    }
    for (const door of room.doors) {
      expect(['left', 'right']).toContain(door.side);
      expect(door.y).toBeGreaterThanOrEqual(0);
      expect(door.y + door.height).toBeLessThanOrEqual(room.height);
    }
    for (const key of room.keys) {
      expectRectInsideRoom(room, key, `${room.id}.key.${key.id}`);
    }
    for (const button of room.buttons) {
      expectRectInsideRoom(room, button, `${room.id}.button`);
      // 按钮必须指向关卡内真实存在的门
      expect(doorIds).toContain(button.targetDoorId);
    }
    if (room.exit) {
      exitCount += 1;
      expectRectInsideRoom(room, room.exit, `${room.id}.exit`);
    }
  }
  expect(exitCount).toBe(1);

  // 所有上锁的门都必须有按钮可以打开
  const lockedDoorIds = level.rooms
    .flatMap((r) => r.doors)
    .filter((d) => d.locked)
    .map((d) => d.id);
  const buttonTargets = new Set(
    level.rooms.flatMap((r) => r.buttons.map((b) => b.targetDoorId)),
  );
  for (const doorId of lockedDoorIds) {
    expect(buttonTargets.has(doorId)).toBe(true);
  }

  // 出生点在起始房间内
  const startRoom = level.rooms.find((r) => r.id === level.startRoomId)!;
  expect(level.spawn.x).toBeGreaterThanOrEqual(0);
  expect(level.spawn.y).toBeGreaterThanOrEqual(0);
  expect(level.spawn.x).toBeLessThan(startRoom.width);
  expect(level.spawn.y).toBeLessThan(startRoom.height);

  // 初始窗口布局下没有误连接，保证需要玩家操作对齐
  const initialWindows = materializeWindows(level);
  expect(computeConnections(level, initialWindows)).toHaveLength(0);
}

describe('关卡数据完整性', () => {
  const levels = loadLevels();

  it('应有 12 个关卡，slug/titleKey 按顺序编号且数据全部合法', () => {
    expect(levels).toHaveLength(12);
    expect(levels.map((l) => l.slug)).toEqual(
      Array.from({ length: 12 }, (_, i) => `level-${String(i + 1).padStart(2, '0')}`),
    );
    expect(levels.map((l) => l.titleKey)).toEqual(
      Array.from({ length: 12 }, (_, i) => `level.${i + 1}.title`),
    );
    for (const level of levels) {
      validateLevelData(level);
    }
  });

  it.each(levels.map((level) => [level.slug, level] as const))(
    '%s 可通过官方解法完整通关',
    (slug, level) => {
      const solution = getSolution(slug);
      const result = solveLevel(level, solution);
      expect(result.completed).toBe(true);
      expect(result.session.state.status).toBe('completed');
      expect(result.session.state.deaths).toBe(0);
      expect(result.session.undoUsed).toBe(false);
      expect(result.session.windowMoves).toBe(0); // 解法直接使用目标窗口布局
      expect(result.ticks).toBeGreaterThan(0);
      expect(result.ticks).toBeLessThanOrEqual(solution.maxTicks ?? 1200);
      expect(result.session.getResult().timeMs).toBeGreaterThan(0);

      // 出口需要收集关卡内全部钥匙
      const allKeys = level.rooms.flatMap((r) => r.keys.map((k) => k.id));
      expect(new Set(result.session.state.collectedKeys)).toEqual(
        new Set(allKeys),
      );

      // 解法使用的窗口布局确实能让每个相邻房间门对连接起来
      const finalWindows = materializeWindows({
        ...level,
        initialWindows: solution.windows ?? level.initialWindows,
      });
      const connections = computeConnections(level, finalWindows);
      expect(connections).toHaveLength(
        Math.max(0, level.rooms.length - 1) * 2,
      );

      // 单房间关卡不需要移动窗口；多房间关卡必须提供目标布局
      if (level.rooms.length === 1) {
        expect(solution.windows).toBeUndefined();
      } else {
        expect(solution.windows).toBeDefined();
        expect(new Set(solution.windows!.map((w) => w.roomId))).toEqual(
          new Set(level.rooms.map((r) => r.id)),
        );
      }
    },
  );

  it('缺少官方解法时会给出明确错误', () => {
    expect(() => getSolution('not-a-level')).toThrow(/缺少关卡/);
  });
});

describe('窗口对齐可解性（磁吸）', () => {
  it('全部多房间关卡都能从初始布局按解法逐步磁吸到目标布局', () => {
    const levels = loadLevels();
    let multiRoomCount = 0;

    for (const level of levels) {
      if (level.rooms.length < 2) continue;
      multiRoomCount += 1;
      const solution = getSolution(level.slug);
      expect(solution.windows).toBeDefined();
      const targetPlacements = solution.windows!;
      const windows: WindowState[] = materializeWindows(level);

      for (const placement of targetPlacements) {
        const current = windows.find((w) => w.roomId === placement.roomId);
        expect(current).toBeDefined();
        if (
          current &&
          Math.abs(current.x - placement.x) < 0.001 &&
          Math.abs(current.y - placement.y) < 0.001
        ) {
          continue;
        }
        const suggestion = findSnapSuggestion(
          level,
          windows,
          placement.roomId,
          36,
        );
        expect(
          suggestion,
          `${level.slug} 无法把 ${placement.roomId} 磁吸到目标位置`,
        ).not.toBeNull();
        expect(suggestion?.x).toBe(placement.x);
        expect(suggestion?.y).toBe(placement.y);
        expect(suggestion?.distance).toBeLessThanOrEqual(36);
        if (current && suggestion) {
          current.x = suggestion.x;
          current.y = suggestion.y;
        }
        // 每完成一次关键对齐，都应至少产生一对门连接
        expect(computeConnections(level, windows).length).toBeGreaterThan(0);
      }

      // 最终所有窗口都位于解法目标位置，且所有相邻门对连接完成
      for (const placement of targetPlacements) {
        const current = windows.find((w) => w.roomId === placement.roomId);
        expect(current).toMatchObject({ x: placement.x, y: placement.y });
      }
      expect(computeConnections(level, windows)).toHaveLength(
        (level.rooms.length - 1) * 2,
      );
    }

    // 确认确实覆盖了全部 9 个多房间关卡
    expect(multiRoomCount).toBe(9);
  });
});
