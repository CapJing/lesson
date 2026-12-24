import type { QuizQuestion } from '../core/quiz';
import type { LevelConfig } from '../core/types';
import type { MenuState, ResultSnapshot } from './ipc';

export interface WebLevel extends LevelConfig {
  sortOrder: number;
}

export interface WebBootstrap {
  menu: MenuState;
  levels: WebLevel[];
  questions: QuizQuestion[];
}

export interface WebCompleteRequest {
  levelSlug: string;
  timeMs: number;
  steps: number;
  windowMoves: number;
  deaths: number;
  usedUndo: boolean;
  quizFirstTry?: boolean;
  quizAttempt?: number;
  quizCategory?: string;
  quizDurationMs?: number;
}

export interface WebCompleteResponse {
  result: ResultSnapshot;
  menu: MenuState;
}
