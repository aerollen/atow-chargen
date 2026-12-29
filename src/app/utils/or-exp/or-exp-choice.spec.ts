import { describe, expect, it } from 'vitest';
import { OrExpChoice } from './or-exp-choice';

describe('automatic and manual choices', () => {
  it('auto-selects a sole option and tracks manual selection', () => {
    const sole = new OrExpChoice(['English']);
    expect(sole.selected()).toBe('English');
    expect(sole.isComplete()).toBe(true);

    const multi = new OrExpChoice(['English', 'French']);
    expect(multi.selected()).toBeUndefined();
    expect(multi.isComplete()).toBe(false);

    multi.select('French');
    expect(multi.selected()).toBe('French');
    expect(multi.isComplete()).toBe(true);
  });
});
