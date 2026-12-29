import { describe, expect, it } from 'vitest';
import { testRules } from '../../../rules-engine/testing/fixtures';
import { Affiliation } from '../affiliation';
import { Schooling } from './schooling';

describe('school eligibility and training', () => {
  const rules = testRules();
  const start = rules.year(rules.years.earliest)!;
  const north = rules.affiliations(start).find(a => a.Id === 'affiliation:north')!;
  const affiliation = new Affiliation(north, north.Subaffiliations[0]);

  it('filters available schools for the entry year and affiliation', () => {
    const schooling = new Schooling(rules);
    const schools = schooling.schools(start, affiliation, { registry: rules.tags, tags: affiliation.tags(), known: 'all' }, affiliation.bindings());

    expect(schools.length).toBeGreaterThan(0);
  });
});
