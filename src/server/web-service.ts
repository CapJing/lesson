import { ensureDailyChallenge, formatDateKey } from '../app/daily';
import type { Repositories } from '../app/ports';
import { ProgressService } from '../app/progress';
import { normalizeSettings, serializeSettingValue } from '../app/settings';
import type { MenuAction, MenuState, ResultSnapshot } from '../shared/ipc';
import type {
  WebBootstrap,
  WebCompleteRequest,
  WebCompleteResponse,
  WebLevel,
} from '../shared/web';
import { initDatabase, type DatabaseContext } from '../infra/bootstrap';

const globalStore = globalThis as typeof globalThis & {
  __oowWebDb?: Promise<DatabaseContext>;
};

async function getDatabase(): Promise<DatabaseContext> {
  if (!globalStore.__oowWebDb) {
    globalStore.__oowWebDb = initDatabase({
      configDir: process.cwd(),
      assetDir: process.cwd(),
    }).catch((error) => {
      globalStore.__oowWebDb = undefined;
      throw error;
    });
  }
  return globalStore.__oowWebDb;
}

function clampInt(value: unknown, min: number, max: number): number {
  const numeric = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(numeric)) return min;
  return Math.max(min, Math.min(max, Math.round(numeric)));
}

async function buildBootstrap(db: DatabaseContext): Promise<WebBootstrap> {
  const repos = db.repositories;
  const player = await repos.players.getActive();
  if (!player) throw new Error('没有可用的玩家档案');
  const [
    players,
    levelRecords,
    progressList,
    achievements,
    rawSettings,
    questionRecords,
  ] = await Promise.all([
    repos.players.list(),
    repos.levels.list(),
    repos.progress.listByPlayer(player.id),
    repos.achievements.listForPlayer(player.id),
    repos.settings.getAll(player.id),
    repos.quiz.listQuestions(),
  ]);
  const progressByLevel = new Map(progressList.map((item) => [item.levelId, item]));
  const levels = levelRecords.map((level) => {
    const progress = progressByLevel.get(level.id);
    return {
      slug: level.slug,
      titleKey: level.titleKey,
      sortOrder: level.sortOrder,
      completed: progress?.completed ?? false,
      bestTimeMs: progress?.bestTimeMs ?? null,
      bestSteps: progress?.bestSteps ?? null,
      bestWindowMoves: progress?.bestWindowMoves ?? null,
      isDaily: level.isDaily,
    };
  });
  const settings = normalizeSettings(rawSettings);
  let daily: MenuState['daily'] = null;
  try {
    const selection = await ensureDailyChallenge(
      repos.daily,
      levelRecords,
      formatDateKey(new Date()),
    );
    if (selection) {
      daily = {
        date: selection.date,
        levelSlug: selection.level.slug,
        titleKey: selection.level.titleKey,
      };
    }
  } catch (error) {
    console.error('每日挑战读取失败:', error);
  }
  const menu: MenuState = {
    player,
    players,
    levels,
    totalLevels: levels.length,
    completedCount: progressList.filter((item) => item.completed).length,
    achievements,
    settings,
    daily,
  };
  const webLevels: WebLevel[] = levelRecords.map((level) => ({
    slug: level.slug,
    titleKey: level.titleKey,
    startRoomId: level.startRoomId,
    spawn: level.spawn,
    ...(level.tolerance !== undefined ? { tolerance: level.tolerance } : {}),
    initialWindows: level.initialWindows,
    rooms: level.rooms,
    sortOrder: level.sortOrder,
  }));
  const questions = questionRecords.map((question) => ({
    id: question.id,
    code: question.code,
    category: question.category,
    difficulty: question.difficulty,
    prompt: question.prompt,
    options: [...question.options],
    answerIndex: question.answerIndex,
    explanation: question.explanation,
  }));
  return { menu, levels: webLevels, questions };
}

export async function getWebBootstrap(): Promise<WebBootstrap> {
  const db = await getDatabase();
  return buildBootstrap(db);
}

