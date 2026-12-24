import { cloneLevelState } from './level';
import type { LevelState } from './types';

/** 生成可独立保存的关卡状态快照（用于撤销）。 */
export function createSnapshot(state: LevelState): LevelState {
  return cloneLevelState(state);
}

/** 从快照恢复出新的状态对象，避免共享引用。 */
export function restoreSnapshot(snapshot: LevelState): LevelState {
  return cloneLevelState(snapshot);
}
