import { describe, expect, it } from 'vitest';
import { StatChoice } from './stat-choice';

describe('required stat parameters', () => {
  it('tracks required parameter selections and completion', () => {
    const empty = new StatChoice([]);
    expect(empty.isComplete()).toBe(true);

    const choice = new StatChoice(['subskill']);
    expect(choice.isComplete()).toBe(false);

    choice.set('subskill', 'FedSuns');
    expect(choice.get('subskill')).toBe('FedSuns');
    expect(choice.isComplete()).toBe(true);
  });
});
