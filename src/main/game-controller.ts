import { BrowserWindow, screen } from 'electron';
import { cloneWindows, materializeWindows } from '../core/alignment';
import { WINDOW_HEADER_HEIGHT } from '../core/constants';
import {
  QuizRound,
  pickGateQuestion,
  prepareQuizQuestions,
  type QuizQuestion,
} from '../core/quiz';
import type { WindowState } from '../core/types';
import { normalizeSettings, type AppSettings } from '../app/settings';
import { GameSession } from '../app/session';
import type { LevelRecord, QuizQuestionRecord, Repositories } from '../app/ports';
import type { ProgressService, CompletionOutcome } from '../app/progress';
import {
  IPC,
  type GameSnapshot,
  type ResultSnapshot,
  type RoomAction,
  type RoomInitPayload,
} from '../shared/ipc';
import type { ActorInput } from '../core/types';

const FIXED_DT = 1 / 60;
const MAX_FRAME_STEPS = 5;
const SNAP_THRESHOLD = 36;
const DRAG_SETTLE_MS = 170;
const QUIZ_GATE_TIME_MS = 20_000;

interface QuizGateState {
  roomId: string;
  round: QuizRound;
  question: QuizQuestion;
  attempt: number;
  startedAt: number;
}

interface CurrentGame {
  level: LevelRecord;
  session: GameSession;
  isDaily: boolean;
  settings: AppSettings;
  roomWindows: Map<string, BrowserWindow>;
  result: ResultSnapshot | null;
  focusedRoomId: string | null;
  levelIndex: number;
  levelCount: number;
  hasNext: boolean;
  quizQuestions: QuizQuestionRecord[];
  quizGate: QuizGateState | null;
  quizGateSolved: boolean;
  quizGateFirstTry: boolean;
  quizGateAttempts: number;
  quizGateCategory: string;
  quizGateDurationMs: number;
}

interface DragState {
  roomId: string;
  startWindows: WindowState[];
}

export interface GameControllerDeps {
  repos: Repositories;
  progressService: ProgressService;
  preloadPath: string;
  roomHtmlPath: string;
  onExitToMenu: () => Promise<void> | void;
}

/** 主进程游戏窗口与循环控制器：管理房间窗口、输入、磁吸、撤销、结算。 */
export class GameController {
  private current: CurrentGame | null = null;
  private keys = { left: false, right: false };
  private jumpQueued = false;
  private loopHandle: NodeJS.Timeout | null = null;
  private lastTime = 0;
  private accumulator = 0;
  private dragState: DragState | null = null;
  private dragSettleTimer: NodeJS.Timeout | null = null;
  private ignoreMoveUntil = 0;
  private completionPending = false;

  constructor(private readonly deps: GameControllerDeps) {}

  async startLevel(
    level: LevelRecord,
    options: { isDaily: boolean },
  ): Promise<void> {
    this.closeRooms();
    const player = await this.deps.repos.players.getActive();
    if (!player) throw new Error('没有可用的玩家档案');
    const [rawSettings, sortedLevels, quizQuestions] = await Promise.all([
      this.deps.repos.settings.getAll(player.id),
      this.deps.repos.levels.list(),
      this.deps.repos.quiz.listQuestions(),
    ]);
    const settings = normalizeSettings(rawSettings);
    await this.deps.repos.players.touchLastPlayed(player.id);
    const index = sortedLevels.findIndex((l) => l.id === level.id);
    const levelIndex = index >= 0 ? index + 1 : 1;
    const positionedWindows = this.positionInitialWindows(level);
    const session = new GameSession(level, {
      initialWindows: positionedWindows,
    });
    const next = await this.deps.repos.levels.getNext(level.id);
    const current: CurrentGame = {
      level,
      session,
      isDaily: options.isDaily,
      settings,
      roomWindows: new Map(),
      result: null,
      focusedRoomId: level.startRoomId,
      levelIndex,
      levelCount: sortedLevels.length,
      hasNext: next !== null,
      quizQuestions,
      quizGate: null,
      quizGateSolved: false,
      quizGateFirstTry: false,
      quizGateAttempts: 0,
      quizGateCategory: 'mixed',
      quizGateDurationMs: 0,
    };
    this.current = current;
    this.keys = { left: false, right: false };
    this.jumpQueued = false;
    this.completionPending = false;
    this.accumulator = 0;
    this.lastTime = performance.now();
    await this.createRoomWindows(current);
    this.startLoop();
    this.broadcastSnapshot();
  }

