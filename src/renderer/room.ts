import './room.css';
import { ROOM_HEIGHT, ROOM_WIDTH } from '../core/constants';
import type { RoomConfig } from '../core/types';
import { t } from '../shared/i18n';
import type {
  GameApi,
  GameSnapshot,
  ResultSnapshot,
  RoomAction,
} from '../shared/ipc';
import { PALETTES } from './palettes';
import { RoomFx } from './room-fx';
import { drawRoom } from './room-renderer';

const api: GameApi = window.outOfWindow;
const roomId = new URLSearchParams(window.location.search).get('roomId') ?? '';

let snapshot: GameSnapshot | null = null;
let room: RoomConfig | null = null;
let knownKeyIds: string[] = [];
let lastDeaths = 0;
let overlayKey: string | null = null;
let toastTimer: number | undefined;
let hintTimer: number | undefined;
let hintAutoTimer: number | undefined;
let flashTimer: number | undefined;
let shakeTimer: number | undefined;
let lastFrameTime = 0;
const fx = new RoomFx();

const byId = <T extends HTMLElement>(id: string): T =>
  document.getElementById(id) as T;

const canvas = byId<HTMLCanvasElement>('room-canvas');
const context = canvas.getContext('2d');

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function tr(key: string, vars?: Record<string, string | number>): string {
  return t(snapshot?.language ?? 'zh-CN', key, vars);
}

function formatClock(ms: number): string {
  const total = Math.floor(ms / 100) / 10;
  const minutes = Math.floor(total / 60);
  const seconds = (total - minutes * 60).toFixed(1).padStart(4, '0');
  return `${String(minutes).padStart(2, '0')}:${seconds}`;
}

function formatSeconds(ms: number): string {
  return `${(ms / 1000).toFixed(1)}s`;
}

function showToast(message: string): void {
  const node = byId('room-toast');
  node.textContent = message;
  node.classList.remove('hidden');
  if (toastTimer !== undefined) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => node.classList.add('hidden'), 1800);
}

