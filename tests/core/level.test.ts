import { describe, expect, it } from 'vitest';
import { computeConnections, materializeWindows } from '../../src/core/alignment';
import { createInitialState, stepLevel } from '../../src/core/level';
import { createSnapshot, restoreSnapshot } from '../../src/core/snapshot';
import { mergeBest } from '../../src/core/scoring';
import type { ActorInput, LevelState } from '../../src/core/types';
import { getLevel } from '../helpers/game';

const idle: ActorInput = { move: 0, jumpPressed: false };

function alignedWindows(slug: string, overrides: Record<string, { x: number; y: number }> = {}) {
  const level = getLevel(slug);
  return materializeWindows(level).map((w) =>
    overrides[w.roomId] ? { ...w, ...overrides[w.roomId] } : w,
  );
}

function stepOnce(levelSlug: string, state: LevelState, input: ActorInput, windows?: ReturnType<typeof alignedWindows>) {
  const level = getLevel(levelSlug);
  const connections = computeConnections(
    level,
    windows ?? materializeWindows(level),
  );
  return stepLevel(level, state, input, 1 / 60, connections);
}

describe('角色物理与关卡规则', () => {
  it('角色受重力落地并停在房间地面', () => {
    const level = getLevel('level-01');
    let state = createInitialState(level);
    expect(state.actor.onGround).toBe(false);
    for (let i = 0; i < 60; i += 1) {
      state = stepOnce('level-01', state, idle).state;
    }
    expect(state.actor.onGround).toBe(true);
    expect(state.actor.y).toBe(190);
    expect(state.timeMs).toBeCloseTo(1000, 5);
  });

  it('仅在地面可按跳跃，起跳计入步数并产生 jump 事件', () => {
    const level = getLevel('level-01');
    let state = createInitialState(level);
    for (let i = 0; i < 10; i += 1) {
      state = stepOnce('level-01', state, idle).state;
    }
    const jumped = stepOnce('level-01', state, { move: 0, jumpPressed: true });
    expect(jumped.events.some((e) => e.type === 'jump')).toBe(true);
    expect(jumped.state.actor.vy).toBeLessThan(0);
    expect(jumped.state.steps).toBe(1);
    expect(jumped.state.actor.onGround).toBe(false);

    const airJump = stepOnce('level-01', jumped.state, {
      move: 0,
      jumpPressed: true,
    });
    expect(airJump.events.some((e) => e.type === 'jump')).toBe(false);
    expect(airJump.state.steps).toBe(1);
  });

  it('跳跃可越过尖刺并最终落在出口通关', () => {
    const level = getLevel('level-02');
    let state = createInitialState(level);
    for (let i = 0; i < 60; i += 1) {
      state = stepOnce('level-02', state, idle).state;
    }
    for (let i = 0; i < 200; i += 1) {
      const shouldJump =
        state.actor.onGround && state.actor.x >= 154 && state.actor.x <= 165;
      const result = stepOnce('level-02', state, {
        move: 1,
        jumpPressed: shouldJump,
      });
      state = result.state;
      if (state.status === 'completed') break;
    }
    expect(state.status).toBe('completed');
    expect(state.deaths).toBe(0);
  });

  it('碰到尖刺会重置角色、钥匙与机关并累计失败次数', () => {
    const level = getLevel('level-02');
    const state: LevelState = createInitialState(level);
    state.actor.x = 190;
    state.actor.y = 190;
    state.collectedKeys = ['k1'];
    state.pressedButtons = ['x'];
    state.openDoorIds = ['a-right'];
    const result = stepOnce('level-02', state, idle);
    expect(result.events.some((e) => e.type === 'died')).toBe(true);
    expect(result.state.deaths).toBe(1);
    expect(result.state.actor.roomId).toBe(level.startRoomId);
    expect(result.state.actor.x).toBe(level.spawn.x);
    expect(result.state.collectedKeys).toEqual([]);
    expect(result.state.pressedButtons).toEqual([]);
    expect(result.state.openDoorIds).toEqual([]);
    expect(result.state.status).toBe('playing');
  });

  it('掉出房间底部会重生', () => {
    const state = createInitialState(getLevel('level-01'));
    state.actor.y = 500;
    const result = stepOnce('level-01', state, idle);
    expect(result.events.some((e) => e.type === 'died')).toBe(true);
    expect(result.state.actor.y).toBe(190);
    expect(result.state.deaths).toBe(1);
  });

  it('未对齐门洞时左右边界阻挡角色', () => {
    const level = getLevel('level-01');
    const state = createInitialState(level);
    state.actor.x = -10;
    const left = stepOnce('level-01', state, { move: -1, jumpPressed: false });
    expect(left.state.actor.x).toBe(0);
    expect(left.state.steps).toBe(0);

    const rightState = createInitialState(level);
    rightState.actor.x = 310;
    const right = stepOnce('level-01', rightState, { move: 1, jumpPressed: false });
    expect(right.state.actor.x).toBe(302);
    expect(right.events.some((e) => e.type === 'door-cross')).toBe(false);
  });

  it('锁住的机关门需先踩按钮解锁才能通过', () => {
    const level = getLevel('level-06');
    const windows = alignedWindows('level-06', {
      'r-b': { x: 320, y: 0 },
    });
    let state = createInitialState(level);
    state.actor.x = 300;
    const blocked = stepOnce('level-06', state, { move: 1, jumpPressed: false }, windows);
    expect(blocked.events.some((e) => e.type === 'door-cross')).toBe(false);
    expect(blocked.state.actor.roomId).toBe('r-a');

    // 走到按钮上触发开门
    state = createInitialState(level);
    state.actor.x = 142;
    state.actor.y = 190;
    const pressed = stepOnce('level-06', state, idle, windows);
    expect(pressed.events.some((e) => e.type === 'button')).toBe(true);
    expect(pressed.state.openDoorIds).toContain('a-right');

    // 解锁后可以穿过右门进入 r-b
    const opened = { ...pressed.state, actor: { ...pressed.state.actor, x: 301 } };
    const crossed = stepOnce('level-06', opened, { move: 1, jumpPressed: false }, windows);
    expect(crossed.events.some((e) => e.type === 'door-cross')).toBe(true);
    expect(crossed.state.actor.roomId).toBe('r-b');
  });

  it('跨窗口时按窗口上下偏移换算角色所在高度', () => {
    const level = getLevel('level-04');
    const windows = alignedWindows('level-04', { 'r-b': { x: 320, y: -64 } });
    const state = createInitialState(level);
    state.actor.x = 302;
    state.actor.y = 124; // 站在 r-a 高台上，脚底 150，对应上层门
    state.actor.onGround = true;
    const result = stepOnce('level-04', state, { move: 1, jumpPressed: false }, windows);
    expect(result.events.some((e) => e.type === 'door-cross')).toBe(true);
    expect(result.state.actor.roomId).toBe('r-b');
    expect(result.state.actor.x).toBe(1);
    // 全局 y = 124 + 0；在 r-b 局部 y = 124 - (-64) = 188（再叠加本 tick 的重力位移）
    expect(result.state.actor.y).toBeCloseTo(188 + (1100 / 60) / 60, 5);
    expect(result.state.steps).toBe(1);
  });

  it('从上层门进入带平台房间时会落到平台上', () => {
    const level = getLevel('level-11');
    const windows = alignedWindows('level-11', {
      'r-b': { x: 320, y: 64 },
      'r-c': { x: 640, y: 0 },
    });
    const state = createInitialState(level);
    state.actor.x = 302;
    state.actor.y = 190;
    const result = stepOnce('level-11', state, { move: 1, jumpPressed: false }, windows);
    expect(result.events.some((e) => e.type === 'door-cross')).toBe(true);
    expect(result.state.actor.roomId).toBe('r-b');
    // r-b 左上平台 top=150，角色应落在平台上 y=124
    expect(result.state.actor.y).toBe(124);
  });

  it('未收集全部钥匙时到达出口不会通关', () => {
    const level = getLevel('level-05');
    const windows = alignedWindows('level-05', { 'r-b': { x: 320, y: 0 } });
    const state = createInitialState(level);
    state.actor.roomId = 'r-b';
    state.actor.x = 270;
    state.actor.y = 190;
    const withoutKey = stepOnce('level-05', state, idle, windows);
    expect(withoutKey.state.status).toBe('playing');
    expect(withoutKey.events.some((e) => e.type === 'completed')).toBe(false);

    state.collectedKeys = ['k1'];
    const withKey = stepOnce('level-05', state, idle, windows);
    expect(withKey.state.status).toBe('completed');
    expect(withKey.events.some((e) => e.type === 'completed')).toBe(true);
  });

  it('收集钥匙会去重并触发 key 事件', () => {
    const level = getLevel('level-05');
    const state = createInitialState(level);
    state.actor.x = 148;
    state.actor.y = 190;
    const picked = stepOnce('level-05', state, idle);
    expect(picked.events.some((e) => e.type === 'key' && e.id === 'k1')).toBe(true);
    expect(picked.state.collectedKeys).toEqual(['k1']);
    const again = stepOnce('level-05', picked.state, idle);
    expect(again.state.collectedKeys).toEqual(['k1']);
  });

  it('快照恢复与原状态完全隔离', () => {
    const state = createInitialState(getLevel('level-05'));
    state.collectedKeys.push('k1');
    const snapshot = createSnapshot(state);
    const restored = restoreSnapshot(snapshot);
    restored.collectedKeys.push('k2');
    restored.actor.x = 999;
    expect(state.collectedKeys).toEqual(['k1']);
    expect(state.actor.x).toBe(24);
    expect(snapshot.collectedKeys).toEqual(['k1']);
  });

  it('最佳成绩只在新纪录更好时刷新', () => {
    const first = mergeBest(null, { timeMs: 10000, steps: 8, windowMoves: 2 });
    expect(first.bestTimeMs).toBe(10000);
    expect(first.newBestTime).toBe(true);
    const worse = mergeBest(first, { timeMs: 12000, steps: 10, windowMoves: 3 });
    expect(worse.bestTimeMs).toBe(10000);
    expect(worse.newBestTime).toBe(false);
    const better = mergeBest(worse, { timeMs: 8000, steps: 6, windowMoves: 1 });
    expect(better.bestTimeMs).toBe(8000);
    expect(better.newBestTime).toBe(true);
    expect(better.newBestSteps).toBe(true);
  });
});
