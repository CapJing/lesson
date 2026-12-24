import {
  cloneWindows,
  computeConnections,
  findSnapSuggestion,
  materializeWindows,
} from '../core/alignment';
import { createInitialState, stepLevel } from '../core/level';
import { restoreSnapshot, createSnapshot } from '../core/snapshot';
import type {
  ActorInput,
  DoorConnection,
  GameEvent,
  LevelConfig,
  LevelState,
  RunResult,
  SnapSuggestion,
  WindowState,
} from '../core/types';
import { UndoStack } from './undo';

export interface SessionSnapshot {
  state: LevelState;
  windows: WindowState[];
  windowMoves: number;
}

export interface GameSessionOptions {
  initialWindows?: WindowState[];
  undoLimit?: number;
}

/**
 * 一局游戏的运行时状态：关卡状态机 + 窗口布局 + 撤销栈。
 * 不依赖 Electron / DOM / 数据库，便于单测。
 */
export class GameSession {
  readonly level: LevelConfig;
  state: LevelState;
  windows: WindowState[];
  connections: DoorConnection[];
  windowMoves = 0;
  undoUsed = false;

  private readonly initialWindows: WindowState[];
  private readonly undoStack: UndoStack<SessionSnapshot>;

  constructor(level: LevelConfig, options: GameSessionOptions = {}) {
    this.level = level;
    this.initialWindows = cloneWindows(
      options.initialWindows ?? materializeWindows(level),
    );
    this.windows = cloneWindows(this.initialWindows);
    this.state = createInitialState(level);
    this.connections = computeConnections(level, this.windows);
    this.undoStack = new UndoStack<SessionSnapshot>(options.undoLimit ?? 40);
  }

  get canUndo(): boolean {
    return this.undoStack.depth > 0;
  }

  get undoDepth(): number {
    return this.undoStack.depth;
  }

  /** 在即将产生不可逆操作（跳跃、移动窗口）前保存当前稳定状态。 */
  checkpoint(): void {
    if (this.state.status !== 'playing') return;
    this.undoStack.push({
      state: createSnapshot(this.state),
      windows: cloneWindows(this.windows),
      windowMoves: this.windowMoves,
    });
  }

  /** 回退到上一个快照，并返回是否成功撤销。 */
  undoLast(): boolean {
    const snapshot = this.undoStack.pop();
    if (!snapshot) return false;
    this.state = restoreSnapshot(snapshot.state);
    this.windows = cloneWindows(snapshot.windows);
    this.windowMoves = snapshot.windowMoves;
    this.refreshConnections();
    this.undoUsed = true;
    return true;
  }

  refreshConnections(): void {
    this.connections = computeConnections(this.level, this.windows);
  }

  /**
   * 更新某个房间窗口的位置并重新计算连接。
   * 若坐标发生变化，调用方可通过 countMove 记录一次窗口移动。
   */
  updateWindowPosition(
    roomId: string,
    x: number,
    y: number,
    options: { countMove?: boolean } = {},
  ): boolean {
    const win = this.windows.find((w) => w.roomId === roomId);
    if (!win) return false;
    const changed = Math.abs(win.x - x) > 0.01 || Math.abs(win.y - y) > 0.01;
    if (!changed) return false;
    win.x = x;
    win.y = y;
    if (options.countMove) {
      this.windowMoves += 1;
    }
    this.refreshConnections();
    return true;
  }

  /** 计算某个窗口的磁吸建议（不直接修改位置）。 */
  suggestSnap(roomId: string, threshold?: number): SnapSuggestion | null {
    return findSnapSuggestion(this.level, this.windows, roomId, threshold);
  }

  step(input: ActorInput, dtSeconds: number): GameEvent[] {
    const result = stepLevel(
      this.level,
      this.state,
      input,
      dtSeconds,
      this.connections,
    );
    this.state = result.state;
    return result.events;
  }

  getResult(): RunResult {
    return {
      timeMs: Math.round(this.state.timeMs),
      steps: this.state.steps,
      windowMoves: this.windowMoves,
    };
  }

  /** 重开到进入关卡时的初始状态与窗口布局。 */
  restart(): void {
    this.state = createInitialState(this.level);
    this.windows = cloneWindows(this.initialWindows);
    this.windowMoves = 0;
    this.undoUsed = false;
    this.undoStack.clear();
    this.refreshConnections();
  }
}
