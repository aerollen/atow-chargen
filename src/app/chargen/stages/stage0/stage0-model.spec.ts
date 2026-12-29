import { describe, expect, it } from 'vitest';
import { testRules } from '../../../rules-engine/testing/fixtures';
import { Affiliation } from '../affiliation';
import { Stage0 } from './stage0-model';

describe('birth traits and languages', () => {
  const rules = testRules();
  const start = rules.year(rules.years.earliest)!;
  const north = rules.affiliations(start).find(a => a.Id === 'affiliation:north')!;
  const birth = new Affiliation(north, north.Subaffiliations[0]);

  it('resolves grantedTags, languages, and phenotypeAward', () => {
    const model = new Stage0(rules, () => birth, () => undefined, () => 'Normal Human');

    expect(model.grantedTags()).toEqual(birth.tags());
    expect(model.languages(birth.bindings())).toEqual(birth.languages(rules, birth.bindings()));
    expect(model.phenotypeAward()).toEqual([]);
    expect(model.experience({ Stat: 'skill:language', Params: { subskill: 'English' }, Quantity: 20 }, [{ Stat: 'attr:str', Quantity: 100 }])).toEqual([
      { Stat: 'skill:language', Params: { subskill: 'English' }, Quantity: 20 },
      { Stat: 'attr:str', Quantity: 100 },
    ]);
  });
});
