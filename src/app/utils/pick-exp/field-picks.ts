import { KeyedSetter } from '../model';

/** Domain model for a fixed-count set of distinct skill/stat picks. */
export class FieldPicks implements KeyedSetter<number, string | undefined> {
  private readonly items: (string | undefined)[];

  constructor(readonly count: number) {
    this.items = Array.from({ length: count }, () => undefined);
  }

  set(index: number, value: string | undefined): void {
    if (index >= 0 && index < this.count) {
      this.items[index] = value;
    }
  }

  values(): (string | undefined)[] {
    return [...this.items];
  }

  isComplete(): boolean {
    const chosen = this.items.filter((item): item is string => item !== undefined);
    return chosen.length === this.count && new Set(chosen).size === this.count;
  }
}
