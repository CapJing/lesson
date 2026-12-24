import {
  ACTOR_HEIGHT,
  ACTOR_WIDTH,
  EPSILON,
  PHYSICS,
} from './constants';
import { overlaps } from './geometry';
import type {
  ActorInput,
  Door,
  DoorConnection,
  GameEvent,
  LevelConfig,
  LevelState,
  RoomConfig,
  StepResult,
} from './types';

export function getRoom(level: LevelConfig, roomId: string): RoomConfig {
  const room = level.rooms.find((r) => r.id === roomId);
  if (!room) {
    throw new Error(`关卡 ${level.slug} 中不存在房间 ${roomId}`);
  }
  return room;
}

export function cloneLevelState(state: LevelState): LevelState {
  return {
    actor: { ...state.actor },
    collectedKeys: [...state.collectedKeys],
    pressedButtons: [...state.pressedButtons],
    openDoorIds: [...state.openDoorIds],
    status: state.status,
    timeMs: state.timeMs,
    steps: state.steps,
    deaths: state.deaths,
  };
}

export function createInitialState(level: LevelConfig): LevelState {
  const startRoom = getRoom(level, level.startRoomId);
  return {
    actor: {
      roomId: startRoom.id,
      x: level.spawn.x,
      y: level.spawn.y,
      vx: 0,
      vy: 0,
      width: ACTOR_WIDTH,
      height: ACTOR_HEIGHT,
      onGround: false,
      facing: 'right',
    },
    collectedKeys: [],
    pressedButtons: [],
    openDoorIds: [],
    status: 'playing',
    timeMs: 0,
    steps: 0,
    deaths: 0,
  };
}

export function allKeyIds(level: LevelConfig): string[] {
  return level.rooms.flatMap((room) => room.keys.map((k) => k.id));
}

export function allKeysCollected(level: LevelConfig, state: LevelState): boolean {
  return allKeyIds(level).every((id) => state.collectedKeys.includes(id));
}

export function isDoorPassable(door: Door, state: LevelState): boolean {
  return !door.locked || state.openDoorIds.includes(door.id);
}

export function respawnState(level: LevelConfig, state: LevelState): void {
  state.actor = {
    roomId: level.startRoomId,
    x: level.spawn.x,
    y: level.spawn.y,
    vx: 0,
    vy: 0,
    width: ACTOR_WIDTH,
    height: ACTOR_HEIGHT,
    onGround: false,
    facing: 'right',
  };
  state.collectedKeys = [];
  state.pressedButtons = [];
  state.openDoorIds = [];
  state.status = 'playing';
  state.deaths += 1;
}

function tryCrossRoom(
  level: LevelConfig,
  state: LevelState,
  side: 'left' | 'right',
  connections: DoorConnection[],
): GameEvent[] | null {
  const actor = state.actor;
  const room = getRoom(level, actor.roomId);
  const door = room.doors.find(
    (d) =>
      d.side === side &&
      actor.y >= d.y - 0.5 &&
      actor.y + actor.height <= d.y + d.height + 0.5,
  );
  if (!door) return null;
  if (!isDoorPassable(door, state)) return null;

  const connection = connections.find(
    (c) => c.from.roomId === room.id && c.from.doorId === door.id,
  );
  if (!connection) return null;

  const targetRoom = getRoom(level, connection.to.roomId);
  const targetDoor = targetRoom.doors.find(
    (d) => d.id === connection.to.doorId,
  );
  if (!targetDoor || !isDoorPassable(targetDoor, state)) return null;

  const mappedY = actor.y + connection.fromWindowY - connection.toWindowY;
  const clampedY = Math.min(
    Math.max(mappedY, 0),
    Math.max(0, targetRoom.height - actor.height),
  );

  actor.y = clampedY;
  actor.roomId = targetRoom.id;
  actor.x = side === 'right' ? 1 : targetRoom.width - actor.width - 1;
  // 从门洞进入另一房间时，若脚底只陷入平台顶部一点，直接落到平台上
  for (const platform of targetRoom.platforms) {
    if (!overlaps(actor, platform)) continue;
    const penetration = actor.y + actor.height - platform.y;
    if (penetration > 0 && penetration <= 14) {
      actor.y = platform.y - actor.height;
      actor.vy = 0;
      actor.onGround = true;
      break;
    }
  }
  state.steps += 1;
  return [{ type: 'door-cross', roomId: targetRoom.id, id: door.id }];
}

/**
 * 推进一个固定步长的游戏逻辑。
 * 纯函数：不修改传入 state，不读取系统时间 / 随机数，可重复测试。
 */
