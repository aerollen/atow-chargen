import { describe, expect, it } from 'vitest';
import { evaluate } from './evaluate';
import { Rules } from './rules';
import { bundledRules } from './rules-files';
import { Requirement } from './rules-data';
import { TagRegistry } from './tags/tags';
import { Affiliation } from '../chargen/stages/affiliation';
import { invalidProtoMechTraining } from '../chargen/stages/stage';

const rules = new Rules(bundledRules);
const year = rules.year(3080)!;
const permitted = (requirement: Parameters<typeof evaluate>[0], clan: `affiliation:${string}`, campaign?: number) =>
  evaluate(requirement, { registry: rules.tags, tags: ['location:clan', 'caste:aerospace', clan], known: 'all', years: { campaign } });

// Golden Century p. 19, Notes: no ProtoMech skills or Fields, including optional training.
describe('Golden Century training', () => {
  it.each([2800, 2818, 2819, 2820, 2871, 2950])('excludes ProtoMech Fields from available Sibko paths in %i', campaign => {
    const entry = rules.year(campaign)!;
    const sibkos = rules.modules(entry, 2, campaign, true).filter(m => m.Id.endsWith('-sibko'));
    expect(sibkos).toHaveLength(campaign < 2819 ? 1 : 2);
    for (const sibko of sibkos) {
      const fields = sibko.Options.flatMap(option => option.FieldAwards?.map(grant => grant.Field) ?? []);
      expect(fields).not.toContain('field:clan-protomech-warrior');
      expect(fields).toContain('field:clan-aerospace-warrior');
      expect(sibko.Options.some(o => o.Id.startsWith('protomech'))).toBe(false);
      // Core p. 85 supplies the grant; the Digest gives no separate Fighter Pilot list.
      const aerospace = sibko.Options.find(o => o.Id === 'aerospace')!;
      const Quantity = sibko.Id === 'module-2:freeborn-sibko' ? 50 : 80;
      expect(aerospace.Experience).toEqual(expect.arrayContaining([
        { Stat: 'skill:gunnery', Params: { subskill: 'aerospace' }, Quantity },
        { Stat: 'skill:navigation', Params: { subskill: 'space' }, Quantity },
        { Stat: 'skill:piloting', Params: { subskill: 'aerospace' }, Quantity },
        { Stat: 'skill:sensor-operations', Quantity },
        { Stat: 'skill:tactics', Params: { subskill: 'space' }, Quantity }
      ]));
    }
    expect(rules.fields(entry).some(f => f.Id === 'field:clan-protomech-warrior')).toBe(false);
  });

  it.each(['explorer', 'dark-caste'])('limits %s specialties only for opted-in campaigns', id => {
    const choices = (enabled: boolean) => rules.modules(rules.year(2799)!, 4, 2800, enabled)
      .find(m => m.Id === 'module-4:' + id)!.Experience.flatMap(e => 'Or' in e ? e.Or : []);
    for (const Stat of id === 'explorer' ? ['skill:piloting'] : ['skill:piloting', 'skill:gunnery']) {
      const proto = { Stat, Params: { subskill: 'protomech' } };
      expect(choices(true)).not.toContainEqual(proto);
      expect(choices(true)).toContainEqual({ Stat, Params: { subskill: 'mech' } });
      expect(choices(false)).toContainEqual(proto);
    }
  });
});

