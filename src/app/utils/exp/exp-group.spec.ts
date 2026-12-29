import { describe, expect, it } from 'vitest';
import { OrExpChoice } from '../or-exp/or-exp-choice';
import { ExpGroup } from './exp-group';

describe('combined awards and completion', () => {
  it('aggregates fixed awards and tracks completion across child choices', () => {
    const choice = new OrExpChoice(['English', 'French']);
    const group = new ExpGroup([{ Stat: 'attr:str', Quantity: 10 }], [choice]);

    expect(group.awards()).toEqual([{ Stat: 'attr:str', Quantity: 10 }]);
    expect(group.isComplete()).toBe(false);

    choice.select('English');
    expect(group.isComplete()).toBe(true);
  });
});
