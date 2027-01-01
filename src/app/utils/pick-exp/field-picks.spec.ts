import { describe, expect, it } from 'vitest';
import { FieldPicks } from './field-picks';

describe('distinct Field selections', () => {
  it('tracks distinct picks and reports completion', () => {
    const picks = new FieldPicks(2);
    expect(picks.isComplete()).toBe(false);

    picks.set(0, 'skill:gunnery');
    picks.set(1, 'skill:piloting');
    expect(picks.values()).toEqual(['skill:gunnery', 'skill:piloting']);
    expect(picks.isComplete()).toBe(true);
  });
});
