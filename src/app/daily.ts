import type { DailyRepositoryPort, LevelRecord } from './ports';

/** 以本地日期生成 YYYY-MM-DD 键。 */
export function formatDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** 稳定字符串哈希（FNV-1a 32 位），用于每日抽题。 */
export function hashString(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function pickDailyLevel(
  levels: LevelRecord[],
  dateKey: string,
): LevelRecord | null {
  if (levels.length === 0) return null;
  const pool = levels.filter((l) => l.isDaily);
  const candidates = pool.length > 0 ? pool : levels;
  const sorted = [...candidates].sort((a, b) => a.sortOrder - b.sortOrder);
  const index = hashString(`out-of-the-window:${dateKey}`) % sorted.length;
  return sorted[index];
}

export interface DailySelection {
  date: string;
  seed: string;
  level: LevelRecord;
  created: boolean;
}

/** 获取或创建某天的每日挑战记录。 */
export async function ensureDailyChallenge(
  dailyRepo: DailyRepositoryPort,
  levels: LevelRecord[],
  dateKey: string,
): Promise<DailySelection | null> {
  const existing = await dailyRepo.getByDate(dateKey);
  if (existing) {
    const level =
      levels.find((l) => l.id === existing.levelId) ??
      pickDailyLevel(levels, dateKey);
    if (!level) return null;
    return { date: dateKey, seed: existing.seed, level, created: false };
  }
  const level = pickDailyLevel(levels, dateKey);
  if (!level) return null;
  const seed = `daily:${dateKey}:${level.slug}`;
  await dailyRepo.create({ date: dateKey, seed, levelId: level.id });
  return { date: dateKey, seed, level, created: true };
}