describe('ProtoMech training eligibility', () => {
  it.each(['skill:piloting', 'skill:gunnery'] as const)('checks optional %s training without blocking losses or other specialties', Stat => {
    const award = { Stat, Params: { subskill: 'protomech' }, Quantity: 25 };
    const ctx = { registry: rules.tags, tags: ['subaffiliation:clan-wolf'] as const, known: 'all' as const, years: { module: 3081 } };
    expect(invalidProtoMechTraining([award], ctx)).toBe(true);
    expect(invalidProtoMechTraining([award], { ...ctx, years: { module: 3080 } })).toBe(false);
    expect(invalidProtoMechTraining([award], { ...ctx, tags: ['subaffiliation:clan-nova-cat'] })).toBe(false);
    expect(invalidProtoMechTraining([{ ...award, Quantity: -25 }, { ...award, Params: { subskill: 'mech' } }], ctx)).toBe(false);
  });

  it.each([3079, 3080, 3081, 3082])('checks the training year independently of a 3090 campaign (%i)', training => {
    const start = rules.year(training)!;
    const options = rules.modules(start, 2).find(m => m.Id === 'module-2:trueborn-sibko')!.Options;
    const standard = options.find(o => o.Id === 'protomech')!.Prereq!;
    const advanced = options.find(o => o.Id === 'protomech-advanced')!.Prereq!;
    const pilot = rules.modules(start, 4).find(m => m.Id === 'module-4:protomech-pilot-training')!;
    const field = rules.fields(start).find(f => f.Id === 'field:clan-protomech-warrior')!;
    for (const req of [standard, advanced, pilot.Prereq!, field.Prereq!])
      expect(permitted(req, 'affiliation:clan-blood-spirit', 3090) !== false).toBe(training <= 3080);
    for (const clan of ['affiliation:clan-hells-horses', 'affiliation:clan-snow-raven'] as const) {
      for (const req of [standard, pilot.Prereq!, field.Prereq!]) expect(permitted(req, clan, 3090)).not.toBe(false);
      expect(permitted(advanced, clan, 3090)).toBe(false);
    }
    expect(pilot.Tags).toContain(field.Id);
    expect(pilot.Experience.filter(entry => entry.Quantity === 25)).toEqual(field.Skills.map(skill => ({ ...skill, Quantity: 25 })));
  });

  it('allows the bundled Nova Cat origin for standard training, not the narrower core Pilot module', () => {
    const start = rules.year(3085)!;
    const primary = rules.affiliations(start).find(a => a.Id === 'affiliation:invading-clan')!;
    const subaffiliation = primary.Subaffiliations.find(s => s.Id === 'subaffiliation:clan-nova-cat')!;
    const overlay = subaffiliation.Overlays!.find(o => o.Id === 'caste:aerospace')!;
    const tags = new Affiliation(primary, subaffiliation, overlay).tags();
    const ctx = { registry: rules.tags, tags, known: 'all' as const, years: { campaign: 3095, module: start } };
    const option = rules.modules(start, 2).find(m => m.Id === 'module-2:trueborn-sibko')!.Options.find(o => o.Id === 'protomech')!;
    expect(evaluate(option.Prereq!, ctx)).not.toBe(false);
    expect(evaluate(option.Prereq!, { ...ctx, years: { campaign: 3101, module: start } })).toBe(false);
    expect(evaluate(rules.modules(start, 4).find(m => m.Id === 'module-4:protomech-pilot-training')!.Prereq!, ctx)).toBe(false);
    expect(subaffiliation.Experience).toContainEqual({ Stat: 'attribute:edge', Quantity: 125 });
  });

  it.each([3062, 3076])('keeps naval schooling optional for both Sibkos with Snow Raven caste XP in %i', campaignYear => {
    const origin = rules.affiliations(rules.year(3050)!, { birthYear: 3050, campaignYear })
      .find(a => a.Id === (campaignYear === 3062 ? 'affiliation:homeworld-clan' : 'affiliation:invading-clan'))!;
    const raven = origin.Subaffiliations.find(s => s.Label === 'Snow Raven')!;
    for (const id of ['caste:aerospace', 'caste:aerospace-naval']) {
      const overlay = raven.Overlays!.find(o => o.Id === id)!;
      const tags = new Affiliation(origin, raven, overlay).tags();
      expect(tags).toContain('caste:aerospace');
      for (const kind of ['freeborn', 'trueborn']) {
        const options = rules.modules(rules.year(3060)!, 2).find(m => m.Id === `module-2:${kind}-sibko`)!.Options;
        const allowed = options.filter(o => o.Id.startsWith('aerospace') && (!o.Prereq ||
          evaluate(o.Prereq, { registry: rules.tags, tags, known: 'all' }) !== false));
        expect(allowed.map(o => o.Id)).toEqual(['aerospace', 'aerospace-dropship', 'aerospace-jumpship', 'aerospace-warship']);
      }
    }
  });

  it.each([3062, 3075])('excludes named Clans and distinguishes Wolf-in-Exile in %i', campaignYear => {
    const clans = rules.affiliations(rules.year(3050)!, { birthYear: 3050, campaignYear })
      .flatMap(parent => parent.Subaffiliations);
    const proto = (name: string) => clans.find(s => s.Label === name)!.Overlays!.find(o => o.Id === 'caste:protomech');
    for (const name of ['Diamond Shark', 'Ghost Bear', 'Steel Viper']) expect(proto(name)).toBeUndefined();
    expect(proto('Wolf')?.Label).toContain('Wolf-in-Exile');
    expect(proto('Jade Falcon')).toBeDefined();
  });
});

