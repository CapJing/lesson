import { BrowserWindow, screen } from 'electron';
import type { AppSettings } from '../app/settings';
import { normalizeSettings, serializeSettingValue } from '../app/settings';
import { ensureDailyChallenge, formatDateKey } from '../app/daily';
import type {
  AchievementRepositoryPort,
  DailyRepositoryPort,
  LevelRepositoryPort,
  PlayerRepositoryPort,
  ProgressRepositoryPort,
  SettingsRepositoryPort,
} from '../app/ports';
import { IPC, type MenuAction, type MenuState } from '../shared/ipc';
import type { GameController } from './game-controller';

export interface MenuControllerDeps {
  players: PlayerRepositoryPort;
  levels: LevelRepositoryPort;
  progress: ProgressRepositoryPort;
  achievements: AchievementRepositoryPort;
  settings: SettingsRepositoryPort;
  daily: DailyRepositoryPort;
  game: GameController;
  preloadPath: string;
  menuHtmlPath: string;
}

/** 管理主菜单窗口与菜单相关业务（档案、设置、选关、成就、每日挑战）。 */
export class MenuController {
  private window: BrowserWindow | null = null;
  private lastState: MenuState | null = null;

  constructor(private readonly deps: MenuControllerDeps) {}

  createAndShow(): void {
    if (this.window && !this.window.isDestroyed()) {
      this.window.show();
      return;
    }
    const workArea = screen.getPrimaryDisplay().workAreaSize;
    const width = Math.max(1020, Math.min(1280, workArea.width - 64));
    const height = Math.max(700, Math.min(840, workArea.height - 40));
    const window = new BrowserWindow({
      width,
      height,
      minWidth: 960,
      minHeight: 660,
      center: true,
      frame: false,
      backgroundColor: '#0b1020',
      title: 'Out of the Window',
      show: false,
      webPreferences: {
        preload: this.deps.preloadPath,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: false,
      },
    });
    this.window = window;
    window.once('ready-to-show', () => {
      window.show();
      void this.pushState();
    });
    window.on('closed', () => {
      if (this.window === window) this.window = null;
    });
    void window.loadFile(this.deps.menuHtmlPath);
  }

  getWindow(): BrowserWindow | null {
    return this.window && !this.window.isDestroyed() ? this.window : null;
  }

  hide(): void {
    const window = this.getWindow();
    if (window) window.hide();
  }

  async showAndPush(): Promise<MenuState> {
    const window = this.getWindow();
    if (window) {
      window.show();
      window.focus();
    } else {
      this.createAndShow();
    }
    const state = await this.pushState();
    return state;
  }

  async pushState(): Promise<MenuState> {
    const state = await this.buildState();
    this.lastState = state;
    const window = this.getWindow();
    if (window && !window.isDestroyed()) {
      window.webContents.send(IPC.menuState, state);
    }
    return state;
  }

  getLastState(): MenuState | null {
    return this.lastState;
  }

  async getState(): Promise<MenuState> {
    const state = await this.buildState();
    this.lastState = state;
    return state;
  }

  async buildState(error?: string): Promise<MenuState> {
    const player = await this.deps.players.getActive();
    if (!player) {
      throw new Error('没有可用的玩家档案');
    }
    const [players, levelRecords, progressList, achievements, rawSettings] =
      await Promise.all([
        this.deps.players.list(),
        this.deps.levels.list(),
        this.deps.progress.listByPlayer(player.id),
        this.deps.achievements.listForPlayer(player.id),
        this.deps.settings.getAll(player.id),
      ]);
    const progressByLevel = new Map(progressList.map((p) => [p.levelId, p]));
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
    const settings: AppSettings = normalizeSettings(rawSettings);
    let daily: MenuState['daily'] = null;
    try {
      const selection = await ensureDailyChallenge(
        this.deps.daily,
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
    } catch (dailyError) {
      console.error('每日挑战读取失败', dailyError);
    }
    return {
      player,
      players,
      levels,
      totalLevels: levels.length,
      completedCount: progressList.filter((p) => p.completed).length,
      achievements,
      settings,
      daily,
      ...(error ? { error } : {}),
    };
  }

  async handleAction(action: MenuAction): Promise<MenuState> {
    try {
      switch (action.type) {
        case 'refresh':
          return await this.buildState();
        case 'createPlayer': {
          const created = await this.deps.players.create(action.nickname);
          await this.deps.players.setActive(created.id);
          return await this.buildState();
        }
        case 'switchPlayer': {
          await this.deps.players.setActive(action.playerId);
          return await this.buildState();
        }
        case 'deletePlayer': {
          await this.deps.players.remove(action.playerId);
          return await this.buildState();
        }
        case 'setLanguage': {
          const player = await this.requireActivePlayer();
          const language = action.language === 'en' ? 'en' : 'zh-CN';
          await this.deps.settings.set(player.id, 'language', language);
          return await this.buildState();
        }
        case 'setTheme': {
          const player = await this.requireActivePlayer();
          const theme = action.theme === 'paper' ? 'paper' : 'midnight';
          await this.deps.settings.set(player.id, 'theme', theme);
          return await this.buildState();
        }
        case 'setNotifications': {
          const player = await this.requireActivePlayer();
          await this.deps.settings.set(
            player.id,
            'notifications',
            serializeSettingValue(action.enabled),
          );
          return await this.buildState();
        }
        case 'setAlwaysOnTop': {
          const player = await this.requireActivePlayer();
          await this.deps.settings.set(
            player.id,
            'alwaysOnTop',
            serializeSettingValue(action.enabled),
          );
          return await this.buildState();
        }
        case 'startLevel': {
          const level = await this.deps.levels.getBySlug(action.slug);
          if (!level) throw new Error(`关卡不存在: ${action.slug}`);
          await this.deps.game.startLevel(level, { isDaily: false });
          this.hide();
          return await this.buildState();
        }
        case 'startDaily': {
          const levelRecords = await this.deps.levels.list();
          const selection = await ensureDailyChallenge(
            this.deps.daily,
            levelRecords,
            formatDateKey(new Date()),
          );
          if (!selection) throw new Error('今日暂无挑战关卡');
          await this.deps.game.startLevel(selection.level, { isDaily: true });
          this.hide();
          return await this.buildState();
        }
        default:
          return await this.buildState();
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error('菜单操作失败:', message);
      return await this.buildState(message);
    }
  }

  private async requireActivePlayer() {
    const player = await this.deps.players.getActive();
    if (!player) throw new Error('没有可用的玩家档案');
    return player;
  }
}
