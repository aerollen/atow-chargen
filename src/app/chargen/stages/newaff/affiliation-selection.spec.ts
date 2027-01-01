import { describe, expect, it } from 'vitest';
import { testRules } from '../../../rules-engine/testing/fixtures';
import { Affiliation } from '../affiliation';
import { AffiliationSelection } from './affiliation-selection';

describe('available affiliations and bindings', () => {
  const rules = testRules();
  const start = rules.year(rules.years.earliest)!;
  const north = rules.affiliations(start).find(a => a.Id === 'affiliation:north')!;

  it('filters available affiliations and resolves bindings', () => {
    const selection = new AffiliationSelection(rules);
    const available = selection.affiliations(start, { birthYear: start, campaignYear: start }, ['affiliation:north']);

    expect(available.some(a => a.Id === 'affiliation:north')).toBe(false);
    expect(selection.bindings(new Affiliation(north, north.Subaffiliations[0]))).toEqual(
      new Affiliation(north, north.Subaffiliations[0]).bindings(),
    );
  });
});
