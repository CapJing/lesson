import { BrowserWindow, Menu, Notification, app, dialog, ipcMain } from 'electron';
import { dirname, join } from 'node:path';
import type { Pool } from 'mysql2/promise';
import { initDatabase } from '../infra/bootstrap';
import { ProgressService } from '../app/progress';
import { buildDailyReminder } from '../app/reminder';
import type { Repositories } from '../app/ports';
import { t } from '../shared/i18n';
import {
  IPC,
  type MenuAction,
  type RoomAction,
  type WindowControlAction,
} from '../shared/ipc';
import { GameController } from './game-controller';
import { MenuController } from './menu-controller';

let pool: Pool | null = null;
let menuController: MenuController | null = null;
let gameController: GameController | null = null;

const HAS_SINGLE_INSTANCE_LOCK = app.requestSingleInstanceLock();
if (!HAS_SINGLE_INSTANCE_LOCK) {
  app.quit();
}

function maybeNotifyDaily(menu: MenuController): void {
  try {
    const state = menu.getLastState();
    if (!state) return;
    const reminder = buildDailyReminder(state.settings, state.daily);
    if (!reminder) return;
    if (!Notification.isSupported()) return;
    new Notification({ title: reminder.title, body: reminder.body }).show();
  } catch (error) {
    console.error('发送每日提醒失败:', error);
  }
}

async function bootstrap(): Promise<void> {
  Menu.setApplicationMenu(null);
  const configDir = app.isPackaged ? dirname(process.execPath) : process.cwd();
  const assetDir = app.getAppPath();

  let repositories: Repositories;
  try {
    const db = await initDatabase({ configDir, assetDir });
    pool = db.pool;
    repositories = db.repositories;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error('数据库初始化失败:', error);
    dialog.showErrorBox(
      '窗口之外 · 数据库初始化失败',
      `${t('zh-CN', 'error.database')}\n\n${message}`,
    );
    app.quit();
    return;
  }
  if (!pool) return;

  const preloadPath = join(__dirname, '../preload/index.js');
  const rendererDir = join(__dirname, '../renderer');
  const progressService = new ProgressService(repositories);

  const game = new GameController({
    repos: repositories,
    progressService,
    preloadPath,
    roomHtmlPath: join(rendererDir, 'room.html'),
    onExitToMenu: async () => {
      if (menuController) await menuController.showAndPush();
    },
  });
  gameController = game;

  const menu = new MenuController({
    players: repositories.players,
    levels: repositories.levels,
    progress: repositories.progress,
    achievements: repositories.achievements,
    settings: repositories.settings,
    daily: repositories.daily,
    game,
    preloadPath,
    menuHtmlPath: join(rendererDir, 'menu.html'),
  });
  menuController = menu;

  ipcMain.handle(IPC.menuGetState, () => menu.getState());
  ipcMain.handle(IPC.menuAction, (_event, action: MenuAction) =>
    menu.handleAction(action),
  );
  ipcMain.handle(IPC.roomReady, (_event, roomId: string) =>
    game.getRoomInit(roomId),
  );
  ipcMain.on(IPC.roomAction, (_event, action: RoomAction) => {
    game.handleRoomAction(action);
  });
  ipcMain.on(IPC.windowControl, (event, action: WindowControlAction) => {
    const window = BrowserWindow.fromWebContents(event.sender);
    if (!window) return;
    if (action === 'minimize') window.minimize();
    else if (action === 'close') window.close();
  });

  menu.createAndShow();
  try {
    await menu.pushState();
    maybeNotifyDaily(menu);
  } catch (error) {
    console.error('初始化菜单状态失败:', error);
  }
}

if (HAS_SINGLE_INSTANCE_LOCK) {
  app.on('second-instance', () => {
    const window = menuController?.getWindow();
    if (window) {
      window.show();
      window.focus();
    }
  });

  app.whenReady().then(() => {
    void bootstrap();
  });

  app.on('window-all-closed', () => {
    app.quit();
  });

  app.on('before-quit', () => {
    gameController?.dispose();
  });

  app.on('will-quit', () => {
    const currentPool = pool;
    pool = null;
    if (currentPool) {
      void currentPool.end().catch(() => undefined);
    }
  });
}