  getRoomInit(roomId: string): RoomInitPayload | null {
    const current = this.current;
    if (!current || !current.roomWindows.has(roomId)) return null;
    return {
      level: current.level,
      roomId,
      snapshot: this.buildSnapshot(),
    };
  }

  handleRoomAction(action: RoomAction): void {
    const current = this.current;
    if (!current) return;
    switch (action.type) {
      case 'key': {
        if (action.key === 'left') {
          this.keys.left = action.down;
        } else if (action.key === 'right') {
          this.keys.right = action.down;
        } else if (action.key === 'jump') {
          if (
            action.down &&
            current.session.state.status === 'playing' &&
            current.session.state.actor.onGround
          ) {
            current.session.checkpoint();
            this.jumpQueued = true;
          }
        }
        break;
      }
      case 'undo': {
        if (current.session.state.status !== 'playing') return;
        if (current.session.undoLast()) {
          this.syncWindowsFromSession();
          this.broadcastSnapshot();
        }
        break;
      }
      case 'restart':
      case 'retry': {
        void this.restartLevel();
        break;
      }
      case 'quizAnswer': {
        const gate = current.quizGate;
        if (!gate || gate.round.status !== 'answering') return;
        gate.round.answer(action.optionIndex);
        this.broadcastSnapshot();
        break;
      }
      case 'quizNext': {
        this.handleQuizNext(current);
        break;
      }
      case 'next': {
        void this.nextLevel();
        break;
      }
      case 'menu': {
        void this.exitToMenu();
        break;
      }
      default:
        break;
    }
  }

  private handleQuizNext(current: CurrentGame): void {
    const gate = current.quizGate;
    if (!gate || gate.round.status !== 'revealed') return;
    const lastEntry = gate.round.history[gate.round.history.length - 1];
    const correct = Boolean(lastEntry?.correct);
    if (correct) {
      current.quizGateSolved = true;
      current.quizGateFirstTry = gate.attempt === 1;
      current.quizGateAttempts = gate.attempt;
      current.quizGateCategory = gate.question.category;
      current.quizGateDurationMs = Math.max(
        1,
        Math.round(performance.now() - gate.startedAt),
      );
      current.quizGate = null;
      this.broadcastSnapshot();
      void this.handleCompletion();
      return;
    }
    const nextAttempt = gate.attempt + 1;
    const raw =
      pickGateQuestion(
        current.quizQuestions,
        current.level.sortOrder + nextAttempt * 5,
      ) ?? current.quizQuestions[0];
    if (!raw) {
      current.quizGate = null;
      this.broadcastSnapshot();
      void this.handleCompletion();
      return;
    }
    const prepared = prepareQuizQuestions([raw], 'mixed', 1);
    const nextQuestion = prepared[0];
    if (!nextQuestion) {
      current.quizGate = null;
      this.broadcastSnapshot();
      void this.handleCompletion();
      return;
    }
    current.quizGate = {
      roomId: gate.roomId,
      round: new QuizRound(prepared, { questionTimeMs: QUIZ_GATE_TIME_MS }),
      question: nextQuestion,
      attempt: nextAttempt,
      startedAt: performance.now(),
    };
    this.broadcastSnapshot();
    const roomWindow = current.roomWindows.get(gate.roomId);
    if (roomWindow && !roomWindow.isDestroyed()) roomWindow.focus();
  }

