import { describe, expect, it } from 'vitest';
import { testRules } from '../../../../rules-engine/testing/fixtures';
import { AffChoice } from './aff-choice';

describe('primary affiliation choices', () => {
  const rules = testRules();
  const start = rules.year(rules.years.earliest)!;
  const north = rules.affiliations(start).find(a => a.Id === 'affiliation:north')!;

  it('tracks primary affiliation selection and optionality', () => {
    const required = new AffChoice([north], false);
    expect(required.isComplete()).toBe(false);
    required.select(north);
    expect(required.selected()).toBe(north);
    expect(required.isComplete()).toBe(true);

    const optional = new AffChoice([north], true);
    expect(optional.isComplete()).toBe(true);
  });
});
