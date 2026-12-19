import { describe, expect, it } from 'vitest';
import { XpAllocationRow } from './xp-allocation';

describe('XpAllocationRow', () => {
  it.each([1, -1])('caps a selected stat and tracks the remaining XP (sign %i)', sign => {
    const row = new XpAllocationRow();
    row.limit = sign * 50;
    row.options = [{ Stat: 'attribute:might', Limit: 30 }, { Stat: 'attribute:wit' }];
    row.selectedOption = 0;
    row.quantity = sign * 50;
    expect(row.quantity).toBe(sign * 30);
    expect(row.remaining).toBe(sign * 20);
  });

  it.each([1, -1])('retains a share within the cap when its option changes (sign %i)', sign => {
    const row = new XpAllocationRow();
    row.limit = sign * 50;
    row.options = [{ Stat: 'attribute:might', Limit: 30 }, { Stat: 'attribute:wit' }];
    row.quantity = sign * 45;
    row.select(0);
    expect(row.quantity).toBe(sign * 30);
    row.select(1);
    expect(row.quantity).toBe(sign * 30);
  });

  it('ignores disabled options when calculating an unselected cap', () => {
    const row = new XpAllocationRow();
    row.limit = 100;
    row.options = [{ Stat: 'attribute:might', Limit: 20 }, { Stat: 'attribute:wit', Limit: 40 }];
    row.disabledOptionIndexes = [1];
    expect(row.properLimit).toBe(20);
  });

  it('excludes previously picked options from later shares', () => {
    const row = new XpAllocationRow();
    row.options = [{ Stat: 'attribute:might' }, { Stat: 'attribute:wit' }];
    row.disabledOptionIndexes = [0];
    row.selectedOption = 1;
    expect(row.nextDisabledOptions(false)).toEqual([0, 1]);
    expect(row.nextDisabledOptions(true)).toEqual([0, 1]);
  });

  it.each([1, -1])('evaluates complete, over-budget and unfinished shares (sign %i)', sign => {
    const row = new XpAllocationRow();
    row.limit = sign * 50;
    row.options = [{ Stat: 'attribute:might' }];
    row.quantity = sign * 30;
    expect(row.evaluate(false, undefined, [], [], false)).toMatchObject({ selfComplete: false, assigned: 0, canSplit: false, complete: false });
    expect(row.evaluate(true, undefined, [], [], false)).toMatchObject({ selfComplete: true, assigned: sign * 30, canSplit: true, complete: false });
    expect(row.evaluate(true, { assigned: sign * 20, complete: true }, [], [], false)).toMatchObject({ assigned: sign * 50, complete: true, exceedsBudget: false });
    expect(row.evaluate(true, { assigned: sign * 21, complete: true }, [], [], false)).toMatchObject({ assigned: sign * 51, exceedsBudget: true });
  });

  it('rejects completion when the category XP limit is exceeded', () => {
    const row = new XpAllocationRow();
    row.limit = 50;
    row.options = [{ Stat: 'trait:wealth' }];
    row.quantity = 50;
    const result = row.evaluate(true, undefined, [{ Stat: 'trait:wealth', Quantity: 50 }], [{ Kind: 'trait', Limit: 40 }], false);
    expect(result).toMatchObject({ groupLimitsExceeded: true, complete: false });
  });
});