export function stepLevel(
  level: LevelConfig,
  state: LevelState,
  input: ActorInput,
  dtSeconds: number,
  connections: DoorConnection[],
): StepResult {
  const next = cloneLevelState(state);
  const events: GameEvent[] = [];
  if (next.status === 'completed') {
    return { state: next, events };
  }

  next.timeMs += dtSeconds * 1000;
  const actor = next.actor;
  let room = getRoom(level, actor.roomId);

  if (input.move < 0) actor.facing = 'left';
  else if (input.move > 0) actor.facing = 'right';

  if (input.jumpPressed && actor.onGround) {
    actor.vy = -PHYSICS.JUMP_SPEED;
    actor.onGround = false;
    next.steps += 1;
    events.push({ type: 'jump', roomId: actor.roomId });
  }

  actor.vy = Math.min(
    actor.vy + PHYSICS.GRAVITY * dtSeconds,
    PHYSICS.MAX_FALL_SPEED,
  );

  // 水平移动与平台碰撞
  const vx = input.move * PHYSICS.WALK_SPEED;
  actor.x += vx * dtSeconds;
  for (const platform of room.platforms) {
    if (!overlaps(actor, platform)) continue;
    if (vx > 0) {
      actor.x = platform.x - actor.width;
    } else if (vx < 0) {
      actor.x = platform.x + platform.width;
    } else {
      const actorCenter = actor.x + actor.width / 2;
      const platformCenter = platform.x + platform.width / 2;
      actor.x =
        actorCenter < platformCenter
          ? platform.x - actor.width
          : platform.x + platform.width;
    }
  }

  // 房间左右边界：只有对齐且可通行的门才能跨窗
  if (actor.x < 0) {
    const crossed = tryCrossRoom(level, next, 'left', connections);
    if (crossed) {
      events.push(...crossed);
      room = getRoom(level, actor.roomId);
    } else {
      actor.x = 0;
    }
  } else if (actor.x + actor.width > room.width) {
    const crossed = tryCrossRoom(level, next, 'right', connections);
    if (crossed) {
      events.push(...crossed);
      room = getRoom(level, actor.roomId);
    } else {
      actor.x = room.width - actor.width;
    }
  }

  // 垂直移动与平台碰撞
  actor.y += actor.vy * dtSeconds;
  actor.onGround = false;
  for (const platform of room.platforms) {
    if (!overlaps(actor, platform)) continue;
    if (actor.vy >= 0) {
      actor.y = platform.y - actor.height;
      actor.vy = 0;
      actor.onGround = true;
    } else {
      actor.y = platform.y + platform.height;
      actor.vy = 0;
    }
  }

  if (actor.y < 0) {
    actor.y = 0;
    if (actor.vy < 0) actor.vy = 0;
  }

  // 掉出房间底部
  if (actor.y > room.height + 80) {
    respawnState(level, next);
    events.push({ type: 'died', roomId: level.startRoomId });
    return { state: next, events };
  }

  // 尖刺伤害：重置角色、钥匙与机关
  const hitSpike = room.spikes.some((spike) => overlaps(actor, spike));
  if (hitSpike) {
    respawnState(level, next);
    events.push({ type: 'died', roomId: level.startRoomId });
    return { state: next, events };
  }

  // 收集钥匙
  for (const key of room.keys) {
    if (next.collectedKeys.includes(key.id)) continue;
    if (!overlaps(actor, key)) continue;
    next.collectedKeys.push(key.id);
    events.push({ type: 'key', roomId: room.id, id: key.id });
  }

  // 触发按钮，打开关联门
  for (const button of room.buttons) {
    if (!overlaps(actor, button)) continue;
    if (!next.pressedButtons.includes(button.id)) {
      next.pressedButtons.push(button.id);
      events.push({ type: 'button', roomId: room.id, id: button.id });
    }
    if (!next.openDoorIds.includes(button.targetDoorId)) {
      next.openDoorIds.push(button.targetDoorId);
    }
  }

  // 出口判定
  if (
    room.exit &&
    overlaps(actor, room.exit) &&
    allKeysCollected(level, next)
  ) {
    next.status = 'completed';
    events.push({ type: 'completed', roomId: room.id });
  }

  return { state: next, events };
}

/** 判断角色是否已在某扇门允许的垂直范围内。 */
export function actorFitsDoor(actorY: number, actorHeight: number, door: Door): boolean {
  return (
    actorY >= door.y - EPSILON &&
    actorY + actorHeight <= door.y + door.height + EPSILON
  );
}
