import { describe, expect, it } from 'vitest';
import { testRules } from '../../../rules-engine/testing/fixtures';
import { Affiliation } from '../affiliation';
import { ModuleStage } from './module-stage-model';

describe('module availability', () => {
  const rules = testRules();
  const start = rules.year(rules.years.earliest)!;
  const north = rules.affiliations(start).find(a => a.Id === 'affiliation:north')!;
  const affiliation = new Affiliation(north, north.Subaffiliations[0]);

  it('filters available modules for the stage, year, and context', () => {
    const model = new ModuleStage(rules, () => 1);
    const modules = model.modules(start, { registry: rules.tags, tags: affiliation.tags(), known: 'all' }, affiliation.bindings());

    expect(modules.length).toBeGreaterThan(0);
  });
});
