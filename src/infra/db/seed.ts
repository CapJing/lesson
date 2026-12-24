import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Pool } from 'mysql2/promise';
import type { LevelConfig } from '../../core/types';

interface SeedFile {
  levels: LevelConfig[];
}

export function loadSeedLevels(
  baseDir = process.cwd(),
): LevelConfig[] {
  const seedPath = resolve(baseDir, 'db/seed/levels.json');
  const parsed = JSON.parse(readFileSync(seedPath, 'utf8')) as SeedFile;
  if (!Array.isArray(parsed.levels)) {
    throw new Error('关卡种子文件格式错误：缺少 levels 数组');
  }
  return parsed.levels;
}

/** 幂等导入关卡配置到 levels 表。 */
export async function seedLevels(
  pool: Pool,
  baseDir = process.cwd(),
): Promise<number> {
  const levels = loadSeedLevels(baseDir);
  for (let i = 0; i < levels.length; i += 1) {
    const level = levels[i];
    const sortOrder = i + 1;
    const isDaily = 1;
    await pool.query(
      `INSERT INTO levels (slug, title_key, sort_order, is_daily, config_json)
       VALUES (?, ?, ?, ?, ?) AS new
       ON DUPLICATE KEY UPDATE
         title_key = new.title_key,
         sort_order = new.sort_order,
         is_daily = new.is_daily,
         config_json = new.config_json`,
      [level.slug, level.titleKey, sortOrder, isDaily, JSON.stringify(level)],
    );
  }
  return levels.length;
}
