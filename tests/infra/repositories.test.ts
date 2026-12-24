import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { resolve } from 'node:path';
import type { RowDataPacket } from 'mysql2/promise';
import { ProgressService } from '../../src/app/progress';
import { initDatabase } from '../../src/infra/bootstrap';
import { runMigrations } from '../../src/infra/db/migrator';
import { seedLevels, seedQuiz } from '../../src/infra/db/seed';
import {
  DB_ENABLED,
  resetBusinessData,
  setupTestDatabase,
  teardownTestDatabase,
  type TestDatabase,
} from '../helpers/test-db';

describe.skipIf(!DB_ENABLED)('MySQL 数据层集成测试', () => {
  let db: TestDatabase;

  const asSet = (values: string[]): string[] =>
    [...new Set(values)].sort((a, b) => a.localeCompare(b));

  beforeAll(async () => {
    db = await setupTestDatabase();
  });

  afterAll(async () => {
    if (db) await teardownTestDatabase(db);
  });

  beforeEach(async () => {
    await resetBusinessData(db.pool);
  });

  it('从空库执行迁移后生成 11 张业务表与迁移记录', async () => {
    const [tableRows] = await db.pool.query<RowDataPacket[]>('SHOW TABLES');
    const tables = tableRows
      .map((row) => String(Object.values(row)[0]))
      .sort();
    expect(tables).toEqual(
      [
        'achievements',
        'daily_challenges',
        'level_progress',
        'levels',
        'player_achievements',
        'players',
        'quiz_attempts',
        'quiz_questions',
        'run_history',
        'schema_migrations',
        'settings',
      ].sort(),
    );

    const [migrationRows] = await db.pool.query<RowDataPacket[]>(
      'SELECT version FROM schema_migrations ORDER BY version',
    );
    expect(migrationRows.map((row) => String(row.version))).toEqual([
      '001_init',
      '002_seed_achievements',
      '003_add_quiz',
    ]);
  });

  it('迁移脚本幂等，已应用版本会被跳过', async () => {
    const result = await runMigrations(
      db.pool,
      resolve(process.cwd(), 'db/migrations'),
    );
    expect(result.applied).toEqual([]);
    expect(result.skipped).toEqual(
      expect.arrayContaining([
        '001_init',
        '002_seed_achievements',
        '003_add_quiz',
      ]),
    );
  });

  it('关卡种子导入 12 关且可按 slug / id / 顺序读取', async () => {
    const count = await seedLevels(db.pool, process.cwd());
    expect(count).toBe(12);
    // 重复导入仍保持 12 关（幂等 upsert）
    await seedLevels(db.pool, process.cwd());
    const levels = await db.repositories.levels.list();
    expect(levels).toHaveLength(12);
    expect(levels[0].slug).toBe('level-01');
    expect(levels[11].slug).toBe('level-12');
    expect(levels[0].rooms.length).toBeGreaterThan(0);

    const bySlug = await db.repositories.levels.getBySlug('level-06');
    expect(bySlug?.titleKey).toBe('level.6.title');
    const byId = await db.repositories.levels.getById(bySlug!.id);
    expect(byId?.slug).toBe('level-06');
    expect(await db.repositories.levels.getBySlug('level-99')).toBeNull();
    expect(await db.repositories.levels.getById(9999)).toBeNull();
    const next = await db.repositories.levels.getNext(bySlug!.id);
    expect(next?.slug).toBe('level-07');
    const afterLast = await db.repositories.levels.getNext(levels[11].id);
    expect(afterLast).toBeNull();
  });

  it('玩家档案：创建、唯一昵称、切换激活、删除保护', async () => {
    const repo = db.repositories.players;
    const first = await repo.create('小窗');
    expect(first.isActive).toBe(true);
    const second = await repo.create('夜行者');
    expect(second.isActive).toBe(false);
    await expect(repo.create('小窗')).rejects.toThrow(/已存在/);
    await expect(repo.create('   ')).rejects.toThrow(/不能为空/);

    await repo.setActive(second.id);
    expect((await repo.getActive())?.nickname).toBe('夜行者');
    await repo.touchLastPlayed(second.id);
    const listed = await repo.list();
    expect(listed.find((p) => p.id === second.id)?.lastPlayedAt).not.toBeNull();

    await expect(repo.remove(999_999)).resolves.toBeUndefined();
    await expect(repo.remove(second.id)).resolves.toBeUndefined();
    expect((await repo.getActive())?.nickname).toBe('小窗');
    await expect(repo.remove(first.id)).rejects.toThrow(/至少保留一个档案/);
  });

  it('进度与战绩：保存最佳成绩、读取历史记录', async () => {
    const player = await db.repositories.players.create('记录员');
    const level = (await db.repositories.levels.getBySlug('level-03'))!;
    await db.repositories.progress.saveBest(player.id, level.id, {
      completed: true,
      bestTimeMs: 12_345,
      bestSteps: 4,
      bestWindowMoves: 1,
    });
    const progress = await db.repositories.progress.get(player.id, level.id);
    expect(progress).toEqual({
      levelId: level.id,
      completed: true,
      bestTimeMs: 12_345,
      bestSteps: 4,
      bestWindowMoves: 1,
    });

    await db.repositories.runs.add({
      playerId: player.id,
      levelId: level.id,
      timeMs: 12_345,
      steps: 4,
      windowMoves: 1,
      result: 'completed',
    });
    await db.repositories.runs.add({
      playerId: player.id,
      levelId: level.id,
      timeMs: 9_000,
      steps: 2,
      windowMoves: 0,
      result: 'failed',
    });
    const runs = await db.repositories.runs.listByPlayer(player.id);
    expect(runs).toHaveLength(2);
    expect(runs[0].result).toBe('failed');
    expect(runs[1].result).toBe('completed');
    const limited = await db.repositories.runs.listByPlayer(player.id, 1);
    expect(limited).toHaveLength(1);
    expect(limited[0].result).toBe('failed');
    expect(await db.repositories.runs.listByPlayer(999_999)).toEqual([]);
  });

  it('设置项可持久化并逐档案隔离', async () => {
    const a = await db.repositories.players.create('甲');
    const b = await db.repositories.players.create('乙');
    await db.repositories.settings.set(a.id, 'language', 'en');
    await db.repositories.settings.set(a.id, 'theme', 'paper');
    await db.repositories.settings.set(a.id, 'language', 'zh-CN');
    await db.repositories.settings.set(b.id, 'theme', 'midnight');
    expect(await db.repositories.settings.getAll(a.id)).toEqual({
      language: 'zh-CN',
      theme: 'paper',
    });
    expect(await db.repositories.settings.getAll(b.id)).toEqual({
      theme: 'midnight',
    });
  });

  it('成就目录存在，解锁幂等', async () => {
    const player = await db.repositories.players.create('收集者');
    const all = await db.repositories.achievements.listForPlayer(player.id);
    expect(all).toHaveLength(6);
    expect(all.every((a) => a.unlockedAt === null)).toBe(true);
    expect(await db.repositories.achievements.unlock(player.id, 'first-clear')).toBe(true);
    expect(await db.repositories.achievements.unlock(player.id, 'first-clear')).toBe(false);
    expect(await db.repositories.achievements.unlock(player.id, 'nope')).toBe(false);
    const after = await db.repositories.achievements.listForPlayer(player.id);
    expect(after.find((a) => a.code === 'first-clear')?.unlockedAt).not.toBeNull();
  });

  it('答题题库种子导入 32 题且重复导入幂等', async () => {
    const count = await seedQuiz(db.pool, process.cwd());
    expect(count).toBe(32);
    await seedQuiz(db.pool, process.cwd());
    const questions = await db.repositories.quiz.listQuestions();
    expect(questions).toHaveLength(32);
    expect(asSet(questions.map((question) => question.category))).toEqual(
      asSet(['computer', 'database', 'code', 'game']),
    );
    for (const question of questions) {
      expect(question.options).toHaveLength(4);
      expect(
        question.answerIndex >= 0 &&
          question.answerIndex < question.options.length,
      ).toBe(true);
      expect(question.explanation.length).toBeGreaterThan(0);
    }
    expect(questions[0].options[questions[0].answerIndex]).toBe('中央处理器');
  });

  it('答题记录可写入、按档案隔离并统计最佳分与次数', async () => {
    const playerA = await db.repositories.players.create('答题甲');
    const playerB = await db.repositories.players.create('答题乙');
    expect(await db.repositories.quiz.bestScore(playerA.id)).toBeNull();
    expect(await db.repositories.quiz.attemptsCount(playerA.id)).toBe(0);

    await db.repositories.quiz.addAttempt({
      playerId: playerA.id,
      category: 'mixed',
      totalQuestions: 6,
      correctCount: 4,
      score: 520,
      maxStreak: 2,
      durationMs: 31_500,
    });
    await db.repositories.quiz.addAttempt({
      playerId: playerA.id,
      category: 'database',
      totalQuestions: 6,
      correctCount: 5,
      score: 710,
      maxStreak: 3,
      durationMs: 28_400,
    });
    await db.repositories.quiz.addAttempt({
      playerId: playerB.id,
      category: 'code',
      totalQuestions: 6,
      correctCount: 3,
      score: 390,
      maxStreak: 1,
      durationMs: 45_000,
    });

    expect(await db.repositories.quiz.bestScore(playerA.id)).toBe(710);
    expect(await db.repositories.quiz.attemptsCount(playerA.id)).toBe(2);
    expect(await db.repositories.quiz.bestScore(playerB.id)).toBe(390);
    const recent = await db.repositories.quiz.listAttempts(playerA.id, 1);
    expect(recent).toHaveLength(1);
    expect(recent[0]).toMatchObject({
      playerId: playerA.id,
      category: 'database',
      correctCount: 5,
      score: 710,
      maxStreak: 3,
      durationMs: 28_400,
    });
    expect(await db.repositories.quiz.listAttempts(999_999)).toEqual([]);
  });

  it('每日挑战记录按日期唯一读取', async () => {
    const level = (await db.repositories.levels.getBySlug('level-01'))!;
    expect(await db.repositories.daily.getByDate('2026-12-17')).toBeNull();
    await db.repositories.daily.create({
      date: '2026-12-17',
      seed: 'daily:2026-12-17:level-01',
      levelId: level.id,
    });
    const record = await db.repositories.daily.getByDate('2026-12-17');
    expect(record?.seed).toBe('daily:2026-12-17:level-01');
    expect(record?.levelId).toBe(level.id);

    const level2 = (await db.repositories.levels.getBySlug('level-02'))!;
    await db.repositories.daily.create({
      date: '2026-12-17',
      seed: 'daily:2026-12-17:level-02',
      levelId: level2.id,
    });
    const updated = await db.repositories.daily.getByDate('2026-12-17');
    expect(updated?.seed).toBe('daily:2026-12-17:level-02');
    expect(updated?.levelId).toBe(level2.id);
    expect(await db.repositories.daily.getByDate('2026-12-18')).toBeNull();
  });

  it('ProgressService 真实写库：战绩、进度与成就解锁', async () => {
    const player = await db.repositories.players.create('通关者');
    const level = (await db.repositories.levels.getBySlug('level-01'))!;
    const service = new ProgressService(db.repositories);
    const outcome = await service.recordCompletion(
      player.id,
      level.id,
      { timeMs: 5_000, steps: 0, windowMoves: 0 },
      { usedUndo: false },
    );
    expect(outcome.update.bestTimeMs).toBe(5_000);
    expect(outcome.newAchievements).toEqual(
      expect.arrayContaining(['first-clear', 'no-undo', 'quick-clear', 'window-master']),
    );

    const runs = await db.repositories.runs.listByPlayer(player.id);
    expect(runs).toHaveLength(1);
    const progress = await db.repositories.progress.get(player.id, level.id);
    expect(progress?.bestTimeMs).toBe(5_000);
    const achievements = await db.repositories.achievements.listForPlayer(player.id);
    expect(
      achievements.find((a) => a.code === 'first-clear')?.unlockedAt,
    ).not.toBeNull();
  });

  it('initDatabase 在空档案时创建默认档案并完成迁移与种子引导', async () => {
    const previousName = process.env.DB_NAME;
    process.env.DB_NAME = db.databaseName;
    try {
      const context = await initDatabase({
        configDir: resolve(process.cwd(), 'tests', '.no-config-dir'),
        assetDir: process.cwd(),
      });
      try {
        const active = await context.repositories.players.getActive();
        expect(active?.nickname).toBe('默认档案');
        expect(active?.isActive).toBe(true);
        expect(await context.repositories.levels.list()).toHaveLength(12);
        expect(
          await context.repositories.quiz.listQuestions(),
        ).toHaveLength(32);
        expect(
          await context.repositories.achievements.listForPlayer(active!.id),
        ).toHaveLength(6);
      } finally {
        await context.pool.end();
      }
    } finally {
      if (previousName === undefined) delete process.env.DB_NAME;
      else process.env.DB_NAME = previousName;
    }
  });
});