  private onLevelCompleted(current: CurrentGame): void {
    if (current.result || this.completionPending || current.quizGate) return;
    if (current.quizGateSolved) {
      void this.handleCompletion();
      return;
    }
    const raw = pickGateQuestion(current.quizQuestions, current.level.sortOrder);
    if (!raw) {
      void this.handleCompletion();
      return;
    }
    const prepared = prepareQuizQuestions([raw], 'mixed', 1);
    const question = prepared[0];
    if (!question) {
      void this.handleCompletion();
      return;
    }
    const roomId = current.session.state.actor.roomId;
    current.quizGate = {
      roomId,
      round: new QuizRound(prepared, { questionTimeMs: QUIZ_GATE_TIME_MS }),
      question,
      attempt: 1,
      startedAt: performance.now(),
    };
    this.broadcastSnapshot();
    const roomWindow = current.roomWindows.get(roomId);
    if (roomWindow && !roomWindow.isDestroyed()) roomWindow.focus();
  }

  async exitToMenu(): Promise<void> {
    this.closeRooms();
    await this.deps.onExitToMenu();
  }

  dispose(): void {
    this.closeRooms();
  }

  private async restartLevel(): Promise<void> {
    const current = this.current;
    if (!current) return;
    await this.startLevel(current.level, { isDaily: current.isDaily });
  }

  private async nextLevel(): Promise<void> {
    const current = this.current;
    if (!current) return;
    if (!current.result) return;
    if (!current.result.hasNext) {
      await this.exitToMenu();
      return;
    }
    const next = await this.deps.repos.levels.getNext(current.level.id);
    if (!next) {
      await this.exitToMenu();
      return;
    }
    await this.startLevel(next, { isDaily: false });
  }

  /** 根据初始窗口相对布局，计算居中且不出屏幕的绝对房间坐标。 */
  private positionInitialWindows(level: LevelRecord): WindowState[] {
    const area = screen.getPrimaryDisplay().workArea;
    const relative = materializeWindows(level, 0, 0);
    const minX = Math.min(...relative.map((w) => w.x));
    const maxX = Math.max(...relative.map((w) => w.x + w.width));
    const minTop = Math.min(
      ...relative.map((w) => w.y - WINDOW_HEADER_HEIGHT),
    );
    const maxBottom = Math.max(
      ...relative.map((w) => w.y + w.height),
    );
    const layoutWidth = maxX - minX;
    const layoutHeight = maxBottom - minTop;
    let originX =
      area.x + Math.round((area.width - layoutWidth) / 2) - minX;
    let originY =
      area.y + Math.round((area.height - layoutHeight) / 2) - minTop;
    originX = Math.max(
      area.x + 8 - minX,
      Math.min(originX, area.x + area.width - 8 - maxX),
    );
    originY = Math.max(
      area.y + 8 - minTop,
      Math.min(originY, area.y + area.height - 8 - maxBottom),
    );
    return relative.map((w) => ({
      ...w,
      x: originX + w.x,
      y: originY + w.y,
    }));
  }

  private async createRoomWindows(current: CurrentGame): Promise<void> {
    const { level } = current;
    // 窗口首次显示与窗口管理器定位产生的 move 事件不算玩家移动
    this.ignoreMoveUntil = Date.now() + 800;
    for (const room of level.rooms) {
      const state = current.session.windows.find(
        (w) => w.roomId === room.id,
      );
      if (!state) continue;
      const window = new BrowserWindow({
        width: room.width,
        height: room.height + WINDOW_HEADER_HEIGHT,
        x: Math.round(state.x),
        y: Math.round(state.y - WINDOW_HEADER_HEIGHT),
        frame: false,
        transparent: true,
        backgroundColor: '#00000000',
        resizable: false,
        maximizable: false,
        minimizable: false,
        fullscreenable: false,
        skipTaskbar: true,
        alwaysOnTop: true,
        hasShadow: false,
        show: false,
        title: `${level.slug} · ${room.id}`,
        webPreferences: {
          preload: this.deps.preloadPath,
          contextIsolation: true,
          nodeIntegration: false,
          sandbox: false,
        },
      });
      current.roomWindows.set(room.id, window);
      window.once('ready-to-show', () => {
        if (window.isDestroyed()) return;
        this.ignoreMoveUntil = Math.max(
          this.ignoreMoveUntil,
          Date.now() + 250,
        );
        if (room.id === level.startRoomId) {
          window.show();
          window.focus();
        } else {
          window.showInactive();
        }
      });
      window.on('move', () => {
        this.handleRoomMove(room.id);
      });
      window.on('focus', () => {
        if (this.current === current) {
          current.focusedRoomId = room.id;
        }
      });
      window.on('closed', () => {
        if (current.roomWindows.get(room.id) === window) {
          current.roomWindows.delete(room.id);
        }
      });
      void window.loadFile(this.deps.roomHtmlPath, {
        query: { roomId: room.id },
      });
    }
  }

