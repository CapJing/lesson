import type { LevelConfig } from '../core/types';
import type { MenuState, ResultSnapshot } from './ipc';

export interface WebLevel extends LevelConfig {
  sortOrder: number;
}

export interface WebBootstrap {
  menu: MenuState;
  levels: WebLevel[];
}

export interface WebCompleteRequest {
  levelSlug: string;
  timeMs: number;
  steps: number;
  windowMoves: number;
  deaths: number;
  usedUndo: boolean;
}

export interface WebCompleteResponse {
  result: ResultSnapshot;
  menu: MenuState;
}
