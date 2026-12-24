import { describe, expect, it } from 'vitest';
import {
  computeConnections,
  findSnapSuggestion,
  materializeWindows,
} from '../../src/core/alignment';
import { getLevel } from '../helpers/game';

describe('窗口对齐与磁吸', () => {
  it('初始错位的双窗未连接，按解法对齐后连接成一扇门', () => {
    const level = getLevel('level-03');
    const initial = materializeWindows(level);
    expect(computeConnections(level, initial)).toHaveLength(0);

    const aligned = initial.map((w) =>
      w.roomId === 'r-b' ? { ...w, x: 320, y: 0 } : w,
    );
    const connections = computeConnections(level, aligned);
    expect(connections).toHaveLength(2);
    expect(connections[0].from).toEqual({ roomId: 'r-a', doorId: 'a-right' });
    expect(connections[0].to).toEqual({ roomId: 'r-b', doorId: 'b-left' });
    expect(connections[1].from).toEqual({ roomId: 'r-b', doorId: 'b-left' });
    expect(connections[1].to).toEqual({ roomId: 'r-a', doorId: 'a-right' });
  });

  it('磁吸建议给出最近的精确对齐坐标', () => {
    const level = getLevel('level-03');
    const windows = materializeWindows(level);
    const snap = findSnapSuggestion(level, windows, 'r-b', 36);
    expect(snap).not.toBeNull();
    expect(snap?.x).toBe(320);
    expect(snap?.y).toBe(0);
    expect(snap?.alignedWith.roomId).toBe('r-a');
  });

  it('目标超出阈值时不给磁吸建议', () => {
    const level = getLevel('level-03');
    const windows = materializeWindows(level).map((w) =>
      w.roomId === 'r-b' ? { ...w, x: 500, y: 200 } : w,
    );
    expect(findSnapSuggestion(level, windows, 'r-b', 36)).toBeNull();
  });

  it('超出门洞公差时不算连接，恰好在公差内算连接', () => {
    const level = getLevel('level-03');
    const windows = materializeWindows(level).map((w) =>
      w.roomId === 'r-b' ? { ...w, x: 330, y: 10 } : w,
    );
    expect(computeConnections(level, windows)).toHaveLength(2);

    const beyond = materializeWindows(level).map((w) =>
      w.roomId === 'r-b' ? { ...w, x: 331, y: 0 } : w,
    );
    expect(computeConnections(level, beyond)).toHaveLength(0);
  });

  it('上下不同高度的门需要窗口垂直错位才能对齐', () => {
    const level = getLevel('level-04');
    const windows = materializeWindows(level);
    const wrongY = windows.map((w) =>
      w.roomId === 'r-b' ? { ...w, x: 320, y: 0 } : w,
    );
    expect(computeConnections(level, wrongY)).toHaveLength(0);

    const rightY = windows.map((w) =>
      w.roomId === 'r-b' ? { ...w, x: 320, y: -64 } : w,
    );
    expect(computeConnections(level, rightY)).toHaveLength(2);
  });
});
