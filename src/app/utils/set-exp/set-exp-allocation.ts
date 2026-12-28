import { XpPool } from '../../rules-engine/xp-allocation';

/** Domain model for flexible XP allocation across named targets. */
export class SetExpAllocation implements XpPool {
  private readonly amounts = new Map<string, number>();

  constructor(readonly total: number) {}

  set(key: string, amount: number): void {
    if (amount !== 0) this.amounts.set(key, amount);
    else this.amounts.delete(key);
  }

  allocated(): number {
    let sum = 0;
    for (const amount of this.amounts.values()) sum += amount;
    return sum;
  }

  remaining(): number {
    return this.total - this.allocated();
  }

  remainingXp(): number {
    return this.remaining();
  }

  isComplete(): boolean {
    return this.remaining() === 0;
  }
}