  private handleRoomMove(roomId: string): void {
    const current = this.current;
    if (!current) return;
    const window = current.roomWindows.get(roomId);
    if (!window || window.isDestroyed()) return;
    const bounds = window.getBounds();
    const nextX = bounds.x;
    const nextY = bounds.y + WINDOW_HEADER_HEIGHT;
    const existing = current.session.windows.find(
      (w) => w.roomId === roomId,
    );
    if (!existing) return;
    const movedEnough =
      Math.abs(existing.x - nextX) > 0.01 ||
      Math.abs(existing.y - nextY) > 0.01;
    if (Date.now() < this.ignoreMoveUntil) {
      // 启动 / 程序化布局阶段：同步实际坐标但不计入移动次数，也不写撤销快照
      if (movedEnough) {
        existing.x = nextX;
        existing.y = nextY;
        current.session.refreshConnections();
      }
      return;
    }
    if (!movedEnough) return;
    if (!this.dragState || this.dragState.roomId !== roomId) {
      current.session.checkpoint();
      this.dragState = {
        roomId,
        startWindows: cloneWindows(current.session.windows),
      };
    }
    current.session.updateWindowPosition(roomId, nextX, nextY, {
      countMove: false,
    });
    if (this.dragSettleTimer) clearTimeout(this.dragSettleTimer);
    this.dragSettleTimer = setTimeout(() => {
      this.finishDrag(roomId);
    }, DRAG_SETTLE_MS);
  }

  private finishDrag(roomId: string): void {
    this.dragSettleTimer = null;
    const drag = this.dragState;
    this.dragState = null;
    const current = this.current;
    if (!current || !drag || drag.roomId !== roomId) return;
    const window = current.roomWindows.get(roomId);
    if (!window || window.isDestroyed()) return;
    const session = current.session;
    const suggestion = session.suggestSnap(roomId, SNAP_THRESHOLD);
    if (suggestion && suggestion.distance > 0.01) {
      const targetX = Math.round(suggestion.x);
      const targetY = Math.round(suggestion.y);
      const bounds = window.getBounds();
      this.ignoreMoveUntil = Date.now() + 120;
      window.setBounds({
        x: targetX,
        y: targetY - WINDOW_HEADER_HEIGHT,
        width: bounds.width,
        height: bounds.height,
      });
      session.updateWindowPosition(roomId, targetX, targetY, {
        countMove: false,
      });
    }
    const startWin = drag.startWindows.find((w) => w.roomId === roomId);
    const endWin = session.windows.find((w) => w.roomId === roomId);
    if (
      startWin &&
      endWin &&
      (Math.abs(startWin.x - endWin.x) > 0.5 ||
        Math.abs(startWin.y - endWin.y) > 0.5)
    ) {
      session.windowMoves += 1;
    }
    this.broadcastSnapshot();
  }

