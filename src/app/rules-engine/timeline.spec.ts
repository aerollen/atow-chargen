import { describe, expect, it } from 'vitest';
import { TimelineEvent } from './rules-data';
import { at, checkTimeline } from './timeline';
import { Year, toYear } from './year';

const year = (value: number): Year => toYear(value, { earliest: 0, latest: 9999 }) ?? fail(value);
const fail = (value: number): never => { throw new Error(`${value} is not a year`); };

type Info = { Label: string, Cost: number, Note?: string };
const events: TimelineEvent<Info>[] = [
  { From: 2400, Add: { Label: 'Thing', Cost: 100, Note: 'first' } },
  { From: 2500, Set: { Cost: 150 }, Unset: ['Note'] },
  { From: 2600, Remove: true },
  { From: 2700, Add: { Label: 'Thing Again', Cost: 90 } }
];

describe('effective state by year', () => {
  it('restores the state effective in an earlier year, including Set and Unset', () => {
    const history: TimelineEvent<Info>[] = [
      ...events.slice(0, 3), { From: 2700, Restore: 2550 }, { From: 2701, Set: { Cost: 175 } },
      { From: 2800, Remove: true }, { From: 2900, Restore: 2700 }
    ];
    expect(checkTimeline(history, ['Label', 'Cost'], 'x')).toEqual([]);
    expect(at(history, year(2699))).toBeUndefined();
    expect(at(history, year(2700))).toEqual({ Label: 'Thing', Cost: 150 });
    expect(at(history, year(2701))).toEqual({ Label: 'Thing', Cost: 175 });
    expect(at(history, year(2900))).toEqual({ Label: 'Thing', Cost: 150 });
  });

  it('rejects Restore while present or from a missing, removed or future year', () => {
    for (const Restore of [2399, 2600, 2699, 2700, 2800]) {
      expect(checkTimeline([...events.slice(0, 3), { From: 2700, Restore }], ['Label'], 'x')).not.toEqual([]);
    }
    expect(checkTimeline([...events, { From: 2800, Restore: 2400 }], ['Label'], 'x')).not.toEqual([]);
  });

  it('folds events up to a year', () => {
    expect(at(events, year(2399))).toBeUndefined();
    expect(at(events, year(2450))).toEqual({ Label: 'Thing', Cost: 100, Note: 'first' });
    expect(at(events, year(2550))).toEqual({ Label: 'Thing', Cost: 150 });
    expect(at(events, year(2650))).toBeUndefined();
    expect(at(events, year(2800))).toEqual({ Label: 'Thing Again', Cost: 90 });
  });

  it('leaves earlier states unchanged', () => {
    at(events, year(2550));
    expect(at(events, year(2450))).toEqual({ Label: 'Thing', Cost: 100, Note: 'first' });
  });

  it('accepts a well-formed timeline', () => {
    expect(checkTimeline(events, ['Label', 'Cost'], 'x')).toEqual([]);
  });

  it('reports a missing opening Add, order, and events that do not fit', () => {
    expect(checkTimeline<Info>([
      { From: 2400, Set: { Label: 'Thing' } },
      { From: 2300, Remove: true },
      { From: 2350, Set: { Cost: 5 } },
      { From: 2360, Add: { Label: 'Thing', Cost: 5 } },
      { From: 2370, Add: { Label: 'Thing', Cost: 6 } }
    ], ['Label', 'Cost'], 'x')).toEqual([
      'x: the first event must be an Add',
      'x: event 1 (2300) is not after the one before it',
      'x: removes in 2300 while not available',
      'x: changes in 2350 while not available; use Add',
      'x: adds in 2370 while already available; use Set'
    ]);
  });
});
