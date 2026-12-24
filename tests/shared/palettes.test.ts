import { describe, expect, it } from 'vitest';
import { PALETTES } from '../../src/renderer/palettes';
import type { RoomPalette } from '../../src/renderer/palettes';

describe('房间主题配色', () => {
  it('午夜蓝与纸感白两套主题字段完整且取值不同', () => {
    const keys = Object.keys(PALETTES.midnight).sort() as Array<
      keyof RoomPalette
    >;
    expect(Object.keys(PALETTES.paper).sort()).toEqual(keys);
    for (const key of keys) {
      expect(typeof PALETTES.midnight[key]).toBe('string');
      expect(PALETTES.midnight[key].length).toBeGreaterThan(0);
      expect(typeof PALETTES.paper[key]).toBe('string');
      expect(PALETTES.paper[key].length).toBeGreaterThan(0);
    }
    expect(PALETTES.midnight.bgTop).not.toBe(PALETTES.paper.bgTop);
    expect(PALETTES.midnight.frame).not.toBe(PALETTES.paper.frame);
  });
});
