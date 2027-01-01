import { Rank } from './rank';

describe('grades and training requirements', () => {
  it('exposes grades and training problems', () => {
    expect(new Rank('officer', 4, true).grade).toBe('O1');
    expect(new Rank('enlisted', 12, false).grade).toBe('E12');
    expect(new Rank('officer', 4, false).problem).toBe('Officer rank requires Officer Training.');
    expect(new Rank('enlisted', 13, false).problem).toBe('Enlisted grades end at E12.');
  });

  it('exposes rank selection and the officer threshold to the UI', () => {
    expect(new Rank(undefined, 0, false).visible).toBe(false);
    expect(new Rank('officer', 3, true).visible).toBe(true);
    expect(new Rank('officer', 3, true).needsOfficerRank).toBe(true);
    expect(new Rank('officer', 4, true).needsOfficerRank).toBe(false);
  });

  it('exposes only grades within each rank track', () => {
    expect(new Rank('enlisted', 0, false).grade).toBeUndefined();
    expect(new Rank('enlisted', 1, false).grade).toBe('E1');
    expect(new Rank('enlisted', 13, false).grade).toBeUndefined();
    expect(new Rank('officer', 3, true).grade).toBeUndefined();
    expect(new Rank('officer', 15, true).grade).toBe('O12');
    expect(new Rank('officer', 16, true).grade).toBeUndefined();
  });
});
