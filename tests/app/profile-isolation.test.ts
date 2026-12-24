import { describe, expect, it } from 'vitest';
import { ProgressService } from '../../src/app/progress';
import { createRepositoriesStub } from '../helpers/stub-repos';

describe('多档案数据隔离（应用层）', () => {
  it('不同档案的进度、战绩、成就与设置互不影响', async () => {
    const stub = createRepositoriesStub();
    const playerA = await stub.players.create('档案甲');
    const playerB = await stub.players.create('档案乙');
    const levels = await stub.levels.list();
    const service = new ProgressService(stub);

    await service.recordCompletion(
      playerA.id,
      levels[0].id,
      { timeMs: 8_000, steps: 1, windowMoves: 0 },
      { usedUndo: false },
    );
    await stub.settings.set(playerA.id, 'language', 'en');
    await stub.settings.set(playerB.id, 'theme', 'paper');

    // 档案甲有进度与成就，档案乙保持空白
    expect(await stub.progress.get(playerA.id, levels[0].id)).not.toBeNull();
    expect(await stub.progress.get(playerB.id, levels[0].id)).toBeNull();
    expect(await stub.runs.listByPlayer(playerA.id)).toHaveLength(1);
    expect(await stub.runs.listByPlayer(playerB.id)).toHaveLength(0);

    const achievementsA = await stub.achievements.listForPlayer(playerA.id);
    const achievementsB = await stub.achievements.listForPlayer(playerB.id);
    expect(achievementsA.some((a) => a.unlockedAt !== null)).toBe(true);
    expect(achievementsB.every((a) => a.unlockedAt === null)).toBe(true);

    // 设置逐档案保存
    expect(await stub.settings.getAll(playerA.id)).toEqual({ language: 'en' });
    expect(await stub.settings.getAll(playerB.id)).toEqual({ theme: 'paper' });

    // 切换激活档案与删除档案
    await stub.players.setActive(playerB.id);
    expect((await stub.players.getActive())?.id).toBe(playerB.id);
    await stub.players.remove(playerB.id);
    expect((await stub.players.getActive())?.id).toBe(playerA.id);
    expect(await stub.players.list()).toHaveLength(1);
    await expect(stub.players.remove(playerA.id)).rejects.toThrow(/至少保留/);
  });
});
