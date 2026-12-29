import { describe, expect, it } from 'vitest';
import { SetExpAllocation } from './set-exp-allocation';

describe('XP pool distribution', () => {
  it('tracks allocated XP, remaining pool, and completion', () => {
    const allocation = new SetExpAllocation(100);
    expect(allocation.remaining()).toBe(100);
    expect(allocation.isComplete()).toBe(false);

    allocation.set('attr:str', 60);
    allocation.set('attr:bod', 40);
    expect(allocation.remaining()).toBe(0);
    expect(allocation.isComplete()).toBe(true);
  });

  it('allocates negative XP shares and replaces existing shares', () => {
    const allocation = new SetExpAllocation(-100);
    allocation.set('trait:enemy', -60);
    allocation.set('trait:reputation', -40);
    expect(allocation.allocated()).toBe(-100);
    expect(allocation.remaining()).toBe(0);
    expect(allocation.isComplete()).toBe(true);
    allocation.set('trait:enemy', -50);
    expect(allocation.remaining()).toBe(-10);
  });
});
