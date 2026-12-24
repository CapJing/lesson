import {
  DEFAULT_ALIGNMENT_TOLERANCE,
  DEFAULT_SNAP_THRESHOLD,
} from './constants';
import type {
  Door,
  DoorConnection,
  LevelConfig,
  Rect,
  RoomConfig,
  SnapSuggestion,
  WindowState,
} from './types';

/** 由关卡的初始窗口相对坐标与运行起点，生成带房间尺寸的窗口矩形。 */
export function materializeWindows(
  level: LevelConfig,
  originX = 0,
  originY = 0,
): WindowState[] {
  return level.initialWindows.map((placement) => {
    const room = level.rooms.find((r) => r.id === placement.roomId);
    if (!room) {
      throw new Error(`窗口引用了不存在的房间: ${placement.roomId}`);
    }
    return {
      roomId: placement.roomId,
      x: originX + placement.x,
      y: originY + placement.y,
      width: room.width,
      height: room.height,
    };
  });
}

export function cloneWindows(windows: WindowState[]): WindowState[] {
  return windows.map((w) => ({ ...w }));
}

function doorsOfSide(room: RoomConfig, side: Door['side']): Door[] {
  return room.doors.filter((d) => d.side === side);
}

interface CandidatePair {
  roomA: RoomConfig;
  doorA: Door;
  winA: WindowState;
  roomB: RoomConfig;
  doorB: Door;
  winB: WindowState;
  dx: number;
  dy: number;
  distance: number;
}

/**
 * 计算当前窗口布局下所有已对齐的门洞连接。
 * 规则：A 的右门与 B 的左门，窗口横向边缘差不超过 tolerance，
 * 门洞顶端的全局 y 差不超过 tolerance。
 */
export function computeConnections(
  level: LevelConfig,
  windows: WindowState[],
  tolerance = level.tolerance ?? DEFAULT_ALIGNMENT_TOLERANCE,
): DoorConnection[] {
  const winByRoom = new Map(windows.map((w) => [w.roomId, w]));
  const candidates: CandidatePair[] = [];

  for (const roomA of level.rooms) {
    const winA = winByRoom.get(roomA.id);
    if (!winA) continue;
    for (const doorA of doorsOfSide(roomA, 'right')) {
      for (const roomB of level.rooms) {
        if (roomB.id === roomA.id) continue;
        const winB = winByRoom.get(roomB.id);
        if (!winB) continue;
        for (const doorB of doorsOfSide(roomB, 'left')) {
          const dx = Math.abs(winA.x + winA.width - winB.x);
          const dy = Math.abs(winA.y + doorA.y - (winB.y + doorB.y));
          if (dx <= tolerance + 1e-6 && dy <= tolerance + 1e-6) {
            candidates.push({
              roomA,
              doorA,
              winA,
              roomB,
              doorB,
              winB,
              dx,
              dy,
              distance: Math.hypot(dx, dy),
            });
          }
        }
      }
    }
  }

  candidates.sort((a, b) => a.distance - b.distance);

  const usedDoors = new Set<string>();
  const result: DoorConnection[] = [];
  for (const item of candidates) {
    const keyA = `${item.roomA.id}:${item.doorA.id}`;
    const keyB = `${item.roomB.id}:${item.doorB.id}`;
    if (usedDoors.has(keyA) || usedDoors.has(keyB)) continue;
    usedDoors.add(keyA);
    usedDoors.add(keyB);
    result.push({
      from: { roomId: item.roomA.id, doorId: item.doorA.id },
      to: { roomId: item.roomB.id, doorId: item.doorB.id },
      fromWindowY: item.winA.y,
      toWindowY: item.winB.y,
    });
    result.push({
      from: { roomId: item.roomB.id, doorId: item.doorB.id },
      to: { roomId: item.roomA.id, doorId: item.doorA.id },
      fromWindowY: item.winB.y,
      toWindowY: item.winA.y,
    });
  }
  return result;
}

/**
 * 拖动某个房间窗口后，寻找阈值范围内最近的精确对齐位置，用于磁吸。
 * 返回目标坐标与位移；找不到返回 null。
 */
export function findSnapSuggestion(
  level: LevelConfig,
  windows: WindowState[],
  movingRoomId: string,
  threshold = level.tolerance
    ? Math.max(level.tolerance * 3, DEFAULT_SNAP_THRESHOLD)
    : DEFAULT_SNAP_THRESHOLD,
): SnapSuggestion | null {
  const movingRoom = level.rooms.find((r) => r.id === movingRoomId);
  const movingWin = windows.find((w) => w.roomId === movingRoomId);
  if (!movingRoom || !movingWin) return null;

  let best: SnapSuggestion | null = null;

  for (const otherRoom of level.rooms) {
    if (otherRoom.id === movingRoomId) continue;
    const otherWin = windows.find((w) => w.roomId === otherRoom.id);
    if (!otherWin) continue;

    for (const movingDoor of movingRoom.doors) {
      for (const otherDoor of otherRoom.doors) {
        let targetX: number | null = null;
        // 拖动房间的右门 与 对方房间的左门
        if (movingDoor.side === 'right' && otherDoor.side === 'left') {
          targetX = otherWin.x - movingRoom.width;
        }
        // 拖动房间的左门 与 对方房间的右门
        if (movingDoor.side === 'left' && otherDoor.side === 'right') {
          targetX = otherWin.x + otherWin.width;
        }
        if (targetX === null) continue;

        const targetY = otherWin.y + otherDoor.y - movingDoor.y;
        const dx = targetX - movingWin.x;
        const dy = targetY - movingWin.y;
        const distance = Math.hypot(dx, dy);
        if (distance > threshold + 1e-6) continue;

        if (!best || distance < best.distance) {
          best = {
            roomId: movingRoomId,
            x: targetX,
            y: targetY,
            dx,
            dy,
            distance,
            alignedWith: {
              roomId: otherRoom.id,
              doorId: movingDoor.id,
              otherDoorId: otherDoor.id,
            },
          };
        }
      }
    }
  }

  return best;
}

export function findConnectionForDoor(
  connections: DoorConnection[],
  roomId: string,
  doorId: string,
): DoorConnection | undefined {
  return connections.find(
    (c) => c.from.roomId === roomId && c.from.doorId === doorId,
  );
}

function rectOfWindow(window: WindowState): Rect {
  return { x: window.x, y: window.y, width: window.width, height: window.height };
}

export function windowRect(window: WindowState): Rect {
  return rectOfWindow(window);
}
