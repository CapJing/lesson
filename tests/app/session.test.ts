import { describe, expect, it } from 'vitest';
import { GameSession } from '../../src/app/session';
import { ProgressService } from '../../src/app/progress';
import {
  ensureDailyChallenge,
  formatDateKey,
  hashString,
  pickDailyLevel,
} from '../../src/app/daily';
import { materializeWindows } from '../../src/core/alignment';
import { getLevel, walkRight } from '../helpers/game';
import { createRepositoriesStub } from '../helpers/stub-repos';

describe('应用层 GameSession', () => {
  it('移动窗口更新连接并按次统计 windowMoves', () => {
    const level = getLevel('level-03');
    const session = new GameSession(level);
    expect(session.connections).toHaveLength(0);
    const changed = session.updateWindowPosition('r-b', 320, 0, {
      countMove: true,
    });
    expect(changed).toBe(true);
    expect(session.windowMoves).toBe(1);
    expect(session.connections).toHaveLength(2);
    // 坐标未变化时不重复计数
    expect(
      session.updateWindowPosition('r-b', 320, 0, { countMove: true }),
    ).toBe(false);
    expect(session.windowMoves).toBe(1);
  });

  it('访问不存在的房间不抛错但返回 false', () => {
    const session = new GameSession(getLevel('level-01'));
    expect(session.updateWindowPosition('nope', 1, 2)).toBe(false);
  });

  it('suggestSnap 返回磁吸建议且不改变窗口位置', () => {
    const session = new GameSession(getLevel('level-03'));
    const snap = session.suggestSnap('r-b', 36);
    expect(snap).toMatchObject({ x: 320, y: 0 });
    expect(session.windows.find((w) => w.roomId === 'r-b')).toMatchObject({
      x: 352,
      y: 14,
    });
    expect(session.windowMoves).toBe(0);
    expect(session.suggestSnap('nope', 36)).toBeNull();
  });

  it('空撤销栈时 undoLast 返回 false 且不改变撤销标记', () => {
    const session = new GameSession(getLevel('level-01'));
    expect(session.canUndo).toBe(false);
    expect(session.undoLast()).toBe(false);
    expect(session.undoUsed).toBe(false);
    expect(session.state.actor.x).toBe(24);
  });

  it('自定义初始窗口与撤销容量上限生效', () => {
    const level = getLevel('level-03');
    const initialWindows = materializeWindows(level).map((w) =>
      w.roomId === 'r-b' ? { ...w, x: 320, y: 0 } : w,
    );
    const session = new GameSession(level, {
      initialWindows,
      undoLimit: 1,
    });
    expect(session.connections).toHaveLength(2);
    session.updateWindowPosition('r-b', 340, 20, { countMove: true });
    session.checkpoint();
    session.checkpoint();
    expect(session.undoDepth).toBe(1);
    session.restart();
    expect(session.windows.find((w) => w.roomId === 'r-b')).toMatchObject({
      x: 320,
      y: 0,
    });
    expect(session.connections).toHaveLength(2);
    expect(session.windowMoves).toBe(0);
  });

  it('已通关后 checkpoint 不再写入撤销栈', () => {
    const session = new GameSession(getLevel('level-01'));
    for (let i = 0; i < 300 && session.state.status === 'playing'; i += 1) {
      session.step(walkRight(), 1 / 60);
    }
    expect(session.state.status).toBe('completed');
    session.checkpoint();
    expect(session.undoDepth).toBe(0);
    expect(session.canUndo).toBe(false);
    expect(session.getResult().timeMs).toBe(Math.round(session.state.timeMs));
  });

  it('撤销恢复到操作前的布局、状态与窗口移动次数', () => {
    const level = getLevel('level-05');
    const session = new GameSession(level);
    session.updateWindowPosition('r-b', 320, 0, { countMove: true });
    session.checkpoint();
    session.updateWindowPosition('r-b', 340, 30, { countMove: true });
    expect(session.windowMoves).toBe(2);
    expect(session.canUndo).toBe(true);
    expect(session.undoLast()).toBe(true);
    expect(session.windowMoves).toBe(1);
    expect(session.windows.find((w) => w.roomId === 'r-b')).toMatchObject({
      x: 320,
      y: 0,
    });
    expect(session.undoUsed).toBe(true);
    expect(session.canUndo).toBe(false);
  });

  it('撤销一次跳跃不产生副作用', () => {
    const level = getLevel('level-01');
    const session = new GameSession(level);
    // 落地
    for (let i = 0; i < 10; i += 1) {
      session.step({ move: 0, jumpPressed: false }, 1 / 60);
    }
    session.checkpoint();
    session.step({ move: 0, jumpPressed: true }, 1 / 60);
    session.step({ move: 0, jumpPressed: false }, 1 / 60);
    expect(session.state.steps).toBe(1);
    expect(session.undoLast()).toBe(true);
    expect(session.state.steps).toBe(0);
    expect(session.state.actor.y).toBe(190);
  });

  it('通关后停止推进时间并可读取结算数据', () => {
    const level = getLevel('level-01');
    const session = new GameSession(level);
    for (let i = 0; i < 300 && session.state.status === 'playing'; i += 1) {
      session.step(walkRight(), 1 / 60);
    }
    expect(session.state.status).toBe('completed');
    const result = session.getResult();
    expect(result.timeMs).toBeGreaterThan(0);
    expect(result.steps).toBe(0);
    const before = session.state.timeMs;
    session.step(walkRight(), 1 / 60);
    expect(session.state.timeMs).toBe(before);
  });

  it('restart 重置关卡状态、窗口布局、撤销栈与撤销标记', () => {
    const level = getLevel('level-03');
    const session = new GameSession(level);
    session.updateWindowPosition('r-b', 320, 0, { countMove: true });
    session.checkpoint();
    session.updateWindowPosition('r-b', 340, 20, { countMove: true });
    expect(session.undoLast()).toBe(true);
    expect(session.undoUsed).toBe(true);
    session.updateWindowPosition('r-b', 330, 10, { countMove: true });
    session.step(walkRight(), 1 / 60);
    session.restart();
    expect(session.state.actor.x).toBe(level.spawn.x);
    expect(session.state.status).toBe('playing');
    expect(session.windows.find((w) => w.roomId === 'r-b')).toMatchObject({
      x: 352,
      y: 14,
    });
    expect(session.connections).toHaveLength(0);
    expect(session.windowMoves).toBe(0);
    expect(session.undoDepth).toBe(0);
    expect(session.undoUsed).toBe(false);
    expect(session.state.timeMs).toBe(0);
  });
});

