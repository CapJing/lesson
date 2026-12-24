import type { ThemeName } from '../app/settings';

export interface RoomPalette {
  bgTop: string;
  bgBottom: string;
  grid: string;
  frame: string;
  frameInner: string;
  platform: string;
  platformTop: string;
  platformShadow: string;
  spike: string;
  spikeTip: string;
  doorFrame: string;
  doorOpen: string;
  doorConnected: string;
  doorLocked: string;
  key: string;
  keyGlow: string;
  buttonBase: string;
  buttonCap: string;
  buttonActive: string;
  exit: string;
  exitGlow: string;
  exitLocked: string;
  actorBody: string;
  actorAccent: string;
  actorEye: string;
  actorShadow: string;
  platformLine: string;
}

export const PALETTES: Record<ThemeName, RoomPalette> = {
  midnight: {
    bgTop: '#131b33',
    bgBottom: '#0a0f1f',
    grid: 'rgba(130, 170, 255, 0.08)',
    frame: '#4d6bfe',
    frameInner: 'rgba(255,255,255,0.08)',
    platform: '#24304f',
    platformTop: '#6f8cff',
    platformShadow: 'rgba(0,0,0,0.35)',
    spike: '#ff6b8b',
    spikeTip: '#ffd0dc',
    doorFrame: '#8aa1ff',
    doorOpen: '#5ef2c2',
    doorConnected: '#5ef2c2',
    doorLocked: '#ff7a90',
    key: '#ffd166',
    keyGlow: 'rgba(255, 209, 102, 0.35)',
    buttonBase: '#2c3a5e',
    buttonCap: '#7f95d6',
    buttonActive: '#5ef2c2',
    exit: '#9b7bff',
    exitGlow: 'rgba(155, 123, 255, 0.45)',
    exitLocked: '#5b6485',
    actorBody: '#f4f7ff',
    actorAccent: '#7c5cff',
    actorEye: '#1a2140',
    actorShadow: 'rgba(0,0,0,0.35)',
    platformLine: 'rgba(255,255,255,0.14)',
  },
  paper: {
    bgTop: '#fff7ea',
    bgBottom: '#f3e4cf',
    grid: 'rgba(90, 70, 45, 0.08)',
    frame: '#c98f4a',
    frameInner: 'rgba(120, 80, 30, 0.12)',
    platform: '#d8b083',
    platformTop: '#a56a2f',
    platformShadow: 'rgba(120, 80, 30, 0.25)',
    spike: '#d9534f',
    spikeTip: '#8f2d2d',
    doorFrame: '#a56a2f',
    doorOpen: '#2f9e7a',
    doorConnected: '#2f9e7a',
    doorLocked: '#c0392b',
    key: '#e0a100',
    keyGlow: 'rgba(224, 161, 0, 0.3)',
    buttonBase: '#c9a173',
    buttonCap: '#7a4a1e',
    buttonActive: '#2f9e7a',
    exit: '#7d4ad6',
    exitGlow: 'rgba(125, 74, 214, 0.3)',
    exitLocked: '#9a8c7a',
    actorBody: '#ffffff',
    actorAccent: '#d9534f',
    actorEye: '#3a2a1a',
    actorShadow: 'rgba(120, 80, 30, 0.22)',
    platformLine: 'rgba(120, 80, 30, 0.25)',
  },
};
