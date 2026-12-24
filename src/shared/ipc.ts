import type { AppSettings, Language, ThemeName } from '../app/settings';
import type {
  AchievementView,
  LevelRecord,
  PlayerInfo,
} from '../app/ports';
import type {
  ActorState,
  DoorConnection,
  LevelConfig,
  WindowState,
} from '../core/types';

export const IPC = {
  menuGetState: 'menu:get-state',
  menuAction: 'menu:action',
  menuState: 'menu:state',
  roomReady: 'room:ready',
  roomAction: 'room:action',
  gameSnapshot: 'game:snapshot',
  windowControl: 'window:control',
} as const;

export interface MenuLevelView {
  slug: string;
  titleKey: string;
  sortOrder: number;
  completed: boolean;
  bestTimeMs: number | null;
  bestSteps: number | null;
  bestWindowMoves: number | null;
  isDaily: boolean;
}

export interface MenuDailyView {
  date: string;
  levelSlug: string;
  titleKey: string;
}

export interface MenuState {
  player: PlayerInfo;
  players: PlayerInfo[];
  levels: MenuLevelView[];
  totalLevels: number;
  completedCount: number;
  achievements: AchievementView[];
  settings: AppSettings;
  daily: MenuDailyView | null;
  error?: string;
}

export type MenuAction =
  | { type: 'refresh' }
  | { type: 'createPlayer'; nickname: string }
  | { type: 'switchPlayer'; playerId: number }
  | { type: 'deletePlayer'; playerId: number }
  | { type: 'setLanguage'; language: Language }
  | { type: 'setTheme'; theme: ThemeName }
  | { type: 'setNotifications'; enabled: boolean }
  | { type: 'startLevel'; slug: string }
  | { type: 'startDaily' };

export type WindowControlAction = 'minimize' | 'close';

export interface ResultSnapshot {
  levelSlug: string;
  titleKey: string;
  timeMs: number;
  steps: number;
  windowMoves: number;
  deaths: number;
  isNewBestTime: boolean;
  isNewBestSteps: boolean;
  isNewBestWindowMoves: boolean;
  newAchievements: string[];
  hasNext: boolean;
  isDaily: boolean;
  usedUndo: boolean;
  completedCount: number;
  totalLevels: number;
  quizFirstTry?: boolean;
  saveFailed?: boolean;
}

export interface QuizGateQuestionView {
  code: string;
  category: string;
  difficulty: number;
  prompt: string;
  options: string[];
}

export interface QuizGateSnapshot {
  roomId: string;
  question: QuizGateQuestionView;
  questionTimeMs: number;
  remainingMs: number;
  revealed: boolean;
  selectedIndex: number | null;
  correct: boolean | null;
  timedOut: boolean;
  correctIndex: number | null;
  explanation: string | null;
  attempt: number;
}

export interface GameSnapshot {
  levelSlug: string;
  titleKey: string;
  roomOrder: string[];
  windows: WindowState[];
  connections: DoorConnection[];
  actor: ActorState;
  collectedKeys: string[];
  openDoorIds: string[];
  pressedButtons: string[];
  timeMs: number;
  steps: number;
  deaths: number;
  windowMoves: number;
  status: 'playing' | 'completed';
  canUndo: boolean;
  undoDepth: number;
  levelIndex: number;
  levelCount: number;
  focusedRoomId: string | null;
  theme: ThemeName;
  language: Language;
  quizGate?: QuizGateSnapshot | null;
  result: ResultSnapshot | null;
}

export interface RoomInitPayload {
  level: LevelConfig;
  roomId: string;
  snapshot: GameSnapshot;
}

export type RoomAction =
  | { type: 'key'; key: 'left' | 'right' | 'jump'; down: boolean }
  | { type: 'undo' }
  | { type: 'restart' }
  | { type: 'menu' }
  | { type: 'next' }
  | { type: 'retry' }
  | { type: 'quizAnswer'; optionIndex: number }
  | { type: 'quizNext' };

export type LevelRecordWithConfig = LevelRecord;

export interface GameApi {
  getMenuState(): Promise<MenuState>;
  menuAction(action: MenuAction): Promise<MenuState>;
  roomReady(roomId: string): Promise<RoomInitPayload | null>;
  sendRoomAction(action: RoomAction): void;
  onMenuState(listener: (state: MenuState) => void): () => void;
  onGameSnapshot(listener: (snapshot: GameSnapshot) => void): () => void;
  windowControl(action: WindowControlAction): void;
}
