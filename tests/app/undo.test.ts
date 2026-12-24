import { describe, expect, it } from 'vitest';
import { UndoStack } from '../../src/app/undo';

describe('UndoStack 撤销栈', () => {
  it('按后进先出顺序弹出，支持查看栈顶、深度与清空', () => {
    const stack = new UndoStack<number>(3);
    expect(stack.depth).toBe(0);
    expect(stack.peek()).toBeUndefined();
    expect(stack.pop()).toBeUndefined();

    stack.push(1);
    stack.push(2);
    expect(stack.depth).toBe(2);
    expect(stack.peek()).toBe(2);
    expect(stack.pop()).toBe(2);
    expect(stack.pop()).toBe(1);
    expect(stack.pop()).toBeUndefined();

    stack.push(10);
    stack.clear();
    expect(stack.depth).toBe(0);
    expect(stack.pop()).toBeUndefined();
  });

  it('超过容量时丢弃最旧的快照', () => {
    const stack = new UndoStack<string>(3);
    for (const value of ['a', 'b', 'c', 'd', 'e']) {
      stack.push(value);
    }
    expect(stack.depth).toBe(3);
    expect(stack.peek()).toBe('e');
    expect(stack.pop()).toBe('e');
    expect(stack.pop()).toBe('d');
    expect(stack.pop()).toBe('c');
    expect(stack.pop()).toBeUndefined();
  });

  it('默认容量为 40', () => {
    const stack = new UndoStack<number>();
    for (let i = 0; i < 45; i += 1) stack.push(i);
    expect(stack.depth).toBe(40);
    expect(stack.peek()).toBe(44);
    let popped: number | undefined = -1;
    while (popped !== undefined) popped = stack.pop();
    expect(stack.depth).toBe(0);
  });
});
