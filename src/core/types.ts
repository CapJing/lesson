export interface Point {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type DoorSide = 'left' | 'right';

export interface Door {
  id: string;
  side: DoorSide;
  y: number;
  height: number;
  locked?: boolean;
}

export interface Platform extends Rect {
  kind?: 'ground' | 'platform';
}

export interface Spike extends Rect {
  id?: string;
}

export interface Collectible extends Rect {
  id: string;
}

export interface Button extends Rect {
  id: string;
  targetDoorId: string;
}

export interface Exit extends Rect {
  id?: string;
}

export interface RoomConfig {
  id: string;
  width: number;
  height: number;
  platforms: Platform[];
  spikes: Spike[];
  doors: Door[];
  keys: Collectible[];
  buttons: Button[];
  exit?: Exit;
}

export interface WindowPlacement {
  roomId: string;
  x: number;
  y: number;
}

export interface LevelConfig {
  slug: string;
  titleKey: string;
  startRoomId: string;
  spawn: Point;
  tolerance?: number;
  initialWindows: WindowPlacement[];
  rooms: RoomConfig[];
}

export interface WindowState extends Rect {
  roomId: string;
}

export interface ActorState {
  roomId: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  width: number;
  height: number;
  onGround: boolean;
  facing: 'left' | 'right';
}

export type LevelStatus = 'playing' | 'completed';

export interface LevelState {
  actor: ActorState;
  collectedKeys: string[];
  pressedButtons: string[];
  openDoorIds: string[];
  status: LevelStatus;
  timeMs: number;
  steps: number;
  deaths: number;
}

export interface ActorInput {
  move: -1 | 0 | 1;
  jumpPressed: boolean;
}

export type GameEventType = 'jump' | 'key' | 'button' | 'door-cross' | 'died' | 'completed';

export interface GameEvent {
  type: GameEventType;
  roomId?: string;
  id?: string;
}

export interface StepResult {
  state: LevelState;
  events: GameEvent[];
}

export interface DoorConnection {
  from: { roomId: string; doorId: string };
  to: { roomId: string; doorId: string };
  fromWindowY: number;
  toWindowY: number;
}

export interface SnapSuggestion {
  roomId: string;
  x: number;
  y: number;
  dx: number;
  dy: number;
  distance: number;
  alignedWith: {
    roomId: string;
    doorId: string;
    otherDoorId: string;
  };
}

export interface BestRecord {
  bestTimeMs: number | null;
  bestSteps: number | null;
  bestWindowMoves: number | null;
  completed: boolean;
}

export interface RunResult {
  timeMs: number;
  steps: number;
  windowMoves: number;
}