  private syncWindowsFromSession(): void {
    const current = this.current;
    if (!current) return;
    this.ignoreMoveUntil = Date.now() + 120;
    for (const state of current.session.windows) {
      const window = current.roomWindows.get(state.roomId);
      if (!window || window.isDestroyed()) continue;
      window.setBounds({
        x: Math.round(state.x),
        y: Math.round(state.y - WINDOW_HEADER_HEIGHT),
        width: state.width,
        height: state.height + WINDOW_HEADER_HEIGHT,
      });
    }
  }

  private startLoop(): void {
    this.stopLoop();
    this.lastTime = performance.now();
    this.accumulator = 0;
    this.loopHandle = setInterval(() => this.tick(), 16);
  }

  private stopLoop(): void {
    if (this.loopHandle) {
      clearInterval(this.loopHandle);
      this.loopHandle = null;
    }
    if (this.dragSettleTimer) {
      clearTimeout(this.dragSettleTimer);
      this.dragSettleTimer = null;
    }
    this.dragState = null;
  }

  private tick(): void {
    const current = this.current;
    if (!current) return;
    const now = performance.now();
    let delta = (now - this.lastTime) / 1000;
    this.lastTime = now;
    if (delta > 0.25) delta = 0.25;
    this.accumulator += delta;

    let steps = 0;
    while (this.accumulator >= FIXED_DT && steps < MAX_FRAME_STEPS) {
      this.accumulator -= FIXED_DT;
      steps += 1;
      if (current.session.state.status === 'playing') {
        const move = ((this.keys.right ? 1 : 0) -
          (this.keys.left ? 1 : 0)) as -1 | 0 | 1;
        const input: ActorInput = {
          move,
          jumpPressed: this.jumpQueued,
        };
        this.jumpQueued = false;
        const events = current.session.step(input, FIXED_DT);
        if (events.some((event) => event.type === 'completed')) {
          this.onLevelCompleted(current);
        }
      } else {
        this.jumpQueued = false;
      }
    }
    const activeGate = current.quizGate;
    if (activeGate && activeGate.round.status === 'answering') {
      activeGate.round.tick(delta * 1000);
    }
    if (this.current === current) {
      this.broadcastSnapshot();
    }
  }

  private async handleCompletion(): Promise<void> {
    const current = this.current;
    if (!current || this.completionPending || current.result) return;
    this.completionPending = true;
    const session = current.session;
    const runResult = session.getResult();
    let outcome: CompletionOutcome | null = null;
    let saveFailed = false;
    try {
      const player = await this.deps.repos.players.getActive();
      if (player) {
        outcome = await this.deps.progressService.recordCompletion(
          player.id,
          current.level.id,
          runResult,
          { usedUndo: session.undoUsed },
        );
        if (current.quizGateSolved) {
          if (current.quizGateFirstTry) {
            try {
              const unlocked = await this.deps.repos.achievements.unlock(
                player.id,
                'quiz-ace',
              );
              if (unlocked && !outcome.newAchievements.includes('quiz-ace')) {
                outcome.newAchievements.push('quiz-ace');
              }
            } catch (error) {
              console.error('解锁答题成就失败:', error);
            }
          }
          try {
            await this.deps.repos.quiz.addAttempt({
              playerId: player.id,
              category: current.quizGateCategory || 'mixed',
              totalQuestions: 1,
              correctCount: 1,
              score: current.quizGateFirstTry ? 100 : 60,
              maxStreak: 0,
              durationMs: current.quizGateDurationMs,
            });
          } catch (error) {
            console.error('保存关卡答题记录失败:', error);
          }
        }
      }
    } catch (error) {
      console.error('保存通关记录失败:', error);
      saveFailed = true;
    }
    if (this.current !== current) {
      this.completionPending = false;
      return;
    }
    let hasNext = current.hasNext;
    try {
      hasNext = (await this.deps.repos.levels.getNext(current.level.id)) !== null;
    } catch (error) {
      console.error('读取下一关失败:', error);
    }
    current.hasNext = hasNext;
    const update = outcome?.update;
    current.result = {
      levelSlug: current.level.slug,
      titleKey: current.level.titleKey,
      timeMs: runResult.timeMs,
      steps: runResult.steps,
      windowMoves: runResult.windowMoves,
      deaths: session.state.deaths,
      isNewBestTime: update?.newBestTime ?? false,
      isNewBestSteps: update?.newBestSteps ?? false,
      isNewBestWindowMoves: update?.newBestWindowMoves ?? false,
      newAchievements: outcome?.newAchievements ?? [],
      hasNext,
      isDaily: current.isDaily,
      usedUndo: session.undoUsed,
      completedCount: outcome?.completedCount ?? 0,
      totalLevels: outcome?.totalLevels ?? current.levelCount,
      ...(current.quizGateSolved
        ? { quizFirstTry: current.quizGateFirstTry }
        : {}),
      ...(saveFailed ? { saveFailed: true } : {}),
    };
    this.completionPending = false;
    this.broadcastSnapshot();
  }

