/**
 * Generic zero-GC Object Pool.
 * Pre-warms slots up front and reuses inactive objects via an internal free stack.
 */
export class ObjectPool<T> {
  private readonly factory: () => T;
  private readonly resetFn: (item: T) => void;
  private readonly freeList: T[] = [];
  private _totalAllocated = 0;
  private _activeCount = 0;

  constructor(factory: () => T, resetFn: (item: T) => void, initialSize = 0) {
    this.factory = factory;
    this.resetFn = resetFn;
    if (initialSize > 0) {
      this.prewarm(initialSize);
    }
  }

  prewarm(count: number): void {
    while (this._totalAllocated < count) {
      const item = this.factory();
      this.resetFn(item);
      this.freeList.push(item);
      this._totalAllocated++;
    }
  }

  acquire(): T {
    let item = this.freeList.pop();
    if (!item) {
      item = this.factory();
      this._totalAllocated++;
    }
    this._activeCount++;
    return item;
  }

  release(item: T): void {
    this.resetFn(item);
    this.freeList.push(item);
    if (this._activeCount > 0) {
      this._activeCount--;
    }
  }

  get activeCount(): number {
    return this._activeCount;
  }

  get totalAllocated(): number {
    return this._totalAllocated;
  }
}
