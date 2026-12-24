import { describe, expect, it } from 'vitest';
import {
  cloneWindows,
  computeConnections,
  findConnectionForDoor,
  findSnapSuggestion,
  materializeWindows,
  windowRect,
} from '../../src/core/alignment';
import { clamp, distanceBetween, overlaps } from '../../src/core/geometry';
import {
  actorFitsDoor,
  allKeyIds,
  allKeysCollected,
  cloneLevelState,
  createInitialState,
  getRoom,
  isDoorPassable,
  respawnState,
  stepLevel,
} from '../../src/core/level';
import { mergeBest } from '../../src/core/scoring';
import type {
  ActorInput,
  Door,
  LevelConfig,
  LevelState,
  RoomConfig,
} from '../../src/core/types';
import { getLevel } from '../helpers/game';

const idle: ActorInput = { move: 0, jumpPressed: false };

function room(
  id: string,
  partial: Partial<RoomConfig> = {},
): RoomConfig {
  return {
    id,
    width: 320,
    height: 240,
    platforms: [],
    spikes: [],
    doors: [],
    keys: [],
    buttons: [],
    ...partial,
  };
}

function levelWith(
  rooms: RoomConfig[],
  initialWindows = rooms.map((r, index) => ({
    roomId: r.id,
    x: index * 320,
    y: 0,
  })),
): LevelConfig {
  return {
    slug: 'test-level',
    titleKey: 'level.1.title',
    startRoomId: rooms[0].id,
    spawn: { x: 24, y: 190 },
    tolerance: 10,
    initialWindows,
    rooms,
  };
}

describe('几何辅助函数', () => {
  it('overlaps 仅在有正面积交叠时为真，边缘相接不算', () => {
    expect(overlaps({ x: 0, y: 0, width: 10, height: 10 }, { x: 5, y: 5, width: 10, height: 10 })).toBe(true);
    expect(overlaps({ x: 0, y: 0, width: 10, height: 10 }, { x: 10, y: 0, width: 10, height: 10 })).toBe(false);
    expect(overlaps({ x: 0, y: 0, width: 10, height: 10 }, { x: 2, y: 2, width: 3, height: 3 })).toBe(true);
    expect(overlaps({ x: 0, y: 0, width: 10, height: 10 }, { x: 0, y: 10, width: 10, height: 10 })).toBe(false);
  });

  it('clamp 与 distanceBetween 计算正确', () => {
    expect(clamp(-5, 0, 10)).toBe(0);
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(25, 0, 10)).toBe(10);
    expect(distanceBetween(0, 0, 3, 4)).toBe(5);
    expect(distanceBetween(2, 2, 2, 2)).toBe(0);
  });
});