function setupCanvas(): void {
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(ROOM_WIDTH * dpr);
  canvas.height = Math.round(ROOM_HEIGHT * dpr);
  if (context) {
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
}

const ACHIEVEMENT_TITLE_KEYS: Record<string, string> = {
  'first-clear': 'achievement.firstClear.title',
  'no-undo': 'achievement.noUndo.title',
  'quick-clear': 'achievement.quickClear.title',
  'window-master': 'achievement.windowMaster.title',
  'all-clear': 'achievement.allClear.title',
};

function buildResultCard(
  current: GameSnapshot,
  result: ResultSnapshot,
): HTMLElement {
  const card = el('div', 'result-card');
  const kickerText = result.isDaily
    ? `${tr('room.levelOf', { i: current.levelIndex, n: current.levelCount })} · ${tr('room.dailyBadge')}`
    : tr('room.levelOf', { i: current.levelIndex, n: current.levelCount });
  card.append(el('div', 'result-kicker', kickerText));

  const titleRow = el('div', 'result-title-row');
  titleRow.append(
    el(
      'div',
      'result-title',
      tr(result.isDaily ? 'room.result.titleDaily' : 'room.result.title'),
    ),
    el('div', 'result-level', tr(result.titleKey)),
  );
  card.append(titleRow);

  const stats = el('div', 'result-stats');
  const statItems: Array<[string, string]> = [
    [tr('room.result.time'), formatSeconds(result.timeMs)],
    [tr('room.result.steps'), String(result.steps)],
    [tr('room.result.windowMoves'), String(result.windowMoves)],
    [tr('room.result.deaths'), String(result.deaths)],
  ];
  for (const [label, value] of statItems) {
    const stat = el('div', 'result-stat');
    stat.append(
      el('div', 'result-stat-label', label),
      el('div', 'result-stat-value', value),
    );
    stats.append(stat);
  }
  card.append(stats);

  const tags = el('div', 'result-tags');
  if (result.isNewBestTime) {
    tags.append(el('div', 'result-tag record', `★ ${tr('menu.bestTime')}`));
  }
  if (result.isNewBestSteps) {
    tags.append(el('div', 'result-tag record', `★ ${tr('menu.bestSteps')}`));
  }
  if (result.isNewBestWindowMoves) {
    tags.append(el('div', 'result-tag record', `★ ${tr('room.result.windowMoves')}`));
  }
  for (const code of result.newAchievements) {
    const titleKey = ACHIEVEMENT_TITLE_KEYS[code];
    const name = titleKey ? tr(titleKey) : code;
    tags.append(
      el(
        'div',
        'result-tag achievement',
        `✦ ${tr('room.result.achievement', { name })}`,
      ),
    );
  }
  if (result.usedUndo) {
    tags.append(el('div', 'result-tag', tr('room.result.undoUsed')));
  }
  if (tags.childElementCount > 0) card.append(tags);

  const actions = el('div', 'result-actions');
  if (result.hasNext) {
    const next = el('button', 'result-btn primary', tr('room.result.next'));
    next.type = 'button';
    next.dataset.roomAction = 'next';
    actions.append(next);
  }
  const retry = el('button', 'result-btn secondary', tr('room.result.retry'));
  retry.type = 'button';
  retry.dataset.roomAction = 'retry';
  const menu = el(
    'button',
    result.hasNext ? 'result-btn secondary' : 'result-btn primary',
    tr('room.result.toMenu'),
  );
  menu.type = 'button';
  menu.dataset.roomAction = 'menu';
  actions.append(retry, menu);
  card.append(actions);
  return card;
}

function renderOverlay(current: GameSnapshot): void {
  const overlay = byId('result-overlay');
  const result = current.result;
  if (!result) {
    if (overlayKey !== null) {
      overlayKey = null;
      overlay.classList.add('hidden');
      overlay.replaceChildren();
    }
    return;
  }
  const key = [
    result.levelSlug,
    result.timeMs,
    result.steps,
    result.windowMoves,
    result.deaths,
    result.isNewBestTime ? '1' : '0',
    result.isNewBestSteps ? '1' : '0',
    result.isNewBestWindowMoves ? '1' : '0',
    result.newAchievements.join(','),
    result.hasNext ? '1' : '0',
    result.usedUndo ? '1' : '0',
  ].join('|');
  if (key === overlayKey) return;
  overlayKey = key;
  overlay.replaceChildren(buildResultCard(current, result));
  overlay.classList.remove('hidden');
  hideHint();
}

function triggerFlash(): void {
  const flash = byId('room-flash');
  if (flashTimer !== undefined) window.clearTimeout(flashTimer);
  flash.classList.remove('active');
  window.requestAnimationFrame(() => flash.classList.add('active'));
  flashTimer = window.setTimeout(() => flash.classList.remove('active'), 460);
}

function triggerShake(): void {
  const stage = byId('stage');
  if (shakeTimer !== undefined) window.clearTimeout(shakeTimer);
  stage.classList.remove('shake');
  window.requestAnimationFrame(() => stage.classList.add('shake'));
  shakeTimer = window.setTimeout(() => stage.classList.remove('shake'), 360);
}

function fillHint(): void {
  if (!snapshot) return;
  byId('hint-text').textContent = tr(`level.${snapshot.levelIndex}.hint`);
  const keys = [tr('room.hint.move'), tr('room.hint.jump')];
  if (snapshot.roomOrder.length > 1) keys.push(tr('room.hint.drag'));
  byId('hint-keys').textContent = keys.join('  ·  ');
}

function showHint(autoHide: boolean): void {
  if (!snapshot) return;
  const banner = byId('hint-banner');
  fillHint();
  banner.classList.remove('hidden');
  if (hintTimer !== undefined) window.clearTimeout(hintTimer);
  if (hintAutoTimer !== undefined) window.clearTimeout(hintAutoTimer);
  if (autoHide) {
    hintAutoTimer = window.setTimeout(() => {
      banner.classList.add('hidden');
      hintAutoTimer = undefined;
    }, 7000);
  }
}

function hideHint(): void {
  byId('hint-banner').classList.add('hidden');
  if (hintTimer !== undefined) {
    window.clearTimeout(hintTimer);
    hintTimer = undefined;
  }
  if (hintAutoTimer !== undefined) {
    window.clearTimeout(hintAutoTimer);
    hintAutoTimer = undefined;
  }
}

function toggleHint(): void {
  const banner = byId('hint-banner');
  if (banner.classList.contains('hidden')) showHint(false);
  else hideHint();
}

function hasConnection(
  connections: GameSnapshot['connections'],
  target: GameSnapshot['connections'][number],
): boolean {
  return connections.some(
    (c) =>
      c.from.roomId === target.from.roomId &&
      c.from.doorId === target.from.doorId &&
      c.to.roomId === target.to.roomId &&
      c.to.doorId === target.to.doorId,
  );
}

function triggerEffects(prev: GameSnapshot, next: GameSnapshot): void {
  if (!room) return;
  if (prev.levelSlug !== next.levelSlug) return;
  const palette = PALETTES[next.theme] ?? PALETTES.midnight;

  for (const key of room.keys) {
    if (
      !prev.collectedKeys.includes(key.id) &&
      next.collectedKeys.includes(key.id)
    ) {
      const cx = key.x + key.width / 2;
      const cy = key.y + key.height / 2;
      fx.burst(cx, cy, palette.key, {
        count: 18,
        colors: [palette.key, '#ffffff', palette.exit],
        speedMin: 26,
        speedMax: 105,
        gravity: 55,
        size: 2.2,
        shape: 'star',
      });
      fx.ring(cx, cy, palette.key, 28, 0.5);
    }
  }

  for (const button of room.buttons) {
    if (
      !prev.pressedButtons.includes(button.id) &&
      next.pressedButtons.includes(button.id)
    ) {
      const cx = button.x + button.width / 2;
      const cy = button.y + button.height / 2;
      fx.ring(cx, cy, palette.buttonActive, 24, 0.48);
      fx.burst(cx, cy, palette.buttonActive, {
        count: 10,
        colors: [palette.buttonActive, '#ffffff'],
        speedMin: 18,
        speedMax: 64,
        gravity: 20,
        size: 1.7,
        shape: 'dot',
      });
    }
  }

  for (const door of room.doors) {
    if (
      door.locked &&
      !prev.openDoorIds.includes(door.id) &&
      next.openDoorIds.includes(door.id)
    ) {
      const cx = door.side === 'left' ? 8 : room.width - 8;
      const cy = door.y + door.height / 2;
      fx.ring(cx, cy, palette.doorConnected, 36, 0.62);
      fx.burst(cx, cy, palette.doorConnected, {
        count: 16,
        colors: [palette.doorConnected, '#ffffff'],
        speedMin: 24,
        speedMax: 82,
        gravity: 10,
        size: 1.9,
        shape: 'spark',
      });
    }
  }

  for (const connection of next.connections) {
    if (hasConnection(prev.connections, connection)) continue;
    const localDoor =
      connection.from.roomId === roomId
        ? room.doors.find((door) => door.id === connection.from.doorId)
        : connection.to.roomId === roomId
          ? room.doors.find((door) => door.id === connection.to.doorId)
          : undefined;
    if (!localDoor) continue;
    const cx = localDoor.side === 'left' ? 9 : room.width - 9;
    const cy = localDoor.y + localDoor.height / 2;
    fx.ring(cx, cy, palette.doorConnected, 34, 0.6);
    fx.burst(cx, cy, palette.doorConnected, {
      count: 14,
      colors: [palette.doorConnected, '#ffffff'],
      speedMin: 20,
      speedMax: 74,
      gravity: 0,
      size: 1.7,
      shape: 'spark',
    });
  }

  if (
    prev.actor.onGround &&
    !next.actor.onGround &&
    next.actor.vy < 0 &&
    next.actor.roomId === roomId
  ) {
    const cx = next.actor.x + next.actor.width / 2;
    const footY = next.actor.y + next.actor.height;
    fx.ring(cx, footY, palette.platformTop, 16, 0.3);
    fx.burst(cx, footY, palette.platformTop, {
      count: 5,
      colors: [palette.platformTop],
      speedMin: 12,
      speedMax: 36,
      gravity: 45,
      size: 1.4,
      shape: 'dot',
    });
  }

  if (next.deaths > prev.deaths) {
    triggerFlash();
    triggerShake();
    const source =
      prev.actor.roomId === roomId ? prev.actor : next.actor;
    if (source.roomId === roomId) {
      const cx = source.x + source.width / 2;
      const cy = source.y + source.height / 2;
      fx.burst(cx, cy, palette.spike, {
        count: 20,
        colors: [palette.spike, '#ffffff'],
        speedMin: 28,
        speedMax: 96,
        gravity: 130,
        size: 2,
        shape: 'star',
      });
      fx.ring(cx, cy, palette.spike, 30, 0.5);
    }
  }

  if (
    knownKeyIds.length > 0 &&
    prev.collectedKeys.length < knownKeyIds.length &&
    next.collectedKeys.length === knownKeyIds.length &&
    room.exit
  ) {
    const cx = room.exit.x + room.exit.width / 2;
    const cy = room.exit.y + room.exit.height / 2;
    fx.ring(cx, cy, palette.exit, 40, 0.7);
  }

  if (prev.status !== 'completed' && next.status === 'completed') {
    hideHint();
    fx.confetti(room.width, room.height, [
      palette.key,
      palette.doorConnected,
      palette.exit,
      palette.frame,
      palette.actorAccent,
    ]);
    if (room.exit) {
      fx.ring(
        room.exit.x + room.exit.width / 2,
        room.exit.y + room.exit.height / 2,
        palette.exit,
        44,
        0.75,
      );
    }
  }
}

function updateUi(): void {
  if (!snapshot) return;
  document.documentElement.dataset.theme = snapshot.theme;
  document.documentElement.lang = snapshot.language;

  const title = byId('header-title');
  const badge = byId('header-badge');
  const stats = byId('header-stats');
  const dragZone = document.querySelector<HTMLElement>('.drag-zone');
  if (dragZone) dragZone.title = tr('room.dragHint');

  const levelTitle = tr(snapshot.titleKey);
  title.textContent = `${tr('room.levelOf', { i: snapshot.levelIndex, n: snapshot.levelCount })} · ${levelTitle}`;
  document.title = levelTitle;

  const connectedHere = snapshot.connections.some(
    (c) =>
      (c.from.roomId === roomId) || (c.to.roomId === roomId),
  );
  badge.textContent = connectedHere ? tr('room.connected') : '';
  badge.classList.toggle('hidden', !connectedHere);

  const collected = snapshot.collectedKeys.length;
  const parts = [
    formatClock(snapshot.timeMs),
    `${tr('room.steps')} ${snapshot.steps}`,
    `${tr('room.moves')} ${snapshot.windowMoves}`,
  ];
  if (knownKeyIds.length > 0) {
    parts.push(`${tr('room.keys')} ${collected}/${knownKeyIds.length}`);
  }
  stats.textContent = parts.join(' · ');

  const undoBtn = byId<HTMLButtonElement>('btn-undo');
  undoBtn.disabled = !(snapshot.canUndo && snapshot.status === 'playing');
  undoBtn.title = tr('room.undo');
  byId('btn-hint').title = tr('room.hint.toggle');
  byId('btn-restart').title = tr('room.restart');
  byId('btn-menu').title = tr('room.menu');

  if (snapshot.deaths > lastDeaths) {
    lastDeaths = snapshot.deaths;
    showToast(tr('room.death'));
  } else {
    lastDeaths = snapshot.deaths;
  }
  renderOverlay(snapshot);
}

function sendAction(action: RoomAction): void {
  api.sendRoomAction(action);
}

function bindControls(): void {
  byId('btn-hint').addEventListener('click', () => {
    toggleHint();
  });
  byId('btn-undo').addEventListener('click', () => {
    sendAction({ type: 'undo' });
  });
  byId('btn-restart').addEventListener('click', () => {
    sendAction({ type: 'restart' });
  });
  byId('btn-menu').addEventListener('click', () => {
    sendAction({ type: 'menu' });
  });
  byId('result-overlay').addEventListener('click', (event) => {
    const target = (event.target as HTMLElement).closest<HTMLElement>(
      '[data-room-action]',
    );
    const action = target?.dataset.roomAction;
    if (action === 'next' || action === 'retry' || action === 'menu') {
      sendAction({ type: action });
    }
  });

  window.addEventListener('keydown', (event) => {
    switch (event.code) {
      case 'ArrowLeft':
      case 'KeyA':
        event.preventDefault();
        sendAction({ type: 'key', key: 'left', down: true });
        break;
      case 'ArrowRight':
      case 'KeyD':
        event.preventDefault();
        sendAction({ type: 'key', key: 'right', down: true });
        break;
      case 'Space':
      case 'ArrowUp':
      case 'KeyW':
        event.preventDefault();
        if (!event.repeat) {
          sendAction({ type: 'key', key: 'jump', down: true });
        }
        break;
      case 'KeyR':
        if (!event.repeat) {
          event.preventDefault();
          sendAction({ type: 'restart' });
        }
        break;
      case 'KeyH':
        if (!event.repeat) {
          event.preventDefault();
          toggleHint();
        }
        break;
      case 'KeyZ':
        if ((event.ctrlKey || event.metaKey) && !event.repeat) {
          event.preventDefault();
          sendAction({ type: 'undo' });
        }
        break;
      case 'Escape':
        if (!event.repeat) sendAction({ type: 'menu' });
        break;
      case 'Enter':
        if (!event.repeat && snapshot?.result) {
          event.preventDefault();
          sendAction({
            type: snapshot.result.hasNext ? 'next' : 'menu',
          });
        }
        break;
      default:
        break;
    }
  });

  window.addEventListener('keyup', (event) => {
    if (event.code === 'ArrowLeft' || event.code === 'KeyA') {
      sendAction({ type: 'key', key: 'left', down: false });
    } else if (event.code === 'ArrowRight' || event.code === 'KeyD') {
      sendAction({ type: 'key', key: 'right', down: false });
    } else if (
      event.code === 'Space' ||
      event.code === 'ArrowUp' ||
      event.code === 'KeyW'
    ) {
      sendAction({ type: 'key', key: 'jump', down: false });
    }
  });

  window.addEventListener('blur', () => {
    sendAction({ type: 'key', key: 'left', down: false });
    sendAction({ type: 'key', key: 'right', down: false });
  });
}

function frame(now: number): void {
  if (document.hidden) {
    lastFrameTime = 0;
    window.requestAnimationFrame(frame);
    return;
  }
  const dt = lastFrameTime === 0 ? 0 : (now - lastFrameTime) / 1000;
  lastFrameTime = now;
  fx.update(dt);
  if (context && room && snapshot) {
    const palette = PALETTES[snapshot.theme] ?? PALETTES.midnight;
    const keysDone = knownKeyIds.every((id) =>
      snapshot!.collectedKeys.includes(id),
    );
    drawRoom(context, {
      room,
      snapshot,
      palette,
      time: now,
      keysDone,
    });
    fx.draw(context);
  }
  window.requestAnimationFrame(frame);
}

async function main(): Promise<void> {
  setupCanvas();
  bindControls();
  api.onGameSnapshot((next) => {
    const prev = snapshot;
    snapshot = next;
    updateUi();
    if (prev && room) triggerEffects(prev, next);
  });
  try {
    const payload = await api.roomReady(roomId);
    if (!payload) {
      showToast('Room not ready');
      return;
    }
    snapshot = payload.snapshot;
    room = payload.level.rooms.find((item) => item.id === roomId) ?? null;
    knownKeyIds = payload.level.rooms.flatMap((item) =>
      item.keys.map((key) => key.id),
    );
    lastDeaths = payload.snapshot.deaths;
    lastFrameTime = performance.now();
    updateUi();
    showHint(true);
    window.requestAnimationFrame(frame);
  } catch (error) {
    showToast(error instanceof Error ? error.message : String(error));
  }
}

void main();
