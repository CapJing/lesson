import type { GameApi } from '../shared/ipc';

declare global {
  interface Window {
    outOfWindow: GameApi;
  }
}

export {};
