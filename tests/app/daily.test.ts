import { describe, expect, it } from 'vitest';
import {
  ensureDailyChallenge,
  formatDateKey,
  hashString,
  pickDailyLevel,
} from '../../src/app/daily';
import type { DailyRepositoryPort, DailyRecord, LevelRecord } from '../../src/app/ports';
import { getLevel } from '../helpers/game';

function makeLevel(
  index: number,
  overrides: Partial<LevelRecord> = {},
): LevelRecord {
  const config = getLevel('level-01');
  const n = String(index).padStart(2, '0');
  return {
    ...config,
    slug: `level-${n}`,
    titleKey: `level.${index}.title`,
    id: index,
    sortOrder: index,
    isDaily: true,
    ...overrides,
  };
}

function memoryDailyRepo(): DailyRepositoryPort & {
  records: Map<string, DailyRecord>;
} {
  const records = new Map<string, DailyRecord>();
  return {
    records,
    async getByDate(date: string) {
      const record = records.get(date);
      return record ? { ...record } : null;
    },
    async create(record: DailyRecord) {
      records.set(record.date, { ...record });
    },
  };
}

describe('每日挑战工具函数', () => {
  it('formatDateKey 按本地日期输出并补零', () => {
    expect(formatDateKey(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(formatDateKey(new Date(2026, 11, 17))).toBe('2026-12-17');
  });

  it('hashString 是稳定的无符号 32 位哈希', () => {
    expect(hashString('')).toBe(0x811c9dc5);
    expect(hashString('out-of-the-window')).toBe(
      hashString('out-of-the-window'),
    );
    expect(hashString('a')).not.toBe(hashString('b'));
    for (const input of ['', 'a', '窗口之外', '2026-12-17']) {
      const value = hashString(input);
      expect(Number.isInteger(value)).toBe(true);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(2 ** 32);
    }
  });

  it('空关卡列表返回 null', () => {
    expect(pickDailyLevel([], '2026-12-17')).toBeNull();
  });

  it('优先在 isDaily 关卡中按日期稳定抽题', () => {
    const levels = Array.from({ length: 6 }, (_, index) =>
      makeLevel(index + 1),
    );
    const first = pickDailyLevel(levels, '2026-12-17');
    const second = pickDailyLevel([...levels].reverse(), '2026-12-17');
    expect(first?.slug).toBe(second?.slug);
    expect(levels).toContainEqual(first);

    const onlyDaily = pickDailyLevel(
      [
        makeLevel(1, { isDaily: false }),
        makeLevel(2, { isDaily: true }),
        makeLevel(3, { isDaily: false }),
      ],
      '2026-12-18',
    );
    expect(onlyDaily?.slug).toBe('level-02');
  });

  it('没有 isDaily 关卡时回退到全部关卡，并遵守 sortOrder', () => {
    const levels = [
      makeLevel(2, { isDaily: false, sortOrder: 20 }),
      makeLevel(1, { isDaily: false, sortOrder: 10 }),
      makeLevel(3, { isDaily: false, sortOrder: 30 }),
    ];
    const picked = pickDailyLevel(levels, '2026-12-17');
    expect(picked).not.toBeNull();
    expect(levels.map((l) => l.slug)).toContain(picked?.slug);
  });
});

describe('ensureDailyChallenge 记录创建与读取', () => {
  it('首次调用创建记录，重复调用复用且标记 created=false', async () => {
    const repo = memoryDailyRepo();
    const levels = [makeLevel(1), makeLevel(2), makeLevel(3)];
    const first = await ensureDailyChallenge(repo, levels, '2026-12-17');
    expect(first).not.toBeNull();
    expect(first?.created).toBe(true);
    expect(first?.seed).toBe(`daily:2026-12-17:${first?.level.slug}`);
    expect(repo.records.get('2026-12-17')).toEqual({
      date: '2026-12-17',
      seed: `daily:2026-12-17:${first?.level.slug}`,
      levelId: first?.level.id,
    });

    const second = await ensureDailyChallenge(repo, levels, '2026-12-17');
    expect(second?.created).toBe(false);
    expect(second?.level.slug).toBe(first?.level.slug);
    expect(second?.seed).toBe(first?.seed);
  });

  it('没有关卡时返回 null 且不创建记录', async () => {
    const repo = memoryDailyRepo();
    expect(await ensureDailyChallenge(repo, [], '2026-12-17')).toBeNull();
    expect(repo.records.size).toBe(0);
  });

  it('已有记录关联的关卡失效时回退到重新抽题', async () => {
    const repo = memoryDailyRepo();
    const levels = [makeLevel(1), makeLevel(2), makeLevel(3)];
    repo.records.set('2026-12-17', {
      date: '2026-12-17',
      seed: 'stored-seed',
      levelId: 999,
    });
    const selection = await ensureDailyChallenge(repo, levels, '2026-12-17');
    expect(selection?.created).toBe(false);
    expect(selection?.seed).toBe('stored-seed');
    expect(levels.map((l) => l.id)).toContain(selection?.level.id);
  });

  it('已有记录但关卡列表为空时返回 null', async () => {
    const repo = memoryDailyRepo();
    repo.records.set('2026-12-17', {
      date: '2026-12-17',
      seed: 'stored-seed',
      levelId: 1,
    });
    expect(await ensureDailyChallenge(repo, [], '2026-12-17')).toBeNull();
  });
});
