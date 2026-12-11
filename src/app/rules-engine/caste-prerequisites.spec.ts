import { describe, expect, it } from 'vitest';
import { evaluate } from './evaluate';
import { Rules } from './rules';
import { bundledRules } from './rules-files';
import { affiliationTags } from '../chargen/stages/affiliation';

const rules = new Rules(bundledRules);
const year = rules.year(3135)!;
const primary = rules.affiliations(rules.year(3090)!, { birthYear: 3090, campaignYear: 3135 }).find(a => a.Id === 'affiliation:draconis-combine')!;
const subaffiliation = primary.Subaffiliations.find(s => s.Id === 'subaffiliation:nova-cat-district')!;
const tags = (id: string) => affiliationTags({ primary, subaffiliation, overlay: subaffiliation.Overlays!.find(o => o.Id === `caste:${id}`)! });

describe('caste prerequisites', () => {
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
    expect(has('mystic', 'caste:warrior')).toBe(false);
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
