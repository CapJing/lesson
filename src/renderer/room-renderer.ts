import type { Door, Platform, RoomConfig } from '../core/types';
import type { GameSnapshot } from '../shared/ipc';
import type { RoomPalette } from './palettes';

export interface RoomRenderParams {
  room: RoomConfig;
  snapshot: GameSnapshot;
  palette: RoomPalette;
  time: number;
  keysDone: boolean;
}

function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function rand01(seed: number, index: number): number {
  let t = (seed + index * 0x6d2b79f5) >>> 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function parseHex(color: string): [number, number, number] | null {
  if (!color.startsWith('#')) return null;
  const hex = color.slice(1);
  const full =
    hex.length === 3
      ? hex
          .split('')
          .map((c) => c + c)
          .join('')
      : hex;
  if (full.length < 6) return null;
  return [
    parseInt(full.slice(0, 2), 16),
    parseInt(full.slice(2, 4), 16),
    parseInt(full.slice(4, 6), 16),
  ];
}

function withAlpha(color: string, alpha: number): string {
  const rgb = parseHex(color);
  if (!rgb) return color;
  const a = Math.max(0, Math.min(1, alpha));
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${a})`;
}

function shade(color: string, factor: number): string {
  const rgb = parseHex(color);
  if (!rgb) return color;
  const clamp = (value: number): number => Math.max(0, Math.min(255, Math.round(value)));
  return `rgb(${clamp(rgb[0] * factor)}, ${clamp(rgb[1] * factor)}, ${clamp(rgb[2] * factor)})`;
}

function isDarkColor(color: string): boolean {
  const rgb = parseHex(color);
  if (!rgb) return true;
  return (rgb[0] * 0.299 + rgb[1] * 0.587 + rgb[2] * 0.114) / 255 < 0.5;
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function archPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
): void {
  const radius = width / 2;
  ctx.beginPath();
  ctx.moveTo(x, y + height);
  ctx.lineTo(x, y + radius);
  ctx.arc(x + radius, y + radius, radius, Math.PI, 0);
  ctx.lineTo(x + width, y + height);
  ctx.closePath();
}

function drawStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outer: number,
  inner: number,
  points: number,
  rotation: number,
): void {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i += 1) {
    const radius = i % 2 === 0 ? outer : inner;
    const angle = (Math.PI * i) / points + rotation;
    const x = cx + Math.cos(angle) * radius;
    const y = cy + Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function drawCloud(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  color: string,
): void {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(cx, cy, 22 * scale, 7 * scale, 0, 0, Math.PI * 2);
  ctx.ellipse(cx - 12 * scale, cy + 2 * scale, 12 * scale, 5 * scale, 0, 0, Math.PI * 2);
  ctx.ellipse(cx + 14 * scale, cy + 1 * scale, 14 * scale, 5 * scale, 0, 0, Math.PI * 2);
  ctx.ellipse(cx + 2 * scale, cy - 5 * scale, 13 * scale, 7 * scale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawSkyline(
  ctx: CanvasRenderingContext2D,
  room: RoomConfig,
  palette: RoomPalette,
  seed: number,
  time: number,
  dark: boolean,
): void {
  const silhouette = withAlpha(palette.frame, dark ? 0.16 : 0.1);
  let x = -8;
  let index = 0;
  while (x < room.width + 12) {
    const width = 14 + Math.floor(rand01(seed, 600 + index) * 20);
    const height = 22 + Math.floor(rand01(seed, 700 + index) * 58);
    const top = room.height - 24 - height;
    ctx.fillStyle = silhouette;
    ctx.fillRect(x, top, width, height + 32);
    if (rand01(seed, 800 + index) > 0.45) {
      ctx.fillRect(x + width * 0.18, top - 4, width * 0.28, 4);
    }
    const columns = Math.max(1, Math.floor(width / 7));
    const rows = Math.max(1, Math.floor(height / 9));
    for (let row = 0; row < rows; row += 1) {
      for (let column = 0; column < columns; column += 1) {
        if (rand01(seed, 1200 + index * 37 + row * 7 + column) < 0.56) continue;
        const twinkle =
          0.55 + 0.45 * Math.sin(time / 900 + index * 1.7 + row * 0.9 + column * 1.3);
        ctx.fillStyle = withAlpha(palette.key, 0.32 * twinkle);
        ctx.fillRect(x + 4 + column * 7, top + 6 + row * 9, 2.2, 3);
      }
    }
    x += width + 2 + Math.floor(rand01(seed, 900 + index) * 4);
    index += 1;
  }
}

function drawHangingLights(
  ctx: CanvasRenderingContext2D,
  room: RoomConfig,
  palette: RoomPalette,
  seed: number,
  time: number,
): void {
  const count = 4;
  const usable = room.width - 52;
  const colors = [palette.key, palette.doorConnected, palette.exit, palette.key];
  for (let i = 0; i < count; i += 1) {
    const anchorX =
      26 + (usable * i) / (count - 1) + (rand01(seed, 1500 + i) - 0.5) * 12;
    const length = 10 + rand01(seed, 1520 + i) * 18;
    const sway = Math.sin(time / 680 + i * 1.35) * 2.4;
    const bulbX = anchorX + sway;
    const bulbY = length + 3;
    const color = colors[i % colors.length];

    ctx.save();
    ctx.strokeStyle = withAlpha(palette.frame, 0.28);
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(anchorX, 0);
    ctx.quadraticCurveTo(anchorX + sway * 0.4, length * 0.6, bulbX, bulbY);
    ctx.stroke();

    const glow = ctx.createRadialGradient(bulbX, bulbY + 1, 0.5, bulbX, bulbY + 1, 14);
    glow.addColorStop(0, withAlpha(color, 0.5));
    glow.addColorStop(1, withAlpha(color, 0));
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(bulbX, bulbY + 1, 14, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = withAlpha(palette.platform, 0.9);
    ctx.fillRect(bulbX - 1.5, bulbY - 3, 3, 2.2);
    ctx.shadowColor = color;
    ctx.shadowBlur = 6;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(bulbX, bulbY + 0.5, 2.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.arc(bulbX - 0.7, bulbY - 0.3, 0.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawBackground(
  ctx: CanvasRenderingContext2D,
  room: RoomConfig,
  palette: RoomPalette,
  time: number,
): void {
  const { width, height } = room;
  const seed = hashString(room.id);
  const dark = isDarkColor(palette.bgTop);

  const base = ctx.createLinearGradient(0, 0, 0, height);
  base.addColorStop(0, palette.bgTop);
  base.addColorStop(0.58, shade(palette.bgTop, 0.86));
  base.addColorStop(1, palette.bgBottom);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, width, height);

  // 右上角的柔光与远处月亮
  const ambient = ctx.createRadialGradient(
    width * 0.78,
    height * 0.2,
    4,
    width * 0.78,
    height * 0.2,
    width * 0.7,
  );
  ambient.addColorStop(0, withAlpha(palette.frame, dark ? 0.25 : 0.12));
  ambient.addColorStop(0.45, withAlpha(palette.exit, dark ? 0.08 : 0.04));
  ambient.addColorStop(1, withAlpha(palette.frame, 0));
  ctx.fillStyle = ambient;
  ctx.fillRect(0, 0, width, height);

  const moonX = 48 + rand01(seed, 11) * 70;
  const moonY = 44 + rand01(seed, 12) * 22;
  const moonR = 12 + rand01(seed, 13) * 4;
  const moonGlow = ctx.createRadialGradient(moonX, moonY, moonR * 0.4, moonX, moonY, moonR * 3.2);
  moonGlow.addColorStop(0, withAlpha(palette.key, dark ? 0.28 : 0.18));
  moonGlow.addColorStop(1, withAlpha(palette.key, 0));
  ctx.fillStyle = moonGlow;
  ctx.beginPath();
  ctx.arc(moonX, moonY, moonR * 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = withAlpha(palette.key, dark ? 0.2 : 0.16);
  ctx.beginPath();
  ctx.arc(moonX, moonY, moonR, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = withAlpha(palette.key, 0.25);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(moonX, moonY, moonR + 3.5, 0, Math.PI * 2);
  ctx.stroke();

  // 缓慢飘过的云
  for (let i = 0; i < 3; i += 1) {
    const speed = 0.004 + i * 0.0016;
    const span = width + 90;
    const cloudX = ((rand01(seed, 20 + i) * span + time * speed) % span) - 45;
    const cloudY = 68 + i * 21 + rand01(seed, 30 + i) * 8;
    drawCloud(
      ctx,
      cloudX,
      cloudY,
      0.85 + i * 0.22,
      withAlpha(palette.frame, dark ? 0.08 : 0.07),
    );
  }

  drawSkyline(ctx, room, palette, seed, time, dark);

  // 斜向光束
  ctx.save();
  const beamGradient = ctx.createLinearGradient(0, 0, width * 0.75, height * 0.75);
  beamGradient.addColorStop(0, withAlpha(palette.frame, dark ? 0.09 : 0.05));
  beamGradient.addColorStop(1, withAlpha(palette.frame, 0));
  ctx.fillStyle = beamGradient;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(width * 0.32, 0);
  ctx.lineTo(width * 0.62, height);
  ctx.lineTo(width * 0.22, height);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(width * 0.44, 0);
  ctx.lineTo(width * 0.58, 0);
  ctx.lineTo(width * 0.86, height);
  ctx.lineTo(width * 0.68, height);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // 细点阵网格
  ctx.fillStyle = palette.grid;
  for (let x = 20; x < width; x += 20) {
    for (let y = 20; y < height; y += 20) {
      ctx.fillRect(x - 0.5, y - 0.5, 1, 1);
    }
  }

  // 星点
  const starCount = 28;
  for (let i = 0; i < starCount; i += 1) {
    const x = rand01(seed, 3000 + i * 2) * width;
    const y = rand01(seed, 3001 + i * 2) * height * 0.7;
    const phase = time / 650 + i * 1.73;
    const twinkle = 0.3 + 0.7 * Math.pow(0.5 + 0.5 * Math.sin(phase), 2);
    const size = 0.5 + rand01(seed, 3100 + i) * 1.1;
    ctx.fillStyle = withAlpha(palette.key, (dark ? 0.55 : 0.35) * twinkle);
    ctx.beginPath();
    ctx.arc(x, y, size, 0, Math.PI * 2);
    ctx.fill();
    if (size > 1.25) {
      ctx.strokeStyle = withAlpha(palette.key, 0.25 * twinkle);
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.moveTo(x - size * 2.4, y);
      ctx.lineTo(x + size * 2.4, y);
      ctx.moveTo(x, y - size * 2.4);
      ctx.lineTo(x, y + size * 2.4);
      ctx.stroke();
    }
  }

  // 漂浮尘埃与萤火
  for (let i = 0; i < 12; i += 1) {
    const baseX = rand01(seed, 3300 + i) * width;
    const baseY = rand01(seed, 3400 + i) * height;
    const speed = 0.006 + rand01(seed, 3500 + i) * 0.012;
    const x = baseX + Math.sin(time / 1300 + i * 1.8) * 7;
    const y = ((baseY - time * speed) % height + height) % height;
    const color = i % 2 === 0 ? palette.doorConnected : palette.key;
    const alpha = 0.13 + 0.12 * (0.5 + 0.5 * Math.sin(time / 800 + i));
    ctx.fillStyle = withAlpha(color, alpha);
    ctx.beginPath();
    ctx.arc(x, y, 0.8 + rand01(seed, 3600 + i) * 0.9, 0, Math.PI * 2);
    ctx.fill();
  }

  drawHangingLights(ctx, room, palette, seed, time);

  // 暗角
  const vignette = ctx.createRadialGradient(
    width / 2,
    height * 0.48,
    height * 0.3,
    width / 2,
    height * 0.5,
    width * 0.72,
  );
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, dark ? 'rgba(2,5,14,0.5)' : 'rgba(90,62,30,0.16)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);

  // 顶部玻璃反光
  const shine = ctx.createLinearGradient(0, 0, 0, 46);
  shine.addColorStop(0, dark ? 'rgba(255,255,255,0.07)' : 'rgba(255,255,255,0.3)');
  shine.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = shine;
  ctx.fillRect(0, 0, width, 46);
}

function drawPlatform(
  ctx: CanvasRenderingContext2D,
  platform: Platform,
  palette: RoomPalette,
  dark: boolean,
  time: number,
): void {
  const { x, y, width, height } = platform;
  const seed = hashString(`${platform.x}-${platform.y}-${platform.width}`);

  ctx.save();
  ctx.fillStyle = palette.platformShadow;
  roundRectPath(ctx, x, y + 4, width, height, 6);
  ctx.fill();

  const body = ctx.createLinearGradient(0, y, 0, y + height);
  body.addColorStop(0, shade(palette.platform, 1.18));
  body.addColorStop(0.45, palette.platform);
  body.addColorStop(1, shade(palette.platform, 0.76));
  ctx.fillStyle = body;
  roundRectPath(ctx, x, y, width, height, 6);
  ctx.fill();

  // 砖缝与结构纹理
  ctx.save();
  roundRectPath(ctx, x, y, width, height, 6);
  ctx.clip();
  ctx.strokeStyle = palette.platformLine;
  ctx.lineWidth = 0.8;
  for (let rowY = y + 9; rowY < y + height; rowY += 9) {
    ctx.beginPath();
    ctx.moveTo(x, rowY + 0.5);
    ctx.lineTo(x + width, rowY + 0.5);
    ctx.stroke();
  }
  for (let row = 0; row * 9 + y + 9 < y + height + 9; row += 1) {
    const rowTop = y + 9 + row * 9;
    const offset = row % 2 === 0 ? 0 : 14;
    for (let columnX = x + 12 + offset; columnX < x + width; columnX += 28) {
      ctx.beginPath();
      ctx.moveTo(columnX + 0.5, rowTop);
      ctx.lineTo(columnX + 0.5, rowTop + 9);
      ctx.stroke();
    }
  }
  // 局部高光斑
  const sheen = ctx.createLinearGradient(x, y, x + width * 0.6, y + height);
  sheen.addColorStop(0, 'rgba(255,255,255,0.08)');
  sheen.addColorStop(0.5, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(x, y, width, height);
  ctx.restore();

  // 顶部发光边
  ctx.fillStyle = withAlpha(palette.platformTop, 0.95);
  roundRectPath(ctx, x + 1, y, Math.max(0, width - 2), 2.4, 1.2);
  ctx.fill();

  ctx.save();
  ctx.shadowColor = palette.platformTop;
  ctx.shadowBlur = dark ? 8 : 3;
  ctx.fillStyle = withAlpha(palette.platformTop, 0.38);
  ctx.fillRect(x + 5, y + 2.2, Math.max(0, width - 10), 1);
  ctx.restore();

  // 铆钉
  if (width >= 26) {
    ctx.fillStyle = withAlpha(palette.platformTop, 0.72);
    for (const rivetX of [x + 8, x + width - 8]) {
      ctx.beginPath();
      ctx.arc(rivetX, y + 6.5, 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 地面层的灯带与垂挂藤蔓
  if (platform.kind === 'ground' || y + height >= 232) {
    for (let lightX = x + 18; lightX < x + width - 8; lightX += 38) {
      const pulse = 0.45 + 0.4 * Math.sin(time / 520 + lightX * 0.09);
      ctx.fillStyle = withAlpha(palette.doorConnected, pulse * 0.7);
      ctx.beginPath();
      ctx.arc(lightX, y + 7, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }
    const vines = Math.min(4, Math.max(1, Math.floor(width / 70)));
    ctx.strokeStyle = withAlpha(palette.doorConnected, dark ? 0.45 : 0.35);
    ctx.lineWidth = 1;
    for (let i = 0; i < vines; i += 1) {
      const vineX = x + 16 + rand01(seed, 4000 + i) * Math.max(1, width - 32);
      const vineLength = 5 + rand01(seed, 4100 + i) * 8;
      ctx.beginPath();
      ctx.moveTo(vineX, y + height - 1);
      ctx.quadraticCurveTo(
        vineX + Math.sin(time / 900 + i) * 2,
        y + height + vineLength * 0.6,
        vineX + Math.sin(time / 700 + i) * 3,
        y + height + vineLength,
      );
      ctx.stroke();
      ctx.fillStyle = withAlpha(palette.doorConnected, dark ? 0.4 : 0.3);
      ctx.beginPath();
      ctx.ellipse(vineX + 2, y + height + vineLength * 0.65, 2.2, 1.1, 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawPlatforms(
  ctx: CanvasRenderingContext2D,
  room: RoomConfig,
  palette: RoomPalette,
  dark: boolean,
  time: number,
): void {
  for (const platform of room.platforms) {
    drawPlatform(ctx, platform, palette, dark, time);
  }
}

function drawSpikes(
  ctx: CanvasRenderingContext2D,
  room: RoomConfig,
  palette: RoomPalette,
  time: number,
): void {
  for (const spike of room.spikes) {
    const count = Math.max(1, Math.floor(spike.width / 11));
    const step = spike.width / count;
    const bottom = spike.y + spike.height;
    const pulse = 0.55 + 0.45 * Math.sin(time / 280 + spike.x * 0.11);

    ctx.save();
    ctx.fillStyle = withAlpha(palette.spike, 0.28);
    roundRectPath(ctx, spike.x - 1, bottom - 3.5, spike.width + 2, 4.2, 2);
    ctx.fill();

    ctx.shadowColor = palette.spike;
    ctx.shadowBlur = 5 + pulse * 5;
    for (let i = 0; i < count; i += 1) {
      const left = spike.x + i * step;
      const gradient = ctx.createLinearGradient(left, bottom, left, spike.y);
      gradient.addColorStop(0, withAlpha(palette.spike, 0.98));
      gradient.addColorStop(0.72, palette.spikeTip);
      gradient.addColorStop(1, '#ffffff');
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.moveTo(left + 0.6, bottom);
      ctx.lineTo(left + step / 2, spike.y);
      ctx.lineTo(left + step - 0.6, bottom);
      ctx.closePath();
      ctx.fill();

      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255,255,255,0.38)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(left + step * 0.5, spike.y + 1.2);
      ctx.lineTo(left + step * 0.72, bottom - 2);
      ctx.stroke();
      ctx.shadowBlur = 5 + pulse * 5;
    }
    ctx.restore();

    // 危险警示底光
    ctx.fillStyle = withAlpha(palette.spike, 0.18 + pulse * 0.12);
    ctx.fillRect(spike.x, bottom - 1, spike.width, 1.4);
  }
}

function drawDoor(
  ctx: CanvasRenderingContext2D,
  room: RoomConfig,
  door: Door,
  snapshot: GameSnapshot,
  palette: RoomPalette,
  time: number,
): void {
  const connected = snapshot.connections.some(
    (c) => c.from.roomId === room.id && c.from.doorId === door.id,
  );
  const locked = Boolean(door.locked) && !snapshot.openDoorIds.includes(door.id);
  const color = locked
    ? palette.doorLocked
    : connected
      ? palette.doorConnected
      : palette.doorFrame;
  const isLeft = door.side === 'left';
  const midY = door.y + door.height / 2;
  const frameX = isLeft ? 0 : room.width - 12;
  const innerX = isLeft ? 3 : room.width - 11;
  const outerEdgeX = isLeft ? 0 : room.width;
  const centerX = isLeft ? 6 : room.width - 6;
  const direction = isLeft ? -1 : 1;

  ctx.save();
  // 门洞凹槽
  const recess = ctx.createLinearGradient(
    isLeft ? 0 : room.width,
    0,
    isLeft ? 14 : room.width - 14,
    0,
  );
  recess.addColorStop(0, 'rgba(0,0,0,0.5)');
  recess.addColorStop(0.55, 'rgba(0,0,0,0.22)');
  recess.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = recess;
  ctx.fillRect(isLeft ? 0 : room.width - 14, door.y - 2, 14, door.height + 4);

  // 门框立柱
  ctx.strokeStyle = withAlpha(color, locked ? 0.55 : 0.9);
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  if (connected) {
    ctx.shadowColor = color;
    ctx.shadowBlur = 10 + Math.sin(time / 210) * 4;
  }
  const barX = isLeft ? 3.4 : room.width - 3.4;
  ctx.beginPath();
  ctx.moveTo(barX, door.y + 2);
  ctx.lineTo(barX, door.y + door.height - 2);
  ctx.stroke();
  ctx.shadowBlur = 0;

  // 上下横梁，做成小支架的样子
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = withAlpha(color, locked ? 0.6 : 0.85);
  ctx.beginPath();
  ctx.moveTo(isLeft ? 1 : room.width - 1, door.y);
  ctx.lineTo(isLeft ? 12 : room.width - 12, door.y);
  ctx.moveTo(isLeft ? 1 : room.width - 1, door.y + door.height);
  ctx.lineTo(isLeft ? 12 : room.width - 12, door.y + door.height);
  ctx.stroke();
  ctx.fillStyle = withAlpha(color, 0.8);
  for (const notchY of [door.y, door.y + door.height]) {
    ctx.beginPath();
    ctx.arc(isLeft ? 1.6 : room.width - 1.6, notchY, 1.5, 0, Math.PI * 2);
    ctx.fill();
  }

  if (connected) {
    // 能量门缝：可通行时填充流动光幕
    ctx.save();
    ctx.beginPath();
    ctx.rect(innerX, door.y + 4, 6, door.height - 8);
    ctx.clip();
    const portal = ctx.createLinearGradient(0, door.y, 0, door.y + door.height);
    portal.addColorStop(0, withAlpha(palette.doorConnected, 0.18));
    portal.addColorStop(0.5, withAlpha(palette.doorConnected, 0.46));
    portal.addColorStop(1, withAlpha(palette.doorConnected, 0.22));
    ctx.fillStyle = portal;
    ctx.fillRect(innerX, door.y + 3, 6, door.height - 6);

    for (let i = 0; i < 3; i += 1) {
      const flowY = door.y + ((time / 30 + (i * door.height) / 3) % door.height);
      ctx.strokeStyle = withAlpha('#ffffff', 0.55);
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(innerX, flowY);
      ctx.lineTo(innerX + 6, flowY);
      ctx.stroke();
    }
    ctx.restore();

    // 向外流动的箭头
    ctx.fillStyle = palette.doorConnected;
    for (let i = 0; i < 3; i += 1) {
      const offset = ((time / 14 + i * 8) % 22) * 0.24;
      const arrowX = (isLeft ? 11 : room.width - 11) + direction * (offset + i * 3.4);
      const alpha = (1 - i / 3) * (0.5 + 0.4 * Math.sin(time / 220 + i));
      ctx.globalAlpha = Math.max(0.15, alpha);
      ctx.beginPath();
      ctx.moveTo(arrowX, midY - 3.4);
      ctx.lineTo(arrowX + direction * 3.4, midY);
      ctx.lineTo(arrowX, midY + 3.4);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  } else if (locked) {
    // 锁链 + 挂锁
    ctx.strokeStyle = withAlpha(palette.doorLocked, 0.7);
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 2; i += 1) {
      const chainY = door.y + 18 + i * 28;
      ctx.beginPath();
      ctx.moveTo(frameX + 1, chainY);
      ctx.lineTo(frameX + 11, chainY + 7);
      ctx.moveTo(frameX + 1, chainY + 7);
      ctx.lineTo(frameX + 11, chainY);
      ctx.stroke();
    }
    const lockX = centerX;
    const lockPulse = 0.6 + 0.4 * Math.sin(time / 420);
    ctx.shadowColor = palette.doorLocked;
    ctx.shadowBlur = 6 + lockPulse * 4;
    ctx.fillStyle = palette.doorLocked;
    roundRectPath(ctx, lockX - 4.5, midY - 2.5, 9, 8, 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = palette.doorLocked;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(lockX, midY - 2.5, 3, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = withAlpha('#ffffff', 0.8);
    ctx.beginPath();
    ctx.arc(lockX, midY + 1.2, 1.1, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // 待对齐引导虚线
    ctx.strokeStyle = withAlpha(palette.doorFrame, 0.42);
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.moveTo(innerX + 3, door.y + 6);
    ctx.lineTo(innerX + 3, door.y + door.height - 6);
    ctx.stroke();
    ctx.setLineDash([]);
    // 小口哨箭头
    ctx.fillStyle = withAlpha(palette.doorFrame, 0.7 + 0.2 * Math.sin(time / 420));
    ctx.beginPath();
    ctx.moveTo(innerX, midY - 3.6);
    ctx.lineTo(innerX + direction * -4.3, midY);
    ctx.lineTo(innerX, midY + 3.6);
    ctx.closePath();
    ctx.fill();
  }

  // 门边边缘高光
  ctx.fillStyle = withAlpha(color, connected ? 0.32 : 0.12);
  ctx.fillRect(outerEdgeX + (isLeft ? 0 : -1.5), door.y + 2, 1.5, door.height - 4);
  ctx.restore();
}

function drawKeys(
  ctx: CanvasRenderingContext2D,
  room: RoomConfig,
  snapshot: GameSnapshot,
  palette: RoomPalette,
  time: number,
): void {
  for (const key of room.keys) {
    if (snapshot.collectedKeys.includes(key.id)) continue;
    const bob = Math.sin(time / 320 + key.x * 0.05) * 2.4;
    const cx = key.x + key.width / 2;
    const cy = key.y + key.height / 2 + bob;
    const pulse = 0.7 + 0.3 * Math.sin(time / 300 + key.y * 0.03);

    const glow = ctx.createRadialGradient(cx, cy, 1, cx, cy, 19);
    glow.addColorStop(0, withAlpha(palette.key, 0.34 * pulse));
    glow.addColorStop(0.45, withAlpha(palette.key, 0.12 * pulse));
    glow.addColorStop(1, withAlpha(palette.key, 0));
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, 19, 0, Math.PI * 2);
    ctx.fill();

    // 环绕的小星屑
    for (let i = 0; i < 3; i += 1) {
      const angle = time / 620 + i * 2.1 + key.x * 0.02;
      const orbitX = cx + Math.cos(angle) * (11 + i * 1.8);
      const orbitY = cy + Math.sin(angle) * (5 + i * 1.2);
      const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(time / 420 + i * 1.9));
      drawStar(ctx, orbitX, orbitY, 2.1 * twinkle + 0.5, 0.7 * twinkle, 4, angle);
      ctx.fillStyle = withAlpha(palette.key, 0.8 * twinkle);
      ctx.fill();
    }

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.sin(time / 520 + key.x * 0.04) * 0.14);
    ctx.shadowColor = palette.key;
    ctx.shadowBlur = 9;
    ctx.strokeStyle = palette.key;
    ctx.fillStyle = palette.key;
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';

    // 钥匙环
    ctx.beginPath();
    ctx.arc(-4, 0, 3.7, 0, Math.PI * 2);
    ctx.stroke();
    // 钥匙杆与齿
    ctx.beginPath();
    ctx.moveTo(-0.2, 0);
    ctx.lineTo(8.2, 0);
    ctx.moveTo(5.2, 0);
    ctx.lineTo(5.2, 3.8);
    ctx.moveTo(8, 0);
    ctx.lineTo(8, 3.4);
    ctx.stroke();
    ctx.shadowBlur = 0;
    // 高光
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.arc(-4, 0, 2.6, -2.4, -0.7);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0.4, -0.8);
    ctx.lineTo(6.2, -0.8);
    ctx.stroke();
    ctx.restore();
  }
}

function drawButtons(
  ctx: CanvasRenderingContext2D,
  room: RoomConfig,
  snapshot: GameSnapshot,
  palette: RoomPalette,
  time: number,
): void {
  for (const button of room.buttons) {
    const pressed =
      snapshot.pressedButtons.includes(button.id) ||
      snapshot.openDoorIds.includes(button.targetDoorId);
    const cx = button.x + button.width / 2;

    ctx.save();
    // 发光底座
    const baseGradient = ctx.createLinearGradient(0, button.y, 0, button.y + button.height);
    baseGradient.addColorStop(0, shade(palette.buttonBase, 1.25));
    baseGradient.addColorStop(1, shade(palette.buttonBase, 0.72));
    ctx.fillStyle = baseGradient;
    roundRectPath(ctx, button.x, button.y + 4, button.width, Math.max(6, button.height - 4), 3.5);
    ctx.fill();
    ctx.strokeStyle = palette.platformLine;
    ctx.lineWidth = 0.8;
    roundRectPath(ctx, button.x + 1, button.y + 5, button.width - 2, Math.max(4, button.height - 6), 3);
    ctx.stroke();

    // 按钮帽
    const capHeight = pressed ? 4.5 : 7.5;
    const capY = button.y + 9 - capHeight;
    ctx.fillStyle = pressed ? palette.buttonActive : palette.buttonCap;
    if (pressed) {
      ctx.shadowColor = palette.buttonActive;
      ctx.shadowBlur = 9 + Math.sin(time / 260) * 2;
    }
    roundRectPath(ctx, button.x + 3, capY, button.width - 6, capHeight, 2.5);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    roundRectPath(ctx, button.x + 4.5, capY + 0.8, button.width - 9, 1.3, 0.6);
    ctx.fill();

    if (pressed) {
      const ripple = (time / 600) % 1;
      ctx.strokeStyle = withAlpha(palette.buttonActive, (1 - ripple) * 0.55);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(cx, button.y + 3, 3 + ripple * 9, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.fillStyle = withAlpha(palette.platformTop, 0.8);
      ctx.beginPath();
      ctx.moveTo(cx - 3, button.y - 2.5);
      ctx.lineTo(cx + 3, button.y - 2.5);
      ctx.lineTo(cx, button.y + 1.2);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawExit(
  ctx: CanvasRenderingContext2D,
  room: RoomConfig,
  snapshot: GameSnapshot,
  palette: RoomPalette,
  time: number,
  keysDone: boolean,
): void {
  const exit = room.exit;
  if (!exit) return;
  const active = keysDone || snapshot.status === 'completed';
  const color = active ? palette.exit : palette.exitLocked;
  const cx = exit.x + exit.width / 2;
  const pulse = 0.6 + 0.4 * Math.sin(time / 280);

  ctx.save();
  // 底座台阶
  ctx.fillStyle = withAlpha(palette.platformTop, 0.35);
  roundRectPath(ctx, exit.x - 4, exit.y + exit.height - 2, exit.width + 8, 4.5, 2);
  ctx.fill();

  if (active) {
    const glowRadius = 42 + pulse * 6;
    const glow = ctx.createRadialGradient(cx, exit.y + exit.height * 0.52, 4, cx, exit.y + exit.height * 0.52, glowRadius);
    glow.addColorStop(0, withAlpha(palette.exitGlow, 0.55 + pulse * 0.2));
    glow.addColorStop(0.55, withAlpha(palette.exitGlow, 0.16));
    glow.addColorStop(1, withAlpha(palette.exitGlow, 0));
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, exit.y + exit.height * 0.52, glowRadius, 0, Math.PI * 2);
    ctx.fill();
  }

  // 门洞内部
  ctx.save();
  archPath(ctx, exit.x + 2.5, exit.y + 2, exit.width - 5, exit.height - 4);
  ctx.clip();
  const innerGradient = ctx.createLinearGradient(0, exit.y, 0, exit.y + exit.height);
  if (active) {
    innerGradient.addColorStop(0, withAlpha(palette.exit, 0.18));
    innerGradient.addColorStop(0.55, withAlpha(palette.exit, 0.5));
    innerGradient.addColorStop(1, withAlpha('#ffffff', 0.22));
  } else {
    innerGradient.addColorStop(0, 'rgba(6,10,22,0.55)');
    innerGradient.addColorStop(1, 'rgba(6,10,22,0.78)');
  }
  ctx.fillStyle = innerGradient;
  ctx.fillRect(exit.x, exit.y, exit.width, exit.height);

  if (active) {
    // 旋涡与向上光粒
    const swirl = time / 900;
    for (let i = 0; i < 3; i += 1) {
      ctx.strokeStyle = withAlpha('#ffffff', 0.26 + i * 0.08);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(
        cx,
        exit.y + exit.height * 0.55,
        exit.width * 0.36 - i * 3.4,
        swirl + i * 2.1,
        swirl + i * 2.1 + Math.PI * 1.15,
      );
      ctx.stroke();
    }
    for (let i = 0; i < 4; i += 1) {
      const rise = ((time / 900 + i * 0.27) % 1) * (exit.height - 14);
      const particleX = cx + Math.sin(time / 330 + i * 2.2) * 6;
      ctx.fillStyle = withAlpha('#ffffff', 0.75 * (1 - rise / exit.height));
      ctx.beginPath();
      ctx.arc(particleX, exit.y + exit.height - 6 - rise, 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // 外框
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  if (active) {
    ctx.shadowColor = palette.exitGlow;
    ctx.shadowBlur = 12 + pulse * 4;
  }
  archPath(ctx, exit.x + 1.5, exit.y + 1, exit.width - 3, exit.height - 2);
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = withAlpha('#ffffff', active ? 0.38 : 0.12);
  ctx.lineWidth = 1;
  archPath(ctx, exit.x + 4, exit.y + 4, exit.width - 8, exit.height - 8);
  ctx.stroke();

  // 顶端小灯
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(cx, exit.y - 1.5, active ? 2.1 + pulse * 0.5 : 1.6, 0, Math.PI * 2);
  ctx.fill();

  if (!active) {
    // 未集齐钥匙：挂锁提示
    const midY = exit.y + exit.height * 0.52;
    ctx.fillStyle = palette.exitLocked;
    roundRectPath(ctx, cx - 4.5, midY - 1, 9, 7.5, 2);
    ctx.fill();
    ctx.strokeStyle = palette.exitLocked;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, midY - 1, 3, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.arc(cx, midY + 2.2, 1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawActor(
  ctx: CanvasRenderingContext2D,
  snapshot: GameSnapshot,
  palette: RoomPalette,
  time: number,
): void {
  const actor = snapshot.actor;
  const width = actor.width;
  const height = actor.height;
  const cx = actor.x + width / 2;
  const footY = actor.y + height;
  const moving = Math.abs(actor.vx) > 10;
  const walking = actor.onGround && moving;
  const phase = time / 82;
  const bob = walking
    ? -Math.abs(Math.sin(phase)) * 1.2
    : Math.sin(time / 680) * 0.45;
  const facing = actor.facing === 'right' ? 1 : -1;
  const stretchY = !actor.onGround ? (actor.vy < 0 ? 1.06 : 0.96) : 1;
  const blink = time % 3300 > 3130;
  const dark = isDarkColor(palette.bgTop);

  ctx.save();
  // 落地阴影
  const shadowScale = actor.onGround ? 1 : 0.78;
  ctx.fillStyle = palette.actorShadow;
  ctx.beginPath();
  ctx.ellipse(cx, footY + 1.5, 9.5 * shadowScale, 2.7 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.translate(cx, footY + bob);
  ctx.scale(facing, 1);
  ctx.scale(1, stretchY);

  // 行走扬尘
  if (walking) {
    for (let i = 0; i < 2; i += 1) {
      const dustPhase = (phase * 0.55 + i * 0.5) % 1;
      const dustX = -9 - dustPhase * 9;
      const dustY = -1.5 - dustPhase * 4;
      ctx.fillStyle = withAlpha(palette.platformTop, (1 - dustPhase) * 0.3);
      ctx.beginPath();
      ctx.arc(dustX, dustY, 1.4 + dustPhase * 1.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 飘动的围巾尾巴（在身后）
  const tailWave = Math.sin(time / 120) * 2.2 + actor.vx * 0.015;
  const tailLift = actor.onGround ? 0 : -2.5;
  ctx.strokeStyle = palette.actorAccent;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-5.5, -15.5);
  ctx.quadraticCurveTo(-11, -15 + tailLift, -16 - Math.abs(actor.vx) * 0.018, -12 + tailWave + tailLift);
  ctx.stroke();
  ctx.strokeStyle = withAlpha('#ffffff', 0.27);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-6.5, -16.3);
  ctx.quadraticCurveTo(-11, -15.7 + tailLift, -14.5, -13.2 + tailWave * 0.7 + tailLift);
  ctx.stroke();

  // 小背包
  ctx.fillStyle = shade(palette.actorAccent, 0.86);
  roundRectPath(ctx, -11, -21, 5.5, 12.5, 2.4);
  ctx.fill();
  ctx.fillStyle = withAlpha('#ffffff', 0.18);
  roundRectPath(ctx, -9.9, -19.8, 2.6, 5.2, 1.2);
  ctx.fill();

  // 腿与脚
  const legSwing = walking ? Math.sin(phase) * 2.3 : 0;
  const airTuck = !actor.onGround ? (actor.vy < 0 ? -2 : -1) : 0;
  ctx.fillStyle = shade(palette.actorAccent, 0.72);
  roundRectPath(ctx, -6.2, -7 + airTuck + (walking ? legSwing * 0.35 : 0), 4.6, 7 - airTuck, 2);
  ctx.fill();
  roundRectPath(ctx, 1.6, -7 + airTuck - (walking ? legSwing * 0.35 : 0), 4.6, 7 - airTuck, 2);
  ctx.fill();
  // 小鞋底高光
  ctx.fillStyle = palette.actorBody;
  roundRectPath(ctx, -6.5, -2.2 + (walking ? Math.max(0, legSwing) * 0.25 : 0), 5.2, 2.4, 1.2);
  ctx.fill();
  roundRectPath(ctx, 1.3, -2.2 + (walking ? Math.max(0, -legSwing) * 0.25 : 0), 5.2, 2.4, 1.2);
  ctx.fill();

  // 摆动的双臂
  const armSwing = walking ? Math.sin(phase) * 3.4 : Math.sin(time / 650) * 0.8;
  ctx.strokeStyle = palette.actorAccent;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-6, -17);
  ctx.lineTo(-9.2, -12 + armSwing);
  ctx.moveTo(6, -17);
  ctx.lineTo(9.2, -12 - armSwing);
  ctx.stroke();
  ctx.fillStyle = palette.actorBody;
  ctx.beginPath();
  ctx.arc(-9.4, -11.6 + armSwing, 2, 0, Math.PI * 2);
  ctx.arc(9.4, -11.6 - armSwing, 2, 0, Math.PI * 2);
  ctx.fill();

  // 身体：圆润的宇航服/机器人外壳
  const bodyGradient = ctx.createLinearGradient(-8, -23, 8, -4);
  bodyGradient.addColorStop(0, palette.actorBody);
  bodyGradient.addColorStop(0.62, palette.actorBody);
  bodyGradient.addColorStop(1, shade(palette.actorAccent, 1.2));
  ctx.fillStyle = bodyGradient;
  ctx.shadowColor = withAlpha(palette.actorAccent, dark ? 0.75 : 0.35);
  ctx.shadowBlur = 8;
  roundRectPath(ctx, -8, -23.5, 16, 20, 6);
  ctx.fill();
  ctx.shadowBlur = 0;
  // 外轮廓
  ctx.strokeStyle = withAlpha(palette.actorEye, 0.24);
  ctx.lineWidth = 0.9;
  roundRectPath(ctx, -8, -23.5, 16, 20, 6);
  ctx.stroke();
  // 身体高光与底部反光
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.beginPath();
  ctx.ellipse(-3.2, -20.3, 2.4, 1.2, -0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = withAlpha(palette.actorAccent, 0.22);
  roundRectPath(ctx, -6.4, -8, 12.8, 3.8, 1.8);
  ctx.fill();

  // 面罩
  const visorGradient = ctx.createLinearGradient(0, -19.5, 0, -11);
  visorGradient.addColorStop(0, 'rgba(12,18,36,0.95)');
  visorGradient.addColorStop(1, 'rgba(24,34,62,0.86)');
  ctx.fillStyle = visorGradient;
  roundRectPath(ctx, -5.8, -19.7, 11.6, 8.1, 3.8);
  ctx.fill();
  ctx.strokeStyle = withAlpha(palette.actorAccent, 0.5);
  ctx.lineWidth = 0.8;
  roundRectPath(ctx, -5.8, -19.7, 11.6, 8.1, 3.8);
  ctx.stroke();
  // 面罩反光
  ctx.strokeStyle = 'rgba(255,255,255,0.3)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-4, -18.3);
  ctx.lineTo(-1, -18.3);
  ctx.stroke();

  // 眼睛
  const eyeGlow = palette.doorConnected ?? palette.actorAccent;
  if (blink) {
    ctx.strokeStyle = eyeGlow;
    ctx.lineWidth = 1.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-3.4, -15.5);
    ctx.lineTo(-1.4, -15.5);
    ctx.moveTo(1.4, -15.5);
    ctx.lineTo(3.4, -15.5);
    ctx.stroke();
  } else {
    ctx.save();
    ctx.shadowColor = eyeGlow;
    ctx.shadowBlur = 5;
    ctx.fillStyle = '#f6fbff';
    ctx.beginPath();
    ctx.ellipse(-2.5, -15.7, 1.5, 1.85, 0, 0, Math.PI * 2);
    ctx.ellipse(2.5, -15.7, 1.5, 1.85, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = palette.actorEye;
    ctx.beginPath();
    ctx.arc(-2.1, -15.5, 0.72, 0, Math.PI * 2);
    ctx.arc(2.9, -15.5, 0.72, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = eyeGlow;
    ctx.beginPath();
    ctx.arc(-2.1, -15.5, 0.32, 0, Math.PI * 2);
    ctx.arc(2.9, -15.5, 0.32, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 腮红
  ctx.fillStyle = withAlpha(palette.key, 0.28);
  ctx.beginPath();
  ctx.ellipse(-5.3, -12.4, 1.2, 0.7, 0, 0, Math.PI * 2);
  ctx.ellipse(5.3, -12.4, 1.2, 0.7, 0, 0, Math.PI * 2);
  ctx.fill();

  // 胸口能量灯
  const chestPulse = 0.55 + 0.45 * Math.sin(time / 360);
  ctx.fillStyle = withAlpha(palette.doorConnected, 0.85);
  ctx.shadowColor = palette.doorConnected;
  ctx.shadowBlur = 4 + chestPulse * 3;
  ctx.beginPath();
  ctx.arc(0, -6.6, 1.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;

  // 天线与信号灯
  const wobble = Math.sin(time / 160) * 1.2;
  ctx.strokeStyle = palette.actorAccent;
  ctx.lineWidth = 1.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, -23.4);
  ctx.lineTo(wobble, -29);
  ctx.stroke();
  ctx.fillStyle = palette.key;
  ctx.shadowColor = palette.key;
  ctx.shadowBlur = 5 + 3 * Math.sin(time / 280);
  ctx.beginPath();
  ctx.arc(wobble, -29.4, 1.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.arc(wobble - 0.5, -29.9, 0.6, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

export function drawRoom(
  ctx: CanvasRenderingContext2D,
  params: RoomRenderParams,
): void {
  const { room, snapshot, palette, time, keysDone } = params;
  const dark = isDarkColor(palette.bgTop);
  ctx.save();
  ctx.clearRect(0, 0, room.width, room.height);
  drawBackground(ctx, room, palette, time);
  drawPlatforms(ctx, room, palette, dark, time);
  drawSpikes(ctx, room, palette, time);
  for (const door of room.doors) {
    drawDoor(ctx, room, door, snapshot, palette, time);
  }
  drawButtons(ctx, room, snapshot, palette, time);
  drawKeys(ctx, room, snapshot, palette, time);
  drawExit(ctx, room, snapshot, palette, time, keysDone);
  if (snapshot.actor.roomId === room.id) {
    drawActor(ctx, snapshot, palette, time);
  }
  // 窗口内描边与圆角高光
  ctx.strokeStyle = palette.frameInner;
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, room.width - 1, room.height - 1);
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.beginPath();
  ctx.moveTo(10, 1.2);
  ctx.lineTo(room.width - 10, 1.2);
  ctx.stroke();
  ctx.restore();
}
