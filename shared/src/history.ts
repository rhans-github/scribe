import { sameReference, type Reference } from "./reference.js";

/**
 * ReferenceLIFOBuffer: push a reference, skip a duplicate of the last entry,
 * and do not trim the forward list when a new reference is pushed.
 */
export class ReferenceHistory {
  private buffer: Reference[] = [];
  private index = -1;

  push(ref: Reference): void {
    const last = this.buffer[this.buffer.length - 1];
    if (last && sameReference(last, ref)) return;
    this.buffer.push(ref);
    this.index = this.buffer.length - 1;
  }

  back(): Reference | null {
    if (this.isEmpty() || this.isAtFront()) return null;
    this.index -= 1;
    return this.buffer[this.index] ?? null;
  }

  forward(): Reference | null {
    if (this.isEmpty() || this.isAtEnd()) return null;
    this.index += 1;
    return this.buffer[this.index] ?? null;
  }

  isEmpty(): boolean {
    return this.buffer.length === 0;
  }

  isAtFront(): boolean {
    return this.isEmpty() || this.index === 0;
  }

  isAtEnd(): boolean {
    return this.isEmpty() || this.index === this.buffer.length - 1;
  }

  entries(): Reference[] {
    return this.buffer.map((ref) => ({ ...ref }));
  }

  currentIndex(): number {
    return this.index;
  }
}