describe('ProgressService（使用内存桩）', () => {
  it('首次通关写入最佳成绩、战绩并解锁成就', async () => {
    const stub = createRepositoriesStub();
    const player = await stub.players.create('测试玩家');
    const levels = await stub.levels.list();
    const service = new ProgressService(stub);
    const outcome = await service.recordCompletion(
      player.id,
      levels[0].id,
      { timeMs: 45_000, steps: 3, windowMoves: 1 },
      { usedUndo: false },
    );
    expect(outcome.update.bestTimeMs).toBe(45_000);
    expect(outcome.completedCount).toBe(1);
    expect(outcome.newAchievements).toEqual(
      expect.arrayContaining(['first-clear', 'no-undo', 'quick-clear', 'window-master']),
    );
    const runs = await stub.runs.listByPlayer(player.id);
    expect(runs).toHaveLength(1);
    const progress = await stub.progress.get(player.id, levels[0].id);
    expect(progress?.bestTimeMs).toBe(45_000);
  });

  it('更慢的成绩不覆盖最佳记录，使用过撤销不解锁 no-undo', async () => {
    const stub = createRepositoriesStub();
    const player = await stub.players.create('测试玩家');
    const levels = await stub.levels.list();
    const service = new ProgressService(stub);
    await service.recordCompletion(
      player.id,
      levels[0].id,
      { timeMs: 30_000, steps: 2, windowMoves: 0 },
      { usedUndo: false },
    );
    const second = await service.recordCompletion(
      player.id,
      levels[1].id,
      { timeMs: 90_000, steps: 10, windowMoves: 5 },
      { usedUndo: true },
    );
    expect(second.update.bestTimeMs).toBe(90_000);
    // first-clear 已在第一次通关解锁，本次既超时又用了撤销，不再解锁新成就
    expect(second.newAchievements).toEqual([]);
    const progress = await stub.progress.get(player.id, levels[0].id);
    expect(progress?.bestTimeMs).toBe(30_000);
  });

  it('成就阈值边界：60 秒与 2 次移窗可达，撤销不影响其他成就', async () => {
    const stub = createRepositoriesStub();
    const player = await stub.players.create('边界');
    const levels = await stub.levels.list();
    const service = new ProgressService(stub);
    const outcome = await service.recordCompletion(
      player.id,
      levels[0].id,
      { timeMs: 60_000, steps: 2, windowMoves: 2 },
      { usedUndo: true },
    );
    expect(outcome.newAchievements).toEqual(
      expect.arrayContaining(['first-clear', 'quick-clear', 'window-master']),
    );
    expect(outcome.newAchievements).not.toContain('no-undo');
    expect(outcome.totalLevels).toBe(levels.length);
  });

  it('同一关卡以更好的单项成绩覆盖并按项刷新纪录', async () => {
    const stub = createRepositoriesStub();
    const player = await stub.players.create('刷新');
    const levels = await stub.levels.list();
    const service = new ProgressService(stub);
    await service.recordCompletion(
      player.id,
      levels[0].id,
      { timeMs: 30_000, steps: 5, windowMoves: 3 },
      { usedUndo: false },
    );
    const second = await service.recordCompletion(
      player.id,
      levels[0].id,
      { timeMs: 20_000, steps: 6, windowMoves: 2 },
      { usedUndo: true },
    );
    expect(second.update.bestTimeMs).toBe(20_000);
    expect(second.update.bestSteps).toBe(5);
    expect(second.update.bestWindowMoves).toBe(2);
    expect(second.update.newBestTime).toBe(true);
    expect(second.update.newBestSteps).toBe(false);
    expect(second.update.newBestWindowMoves).toBe(true);
    const runs = await stub.runs.listByPlayer(player.id);
    expect(runs).toHaveLength(2);
  });

  it('全部关卡通关后解锁 all-clear 成就', async () => {
    const stub = createRepositoriesStub();
    const player = await stub.players.create('全通');
    const levels = await stub.levels.list();
    const service = new ProgressService(stub);
    let last = null as Awaited<ReturnType<ProgressService['recordCompletion']>> | null;
    for (const level of levels) {
      last = await service.recordCompletion(
        player.id,
        level.id,
        { timeMs: 70_000, steps: 8, windowMoves: 1 },
        { usedUndo: true },
      );
    }
    expect(last?.completedCount).toBe(12);
    expect(last?.totalLevels).toBe(12);
    expect(last?.newAchievements).toContain('all-clear');
    expect(last?.newAchievements).not.toContain('quick-clear');
  });
});

describe('每日挑战', () => {
  it('日期键格式稳定，同一天抽到同一关卡', async () => {
    expect(formatDateKey(new Date(2026, 11, 17))).toBe('2026-12-17');
    expect(hashString('abc')).toBe(hashString('abc'));
    const stub = createRepositoriesStub();
    const levels = await stub.levels.list();
    const first = await ensureDailyChallenge(stub.daily, levels, '2026-12-17');
    const second = await ensureDailyChallenge(stub.daily, levels, '2026-12-17');
    expect(first).not.toBeNull();
    expect(second?.level.slug).toBe(first?.level.slug);
    expect(second?.created).toBe(false);
    expect(first?.created).toBe(true);
    expect(pickDailyLevel(levels, '2026-12-18')?.slug).toBeDefined();
  });
});
