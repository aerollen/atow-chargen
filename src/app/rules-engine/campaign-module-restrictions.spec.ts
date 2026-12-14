import { describe, expect, it } from 'vitest';
import { evaluate } from './evaluate';
import { Rules } from './rules';
import { bundledRules } from './rules-files';
import { Requirement } from './rules-data';
import { TagRegistry } from './tags/tags';
import { affiliationTags } from '../chargen/stages/affiliation';

const rules = new Rules(bundledRules);
const year = rules.year(3090)!;
const permitted = (requirement: Parameters<typeof evaluate>[0], clan: `affiliation:${string}`, campaign?: number) =>
  evaluate(requirement, { registry: rules.tags, tags: ['location:clan', 'caste:aerospace', clan], known: 'all', years: { campaign } });

describe('campaign-dependent ProtoMech restrictions', () => {
  it('can construct the historical Blood Spirit aerospace origin used by the advanced option', () => {
    const parent = rules.affiliations(rules.year(3060)!).find(item => item.Id === 'affiliation:homeworld-clan')!;
    const subaffiliation = parent.Subaffiliations.find(item => item.Id === 'subaffiliation:clan-blood-spirit')!;
    const overlay = subaffiliation.Overlays!.find(item => item.Id === 'caste:aerospace')!;
    const tags = affiliationTags({ primary: parent, subaffiliation, overlay });
    const option = rules.modules(rules.year(3060)!, 2).find(item => item.Id === 'module-2:trueborn-sibko')!.Options.find(item => item.Id === 'protomech-advanced')!;
    expect(evaluate(option.Prereq!, { registry: rules.tags, tags, known: 'all', years: { campaign: 3062 } })).not.toBe(false);
    expect(evaluate(option.Prereq!, { registry: rules.tags, tags, known: 'all', years: { campaign: 3101 } })).toBe(false);
  });
  it.each(['protomech', 'protomech-advanced'])('restricts %s in the Dark Age by campaign, not module year', id => {
    const option = rules.modules(year, 2).find(m => m.Id === 'module-2:trueborn-sibko')!.Options.find(o => o.Id === id)!;
    expect(permitted(option.Prereq!, 'affiliation:clan-blood-spirit', 3100)).not.toBe(false);
    expect(permitted(option.Prereq!, 'affiliation:clan-blood-spirit', 3101)).toBe(false);
    if (id === 'protomech') {
      expect(permitted(option.Prereq!, 'affiliation:clan-snow-raven', 3135)).not.toBe(false);
      expect(permitted(option.Prereq!, 'affiliation:clan-hells-horses', 3145)).not.toBe(false);
    } else expect(permitted(option.Prereq!, 'affiliation:clan-snow-raven', 3135)).toBe(false);
    expect(permitted(option.Prereq!, 'affiliation:clan-blood-spirit', 3146)).not.toBe(false);
  });
  it('applies the same campaign restriction to ProtoMech Pilot Training', () => {
    const module = rules.modules(year, 4).find(m => m.Id === 'module-4:protomech-pilot-training')!;
    expect(permitted(module.Prereq!, 'affiliation:clan-goliath-scorpion', 3101)).toBe(false);
    expect(permitted(module.Prereq!, 'affiliation:clan-goliath-scorpion', 3100)).not.toBe(false);
  });
  it('preserves the conflicting advanced training restrictions for each single Clan affiliation', () => {
    const option = rules.modules(year, 2).find(m => m.Id === 'module-2:trueborn-sibko')!.Options.find(o => o.Id === 'protomech-advanced')!;
    for (const clan of ['affiliation:clan-blood-spirit', 'affiliation:clan-hells-horses', 'affiliation:clan-snow-raven'] as const) {
      expect(permitted(option.Prereq!, clan, 3135)).toBe(false);
    }
  });
  it('keeps the campaign era unknown when campaign year is missing', () => {
    const ctx = { registry: rules.tags, tags: [], known: 'all' as const };
    expect(evaluate({ Tag: 'era:dark-age', Year: 'campaign' }, ctx)).toBeUndefined();
    expect(evaluate({ Tag: 'caste:warrior' }, ctx)).toBe(false);
    const option = rules.modules(year, 2).find(m => m.Id === 'module-2:trueborn-sibko')!.Options.find(o => o.Id === 'protomech')!;
    expect(permitted(option.Prereq!, 'affiliation:clan-blood-spirit')).toBeUndefined();
    expect(evaluate({ Tag: 'era:dark-age', Year: 'module' }, { ...ctx, years: { module: 3090, campaign: 3135 } })).toBe(false);
    expect(evaluate({ Tag: 'era:dark-age', Year: 'campaign' }, { ...ctx, years: { module: 3090, campaign: 3135 } })).toBe(true);
  });
  it('supports Or across independently overlapping eras', () => {
    const registry = new TagRegistry([
      { Id: 'era:a', Label: 'A', Years: [{ From: 1, Through: 20 }] },
      { Id: 'era:b', Label: 'B', Years: [{ From: 10, Through: 30 }] }
    ]);
    const req: Requirement = { Or: [{ Tag: 'era:a', Year: 'birth' }, { Tag: 'era:b', Year: 'birth' }] };
    for (const birth of [5, 15, 25]) expect(evaluate(req, { registry, tags: [], known: 'all', years: { birth } })).toBe(true);
    expect(evaluate(req, { registry, tags: [], known: 'all', years: { birth: 31 } })).toBe(false);
  });
});
