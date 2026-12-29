import { describe, expect, it } from 'vitest';
import type { Requirement } from '../../rules-engine/rules-data';
import { Rules } from '../../rules-engine/rules';
import { bundledRules } from '../../rules-engine/rules-files';
import { testRules, year } from '../../rules-engine/testing/fixtures';
import { Affiliation } from './affiliation';
import { Stage } from './stage-model';

describe('stage choices and awards', () => {
  const rules = testRules();
  const start = rules.year(rules.years.earliest)!;
  const north = rules.affiliations(start).find(a => a.Id === 'affiliation:north')!;
  const affiliation = new Affiliation(north, north.Subaffiliations[0]);

  it('computes bindings, context, available choices, remaining prerequisites, and shown experience', () => {
    const stage = new Stage(rules, () => affiliation, () => ['trait:citizen'], () => ({
      birth: start,
      module: start,
      campaign: start,
    }));

    expect(stage.bindings()).toEqual(affiliation.bindings());
    expect(stage.context().tags).toEqual(expect.arrayContaining(['affiliation:north', 'trait:citizen']));
    expect(stage.context().years).toEqual({ birth: start, module: start, campaign: start });

    const choices: { id: string; Prereq?: Requirement }[] = [
      { id: 'open' },
      { id: 'citizen', Prereq: { Tag: 'trait:citizen' } },
      { id: 'blocked', Prereq: { Tag: 'trait:noble' } },
    ];
    expect(stage.available(choices).map(c => c.id)).toEqual(['open', 'citizen']);
    expect(stage.remaining({ Tag: 'trait:citizen' })).toBeUndefined();
    expect(stage.remaining({ Stat: 'attr:str', Op: '>=', Level: 5 })).toEqual({ Stat: 'attr:str', Op: '>=', Level: 5 });
    expect(stage.shown([{ Stat: 'attr:str', Quantity: 10 }])).toEqual([{ Stat: 'attr:str', Quantity: 10 }]);
  });

  it('flags invalid post-3080 ProtoMech training', () => {
    const bundled = new Rules(bundledRules);
    const stage = new Stage(bundled, () => affiliation, () => [], () => ({
      birth: bundled.year(3060),
      module: bundled.year(3085),
      campaign: bundled.year(3090),
    }));

    expect(stage.trainingProblem([
      { Stat: 'skill:gunnery', Params: { subskill: 'protomech' }, Quantity: 10 },
    ])).toContain('ProtoMech');
  });
});
