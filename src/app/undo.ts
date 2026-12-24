/** 有容量上限的后进先出快照栈。 */
export class UndoStack<T> {
  private readonly items: T[] = [];

  constructor(private readonly limit = 40) {}

  push(snapshot: T): void {
    this.items.push(snapshot);
    while (this.items.length > this.limit) {
      this.items.shift();
    }
  }

  pop(): T | undefined {
    return this.items.pop();
  }

  peek(): T | undefined {
    return this.items[this.items.length - 1];
  }

  get depth(): number {
    return this.items.length;
  }

  clear(): void {
    this.items.length = 0;
  }
}
