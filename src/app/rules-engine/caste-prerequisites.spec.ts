import { describe, expect, it } from 'vitest';
import { evaluate } from './evaluate';
import { fieldAptitudeModifier, resolvePhenotype } from './phenotypes';
import { Rules } from './rules';
import { bundledRules } from './rules-files';
import { Affiliation } from '../chargen/stages/affiliation';

const rules = new Rules(bundledRules);
const year = rules.year(3135)!;
const primary = rules.affiliations(rules.year(3090)!, { birthYear: 3090, campaignYear: 3135 }).find(a => a.Id === 'affiliation:draconis-combine')!;
const subaffiliation = primary.Subaffiliations.find(s => s.Id === 'subaffiliation:nova-cat-district')!;
const tags = (id: string) => new Affiliation(primary, subaffiliation, subaffiliation.Overlays!.find(o => o.Id === `caste:${id}`)!).tags();

describe('TankWarrior', () => {
  const caste = (birthYear: number, campaignYear: number) =>
    rules.affiliations(rules.year(birthYear)!, { birthYear, campaignYear })
      .find(a => a.Id === 'affiliation:invading-clan')?.Subaffiliations
      .find(s => s.Id === 'subaffiliation:clan-hells-horses')?.Overlays?.find(o => o.Id === 'caste:tankwarrior');

  it('uses birth after 3106, not campaign, including older Hell’s Horses', () => {
    for (const birth of [3106, 3107, 3108, 3110, 3111])
      expect(!!caste(birth, 3145)).toBe(birth > 3106);
    expect(caste(3106, 3123)).toBeUndefined();
    expect(caste(3107, 3123)).toBeDefined();
  });

  // Dark Age p. 25 applies the penalty by campaign year.
  it.each([3134, 3135, 3136])('resolves Cavalry aptitude and Reputation in %i', campaign => {
    const birth = campaign - 24;
    const overlay = caste(birth, campaign)!;
    const context = { registry: rules.tags, tags: [overlay.Id, ...(overlay.Tags ?? [])], known: 'all' as const };
    const phenotype = resolvePhenotype(rules.catalog, 'mechwarrior', { year: birth, context });
    expect(phenotype.fieldAptitudeField).toBe('field:clan-cavalry');
    const fields = rules.fields(rules.year(campaign)!);
    const gun = { Stat: 'skill:gunnery', Params: { subskill: 'ground' } } as const;
    for (const skill of [gun, { Stat: 'skill:artillery' } as const])
      expect(fieldAptitudeModifier(phenotype, fields, skill, [gun])).toBe(campaign < 3135 ? 0 : -1);
    for (const subskill of ['mech', 'sea'])
      expect(fieldAptitudeModifier(phenotype, fields, { Stat: 'skill:gunnery', Params: { subskill } }, [gun])).toBe(0);
    const penalties = overlay.Experience.filter(x => 'Stat' in x && x.Stat === 'trait:reputation' && x.Quantity === -50);
    expect(penalties).toHaveLength(campaign < 3135 ? 2 : 1);
  });

  it('reserves the Trueborn Cavalry branch for TankWarriors', () => {
    const module = rules.modules(year, 2).find(m => m.Id === 'module-2:trueborn-sibko')!;
    const branch = module.Options.find(option => option.Id === 'cavalry')!;
    expect(evaluate(branch.Prereq!, { registry: rules.tags, tags: ['caste:mechwarrior'], known: 'all' })).toBe(false);
    expect(evaluate(branch.Prereq!, { registry: rules.tags, tags: ['caste:tankwarrior'], known: 'all' })).toBe(true);
    expect(branch.Citation?.Page).toBe(68);
  });

  it('requires Trueborn and either base phenotype, not advanced Elemental', () => {
    const req = caste(3107, 3135)!.Prereq!;
    for (const phenotype of ['mechwarrior', 'elemental', 'elemental-advanced', 'aerospace', 'normal-human']) {
      for (const trueborn of [false, true]) {
        const allowed = evaluate(req, { registry: rules.tags, tags: [], known: 'all', stats: { catalog: rules.catalog,
          totals: ref => ref.Stat === 'trait:trueborn' ? (trueborn ? [200] : []) :
            ref.Params?.['phenotype'] === phenotype ? [0] : [] } });
        expect(allowed).toBe(trueborn && ['mechwarrior', 'elemental'].includes(phenotype));
      }
    }
  });

  it.each([3134, 3135, 3136])('replaces the base caste and applies the extra penalty in %i', campaign => {
    const overlay = caste(3110, campaign)!;
    expect(overlay.Experience).toEqual([
      { Stat: 'attribute:strength', Quantity: 25 }, { Stat: 'attribute:body', Quantity: 75 },
      { Stat: 'attribute:dexterity', Quantity: 75 }, { Stat: 'attribute:reflexes', Quantity: 25 },
      { Stat: 'attribute:charisma', Quantity: -50 }, { Stat: 'attribute:edge', Quantity: -50 },
      { Stat: 'trait:reputation', Quantity: -50 }, { Stat: 'trait:thick-skinned', Quantity: 75 },
      ...(campaign < 3135 ? [{ Stat: 'trait:reputation', Quantity: -50 }] : [])
    ]);
    expect(evaluate({ Tag: 'caste:warrior' }, { registry: rules.tags, tags: [overlay.Id], known: 'all' })).toBe(true);
  });
});

describe('service eligibility by caste', () => {
  it('permits Scientist Caste Service for scientists, but not technicians or warriors', () => {
    const req = rules.modules(year, 4).find(m => m.Id === 'module-4:scientist-caste-service')!.Prereq!;
    const eligible = (id: string) => evaluate(req, { registry: rules.tags, tags: tags(id), known: 'all' });
    expect(eligible('scientist')).toBe(true);
    expect(eligible('technician')).toBe(false);
    expect(eligible('mechwarrior')).toBe(false);
  });
  it('distinguishes warrior, merchant and scientist category membership', () => {
    const has = (id: string, tag: `caste:${string}`) => evaluate({ Tag: tag }, { registry: rules.tags, tags: tags(id), known: 'all' });
    expect(has('mechwarrior', 'caste:warrior')).toBe(true);
    expect(has('merchant', 'caste:warrior')).toBe(false);
    expect(has('merchant', 'caste:warrior-or-merchant')).toBe(true);
    expect(has('scientist', 'caste:warrior-scientist-or-technician')).toBe(true);
    expect(has('laborer', 'caste:warrior-scientist-or-technician')).toBe(false);
    expect(has('mystic-elemental', 'caste:warrior')).toBe(true);
  });
  it('does not offer Nova Cat the source-restricted advanced and naval sub-castes', () => {
    const ids = subaffiliation.Overlays!.map(option => option.Id);
    expect(ids).not.toContain('caste:elemental-advanced');
    expect(ids).not.toContain('caste:aerospace-naval');
    expect(ids).not.toContain('caste:tankwarrior');
  });
  it('does not impose a phenotype prerequisite on freeborn Sibko', () => {
    const sibko = rules.modules(year, 2).find(m => m.Id === 'module-2:freeborn-sibko')!;
    const containsPhenotype = (value: unknown): boolean => (JSON.stringify(value) ?? '').includes('trait:phenotype');
    expect(containsPhenotype(sibko.Prereq)).toBe(false);
    for (const option of sibko.Options) expect(containsPhenotype(option.Prereq)).toBe(false);
    const trueborn = rules.modules(year, 2).find(m => m.Id === 'module-2:trueborn-sibko')!;
    expect(containsPhenotype(trueborn.Prereq)).toBe(true);
  });
});
