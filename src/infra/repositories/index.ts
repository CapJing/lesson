import type { Pool } from 'mysql2/promise';
import type { Repositories } from '../../app/ports';
import { MysqlAchievementRepository } from './achievement-repo';
import { MysqlDailyRepository } from './daily-repo';
import { MysqlLevelRepository } from './level-repo';
import { MysqlPlayerRepository } from './player-repo';
import { MysqlProgressRepository } from './progress-repo';
import { MysqlQuizRepository } from './quiz-repo';
import { MysqlRunRepository } from './run-repo';
import { MysqlSettingsRepository } from './settings-repo';

export function createRepositories(pool: Pool): Repositories {
  return {
    players: new MysqlPlayerRepository(pool),
    levels: new MysqlLevelRepository(pool),
    progress: new MysqlProgressRepository(pool),
    runs: new MysqlRunRepository(pool),
    settings: new MysqlSettingsRepository(pool),
    achievements: new MysqlAchievementRepository(pool),
    daily: new MysqlDailyRepository(pool),
    quiz: new MysqlQuizRepository(pool),
  };
}