describe('ProtoMech dates and prerequisites', () => {
  it('opens training in 3060 but the distinct, shared-XP caste only for play from 3062', () => {
    for (const stage of [3059, 3060, 3061]) {
      const options = rules.modules(rules.year(stage)!, 2).find(m => m.Id === 'module-2:trueborn-sibko')!.Options;
      expect(options.some(o => o.Id === 'protomech')).toBe(stage >= 3060);
    }
    for (const campaignYear of [3061, 3062, 3063]) {
      const raven = rules.affiliations(rules.year(3050)!, { birthYear: 3050, campaignYear })
        .flatMap(parent => parent.Subaffiliations).find(s => s.Label === 'Snow Raven')!;
      const caste = (id: string) => raven.Overlays!.find(o => o.Id === 'caste:' + id);
      expect(!!caste('protomech')).toBe(campaignYear >= 3062);
      if (campaignYear >= 3062) {
        expect(caste('protomech')!.Experience).toEqual(caste('aerospace')!.Experience);
        expect(caste('protomech')!.Experience).not.toEqual(caste('aerospace-naval')!.Experience);
      }
    }
  });

  it('can construct the historical Blood Spirit aerospace origin used by the advanced option', () => {
    const parent = rules.affiliations(rules.year(3060)!).find(item => item.Id === 'affiliation:homeworld-clan')!;
    const subaffiliation = parent.Subaffiliations.find(item => item.Id === 'subaffiliation:clan-blood-spirit')!;
    const overlay = subaffiliation.Overlays!.find(item => item.Id === 'caste:aerospace')!;
    const tags = new Affiliation(parent, subaffiliation, overlay).tags();
    const option = rules.modules(rules.year(3060)!, 2).find(item => item.Id === 'module-2:trueborn-sibko')!.Options.find(item => item.Id === 'protomech-advanced')!;
    expect(evaluate(option.Prereq!, { registry: rules.tags, tags, known: 'all', years: { campaign: 3062 } })).not.toBe(false);
    expect(evaluate(option.Prereq!, { registry: rules.tags, tags, known: 'all', years: { campaign: 3101 } })).not.toBe(false);
  });

  it('restricts standard ProtoMech in the Dark Age by campaign, not module year', () => {
    const option = rules.modules(year, 2).find(m => m.Id === 'module-2:trueborn-sibko')!.Options.find(o => o.Id === 'protomech')!;
    expect(permitted(option.Prereq!, 'affiliation:clan-blood-spirit', 3100)).not.toBe(false);
    expect(permitted(option.Prereq!, 'affiliation:clan-blood-spirit', 3101)).toBe(false);
    expect(permitted(option.Prereq!, 'affiliation:clan-snow-raven', 3135)).not.toBe(false);
    expect(permitted(option.Prereq!, 'affiliation:clan-hells-horses', 3145)).not.toBe(false);
    expect(permitted(option.Prereq!, 'affiliation:clan-blood-spirit', 3146)).not.toBe(false);
  });

  it('applies the same campaign restriction to ProtoMech Pilot Training', () => {
    const module = rules.modules(year, 4).find(m => m.Id === 'module-4:protomech-pilot-training')!;
    expect(permitted(module.Prereq!, 'affiliation:clan-goliath-scorpion', 3101)).toBe(false);
    expect(permitted(module.Prereq!, 'affiliation:clan-goliath-scorpion', 3100)).not.toBe(false);
  });

  it('preserves pre-cutoff advanced Blood Spirit training regardless of campaign year', () => {
    const option = rules.modules(year, 2).find(m => m.Id === 'module-2:trueborn-sibko')!.Options.find(o => o.Id === 'protomech-advanced')!;
    for (const campaign of [3100, 3101, 3135, 3145, 3146, undefined]) {
      expect(permitted(option.Prereq!, 'affiliation:clan-blood-spirit', campaign)).not.toBe(false);
    }
    for (const clan of ['affiliation:clan-hells-horses', 'affiliation:clan-snow-raven'] as const) {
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