describe('窗口对齐与磁吸辅助逻辑', () => {
  it('materializeWindows 支持自定义原点，克隆互不影响', () => {
    const level = getLevel('level-03');
    const windows = materializeWindows(level, 100, 200);
    expect(windows[0]).toEqual({
      roomId: 'r-a',
      x: 100,
      y: 200,
      width: 320,
      height: 240,
    });
    expect(windows[1].x).toBe(452);
    expect(windows[1].y).toBe(214);

    const clone = cloneWindows(windows);
    clone[0].x = 999;
    expect(windows[0].x).toBe(100);
    expect(windowRect(windows[0])).toEqual({
      x: 100,
      y: 200,
      width: 320,
      height: 240,
    });
  });

  it('materializeWindows 遇到不存在的房间会抛错', () => {
    const level = levelWith([room('r-a')], [
      { roomId: 'missing', x: 0, y: 0 },
    ]);
    expect(() => materializeWindows(level)).toThrow(/不存在的房间/);
  });

  it('拖动右门房间向对方左门磁吸时返回正确目标', () => {
    const level = getLevel('level-03');
    const windows = materializeWindows(level).map((w) => {
      if (w.roomId === 'r-a') return { ...w, x: 348, y: 16 };
      return { ...w, x: 640, y: 0 };
    });
    const snap = findSnapSuggestion(level, windows, 'r-a', 36);
    expect(snap).not.toBeNull();
    expect(snap?.x).toBe(320);
    expect(snap?.y).toBe(0);
    expect(snap?.alignedWith).toEqual({
      roomId: 'r-b',
      doorId: 'a-right',
      otherDoorId: 'b-left',
    });
    expect(snap?.dx).toBe(-28);
    expect(snap?.dy).toBe(-16);
  });

  it('磁吸在窗口缺失或房间不存在时返回 null', () => {
    const level = getLevel('level-03');
    const windows = materializeWindows(level);
    expect(findSnapSuggestion(level, windows, 'nope', 36)).toBeNull();
    expect(
      findSnapSuggestion(
        level,
        windows.filter((w) => w.roomId !== 'r-b'),
        'r-b',
        36,
      ),
    ).toBeNull();
    expect(
      findSnapSuggestion(
        level,
        windows.filter((w) => w.roomId !== 'r-a'),
        'r-b',
        36,
      ),
    ).toBeNull();
  });

  it('多个候选门对时优先最近者且同一扇门只连接一次', () => {
    const doorA: Door = { id: 'a-right', side: 'right', y: 152, height: 64 };
    const level = levelWith(
      [
        room('a', { doors: [doorA] }),
        room('b', { doors: [{ id: 'b-left', side: 'left', y: 152, height: 64 }] }),
        room('c', { doors: [{ id: 'c-left', side: 'left', y: 152, height: 64 }] }),
      ],
      [
        { roomId: 'a', x: 0, y: 0 },
        { roomId: 'b', x: 320, y: 0 },
        { roomId: 'c', x: 326, y: 0 },
      ],
    );
    const connections = computeConnections(level, materializeWindows(level));
    expect(connections).toHaveLength(2);
    expect(connections[0].to.roomId).toBe('b');
    expect(connections[1].from.doorId).toBe('b-left');

    // 自定义更严格的公差只会保留完全对齐的 a-b，拒绝距离 6 的 a-c
    const strict = computeConnections(level, materializeWindows(level), 2);
    expect(strict).toHaveLength(2);
    expect(strict[0].to).toEqual({ roomId: 'b', doorId: 'b-left' });
    // 缺少窗口时安全跳过
    expect(
      computeConnections(
        level,
        materializeWindows(level).filter((w) => w.roomId !== 'a'),
      ),
    ).toHaveLength(0);

    const found = findConnectionForDoor(connections, 'a', 'a-right');
    expect(found?.to).toEqual({ roomId: 'b', doorId: 'b-left' });
    expect(findConnectionForDoor(connections, 'a', 'none')).toBeUndefined();
  });
});

