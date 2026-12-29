import { describe, expect, it } from 'vitest';
import { testRules } from '../../../../rules-engine/testing/fixtures';
import { SubaffiliationChoice } from './subaffiliation-choice';

describe('subaffiliation completion', () => {
  const rules = testRules();
  const start = rules.year(rules.years.earliest)!;
  const north = rules.affiliations(start).find(a => a.Id === 'affiliation:north')!;

  it('tracks subaffiliation selection and completion', () => {
    const empty = new SubaffiliationChoice([]);
    expect(empty.isComplete()).toBe(true);

    const choice = new SubaffiliationChoice(north.Subaffiliations);
    expect(choice.isComplete()).toBe(false);

    choice.selectSubaffiliation(north.Subaffiliations[0]);
    expect(choice.subaffiliation()).toBe(north.Subaffiliations[0]);
    expect(choice.isComplete()).toBe(true);
  });
});