export async function applyMenuAction(
  action: MenuAction,
): Promise<WebBootstrap> {
  const db = await getDatabase();
  const repos: Repositories = db.repositories;
  try {
    switch (action.type) {
      case 'refresh':
        break;
      case 'createPlayer': {
        const nickname = String(action.nickname ?? '').trim();
        const created = await repos.players.create(nickname);
        await repos.players.setActive(created.id);
        break;
      }
      case 'switchPlayer': {
        const playerId = Number(action.playerId);
        if (!Number.isFinite(playerId)) throw new Error('无效的档案 ID');
        await repos.players.setActive(playerId);
        break;
      }
      case 'deletePlayer': {
        const playerId = Number(action.playerId);
        if (!Number.isFinite(playerId)) throw new Error('无效的档案 ID');
        await repos.players.remove(playerId);
        break;
      }
      case 'setLanguage': {
        const player = await repos.players.getActive();
        if (!player) throw new Error('没有可用的玩家档案');
        const language = action.language === 'en' ? 'en' : 'zh-CN';
        await repos.settings.set(player.id, 'language', language);
        break;
      }
      case 'setTheme': {
        const player = await repos.players.getActive();
        if (!player) throw new Error('没有可用的玩家档案');
        const theme = action.theme === 'paper' ? 'paper' : 'midnight';
        await repos.settings.set(player.id, 'theme', theme);
        break;
      }
      case 'setNotifications': {
        const player = await repos.players.getActive();
        if (!player) throw new Error('没有可用的玩家档案');
        await repos.settings.set(
          player.id,
          'notifications',
          serializeSettingValue(Boolean(action.enabled)),
        );
        break;
      }
      default:
        break;
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const state = await buildBootstrap(db);
    return { ...state, menu: { ...state.menu, error: message } };
  }
  return buildBootstrap(db);
}

export async function completeWebLevel(
  input: WebCompleteRequest,
): Promise<WebCompleteResponse> {
  const db = await getDatabase();
  const repos = db.repositories;
  const player = await repos.players.getActive();
  if (!player) throw new Error('没有可用的玩家档案');
  const slug = String(input.levelSlug ?? '');
  const level = await repos.levels.getBySlug(slug);
  if (!level) throw new Error(`关卡不存在: ${slug}`);
  const progressService = new ProgressService(repos);
  const result = {
    timeMs: clampInt(input.timeMs, 0, 86_400_000),
    steps: clampInt(input.steps, 0, 1_000_000),
    windowMoves: clampInt(input.windowMoves, 0, 1_000_000),
  };
  const usedUndo = Boolean(input.usedUndo);
  const outcome = await progressService.recordCompletion(
    player.id,
    level.id,
    result,
    { usedUndo },
  );
  const quizFirstTry = Boolean(input.quizFirstTry);
  const quizAttempted =
    input.quizFirstTry !== undefined || input.quizAttempt !== undefined;
  if (quizAttempted) {
    if (quizFirstTry) {
      try {
        const unlocked = await repos.achievements.unlock(player.id, 'quiz-ace');
        if (unlocked && !outcome.newAchievements.includes('quiz-ace')) {
          outcome.newAchievements.push('quiz-ace');
        }
      } catch (error) {
        console.error('解锁答题成就失败:', error);
      }
    }
    const quizCategory = String(input.quizCategory ?? 'mixed');
    const allowedCategories = new Set([
      'mixed',
      'computer',
      'database',
      'code',
      'game',
    ]);
    try {
      await repos.quiz.addAttempt({
        playerId: player.id,
        category: allowedCategories.has(quizCategory) ? quizCategory : 'mixed',
        totalQuestions: 1,
        correctCount: 1,
        score: quizFirstTry ? 100 : 60,
        maxStreak: 0,
        durationMs: clampInt(input.quizDurationMs, 0, 86_400_000),
      });
    } catch (error) {
      console.error('保存关卡答题记录失败:', error);
    }
  }
  const next = await repos.levels.getNext(level.id);
  const snapshot: ResultSnapshot = {
    levelSlug: level.slug,
    titleKey: level.titleKey,
    timeMs: result.timeMs,
    steps: result.steps,
    windowMoves: result.windowMoves,
    deaths: clampInt(input.deaths, 0, 1_000_000),
    isNewBestTime: outcome.update.newBestTime,
    isNewBestSteps: outcome.update.newBestSteps,
    isNewBestWindowMoves: outcome.update.newBestWindowMoves,
    newAchievements: outcome.newAchievements,
    hasNext: next !== null,
    isDaily: false,
    usedUndo,
    completedCount: outcome.completedCount,
    totalLevels: outcome.totalLevels,
    ...(quizFirstTry ? { quizFirstTry: true } : {}),
  };
  const bootstrap = await buildBootstrap(db);
  return { result: snapshot, menu: bootstrap.menu };
}