  private buildSnapshot(): GameSnapshot {
    const current = this.current;
    if (!current) {
      throw new Error('当前没有进行中的关卡');
    }
    const session = current.session;
    const gate = current.quizGate;
    let quizGate: GameSnapshot['quizGate'] = null;
    if (gate) {
      const revealed = gate.round.status === 'revealed';
      const lastEntry =
        revealed && gate.round.history.length > 0
          ? gate.round.history[gate.round.history.length - 1]
          : null;
      quizGate = {
        roomId: gate.roomId,
        question: {
          code: gate.question.code,
          category: gate.question.category,
          difficulty: gate.question.difficulty,
          prompt: gate.question.prompt,
          options: [...gate.question.options],
        },
        questionTimeMs: gate.round.questionTimeMs,
        remainingMs: Math.round(gate.round.timeRemainingMs),
        revealed,
        selectedIndex: revealed ? gate.round.selectedIndex : null,
        correct: revealed ? Boolean(lastEntry?.correct) : null,
        timedOut: revealed ? gate.round.timedOut : false,
        correctIndex: revealed ? gate.question.answerIndex : null,
        explanation: revealed ? gate.question.explanation : null,
        attempt: gate.attempt,
      };
    }
    return {
      levelSlug: current.level.slug,
      titleKey: current.level.titleKey,
      roomOrder: current.level.rooms.map((room) => room.id),
      windows: cloneWindows(session.windows),
      connections: session.connections.map((c) => ({
        from: { ...c.from },
        to: { ...c.to },
        fromWindowY: c.fromWindowY,
        toWindowY: c.toWindowY,
      })),
      actor: { ...session.state.actor },
      collectedKeys: [...session.state.collectedKeys],
      openDoorIds: [...session.state.openDoorIds],
      pressedButtons: [...session.state.pressedButtons],
      timeMs: Math.round(session.state.timeMs),
      steps: session.state.steps,
      deaths: session.state.deaths,
      windowMoves: session.windowMoves,
      status: session.state.status,
      canUndo: session.canUndo,
      undoDepth: session.undoDepth,
      levelIndex: current.levelIndex,
      levelCount: current.levelCount,
      focusedRoomId: current.focusedRoomId,
      theme: current.settings.theme,
      language: current.settings.language,
      quizGate,
      result: current.result,
    };
  }

  private broadcastSnapshot(): void {
    const current = this.current;
    if (!current) return;
    const snapshot = this.buildSnapshot();
    for (const window of current.roomWindows.values()) {
      if (window.isDestroyed()) continue;
      window.webContents.send(IPC.gameSnapshot, snapshot);
    }
  }

  private closeRooms(): void {
    this.stopLoop();
    const current = this.current;
    if (current) {
      for (const window of current.roomWindows.values()) {
        if (!window.isDestroyed()) {
          window.removeAllListeners();
          window.destroy();
        }
      }
      current.roomWindows.clear();
    }
    this.current = null;
    this.keys = { left: false, right: false };
    this.jumpQueued = false;
    this.completionPending = false;
  }
}