describe('关卡状态辅助函数与边界分支', () => {
  it('getRoom 在房间不存在时抛错', () => {
    expect(() => getRoom(getLevel('level-01'), 'missing')).toThrow(/不存在房间/);
  });

  it('cloneLevelState 深拷贝，修改副本不影响原状态', () => {
    const state = createInitialState(getLevel('level-05'));
    state.collectedKeys.push('k1');
    const copy = cloneLevelState(state);
    copy.actor.x = 999;
    copy.collectedKeys.push('k2');
    copy.status = 'completed';
    expect(state.actor.x).toBe(24);
    expect(state.collectedKeys).toEqual(['k1']);
    expect(state.status).toBe('playing');
  });

  it('钥匙与门可通行判定覆盖所有分支', () => {
    const level = getLevel('level-05');
    expect(allKeyIds(level)).toEqual(['k1']);
    const state = createInitialState(level);
    expect(allKeysCollected(level, state)).toBe(false);
    state.collectedKeys.push('k1');
    expect(allKeysCollected(level, state)).toBe(true);

    const unlocked: Door = { id: 'd1', side: 'left', y: 152, height: 64 };
    const locked: Door = { ...unlocked, locked: true };
    expect(isDoorPassable(unlocked, state)).toBe(true);
    expect(isDoorPassable(locked, state)).toBe(false);
    state.openDoorIds.push('d1');
    expect(isDoorPassable(locked, state)).toBe(true);
  });

  it('actorFitsDoor 检查角色是否完全位于门洞高度范围内', () => {
    const door: Door = { id: 'd1', side: 'right', y: 152, height: 64 };
    const upperDoor: Door = { ...door, y: 88 };
    expect(actorFitsDoor(190, 26, door)).toBe(true);
    expect(actorFitsDoor(126, 26, upperDoor)).toBe(true);
    expect(actorFitsDoor(191, 26, door)).toBe(false);
    expect(actorFitsDoor(80, 26, upperDoor)).toBe(false);
  });

  it('respawnState 重置角色、钥匙与机关并累加失败次数', () => {
    const level = getLevel('level-05');
    const state = createInitialState(level);
    state.actor.roomId = 'r-b';
    state.actor.x = 200;
    state.collectedKeys.push('k1');
    state.pressedButtons.push('b');
    state.openDoorIds.push('a-right');
    state.status = 'completed';
    respawnState(level, state);
    expect(state.actor).toMatchObject({
      roomId: 'r-a',
      x: level.spawn.x,
      y: level.spawn.y,
      vx: 0,
      vy: 0,
    });
    expect(state.collectedKeys).toEqual([]);
    expect(state.pressedButtons).toEqual([]);
    expect(state.openDoorIds).toEqual([]);
    expect(state.status).toBe('playing');
    expect(state.deaths).toBe(1);
  });

  it('已通关状态不再推进时间或产生事件', () => {
    const level = getLevel('level-01');
    const state = createInitialState(level);
    state.status = 'completed';
    state.timeMs = 123;
    const result = stepLevel(level, state, { move: 1, jumpPressed: true }, 1 / 60, []);
    expect(result.events).toEqual([]);
    expect(result.state.timeMs).toBe(123);
    expect(result.state.actor.x).toBe(24);
  });

  it('水平碰撞分别处理右移、左移与静止重叠', () => {
    const level = levelWith([
      room('r-a', {
        platforms: [{ x: 100, y: 200, width: 80, height: 20 }],
      }),
    ]);

    // 向右撞到侧面：被推回平台左侧
    const right = createInitialState(level);
    right.actor.x = 170;
    right.actor.y = 200;
    const rightResult = stepLevel(level, right, { move: 1, jumpPressed: false }, 1 / 60, []);
    expect(rightResult.state.actor.x).toBe(82);

    // 向左撞到侧面：被推到平台右侧
    const left = createInitialState(level);
    left.actor.x = 179;
    left.actor.y = 200;
    const leftResult = stepLevel(level, left, { move: -1, jumpPressed: false }, 1 / 60, []);
    expect(leftResult.state.actor.x).toBe(180);

    // 静止且与平台重叠：按中心位置推出
    const still = createInitialState(level);
    still.actor.x = 110;
    still.actor.y = 200;
    const stillResult = stepLevel(level, still, idle, 1 / 60, []);
    expect(stillResult.state.actor.x).toBe(82);
  });

  it('上升顶到平台底部与顶到房间上边界都会被限制', () => {
    const level = getLevel('level-08');
    let state: LevelState = createInitialState(level);
    state.actor.x = 270;
    state.actor.y = 190;
    state.actor.onGround = true;
    let minY = state.actor.y;
    for (let i = 0; i < 20; i += 1) {
      state = stepLevel(
        level,
        state,
        { move: 0, jumpPressed: i === 0 },
        1 / 60,
        [],
      ).state;
      minY = Math.min(minY, state.actor.y);
    }
    // level-08 平台 y=160、高 16，角色从下方起跳会被挡在 y=176
    expect(minY).toBe(176);

    const topLevel = levelWith([room('r-a')]);
    const top = createInitialState(topLevel);
    top.actor.y = -5;
    top.actor.vy = -100;
    const result = stepLevel(topLevel, top, idle, 1 / 60, []);
    expect(result.state.actor.y).toBe(0);
    expect(result.state.actor.vy).toBe(0);
  });

  it('mergeBest 在成绩持平或更差时不刷新纪录', () => {
    const existing = {
      completed: true,
      bestTimeMs: 1000,
      bestSteps: 5,
      bestWindowMoves: 2,
    };
    const equal = mergeBest(existing, { timeMs: 1000, steps: 5, windowMoves: 2 });
    expect(equal.newBestTime).toBe(false);
    expect(equal.newBestSteps).toBe(false);
    expect(equal.newBestWindowMoves).toBe(false);
    expect(equal.bestTimeMs).toBe(1000);
    const mixed = mergeBest(existing, { timeMs: 900, steps: 7, windowMoves: 1 });
    expect(mixed.newBestTime).toBe(true);
    expect(mixed.newBestSteps).toBe(false);
    expect(mixed.newBestWindowMoves).toBe(true);
    expect(mixed.bestSteps).toBe(5);
    expect(mixed.bestWindowMoves).toBe(1);
  });
});
