import { describe, expect, it } from 'vitest';
import { Rules } from './rules';
import { bundledRules } from './rules-files';
import { evaluate } from './evaluate';
import { applicable } from './experience';
import { XpLedger } from './xp';

// A Time of War transcript: lines 2923–2944, 3170–3268, 3299–3317, 3479–3505.
const rules = new Rules(bundledRules);
const moduleAt = (id: string, year = 3076) => rules.modules(rules.year(year)!, 4).find(item => item.Id === `module-4:${id}`)!;
const choose = { subskill: { Choose: true as const } };
const conditional = (tag: string) => ({ Tag: tag });

describe('Stage 4 source awards', () => {
  it('permits Solaris VII Games after relevant combat training Fields', () => {
    const req = moduleAt('solaris-vii-games').Prereq!;
    for (const tag of ['field:cavalry', 'field:mechwarrior', 'field:pilot-battle-armor', 'field:clan-cavalry', 'field:clan-mechwarrior', 'field:clan-elemental'] as const)
      expect(evaluate(req, { registry: rules.tags, tags: [tag], known: 'all' })).toBe(true);
    expect(evaluate(req, { registry: rules.tags, tags: ['field:doctor'], known: 'all' })).toBe(false);
  });
  it.each([2799, 2951, 3076])('gives Agitator Toughness in %s', year => {
    expect(moduleAt('agitator', year).Experience).toContainEqual({ Stat: 'trait:toughness', Quantity: 80 });
  });
  it('gives Explorer the correct martial and melee awards', () => {
    expect(moduleAt('explorer').Experience).toEqual(expect.arrayContaining([
      { Stat: 'skill:martial-arts', Quantity: 25 }, { Stat: 'skill:melee-weapons', Quantity: 30 }
    ]));
  });
  it('permits a Clan scientist Explorer and rejects other Clan castes', () => {
    const ledger = new XpLedger(rules.catalog);
    const ctx = { registry: rules.tags, known: 'all' as const, stats: { catalog: rules.catalog, totals: ledger.totals } };
    const prereq = moduleAt('explorer').Prereq!;
    expect(evaluate(prereq, { ...ctx, tags: ['location:clan', 'caste:scientist'] })).toBe(true);
    expect(evaluate(prereq, { ...ctx, tags: ['location:clan'] })).toBe(false);
  });
  it.each([2799, 2951, 3076])('uses Covert Operations source cost and awards in %s', year => {
    const module = moduleAt('covert-operations', year);
    expect(module.Cost).toBe(900);
    expect(module.Experience).toEqual(expect.arrayContaining([
      { Stat: 'skill:survival', Params: choose, Quantity: 75 },
      { Stat: 'skill:interrogation', Quantity: 50, If: conditional('affiliation:capellan-confideration') },
      { Stat: 'skill:training', Quantity: 25, If: conditional('affiliation:draconis-combine') },
      { Stat: 'skill:investigation', Quantity: 65, If: conditional('affiliation:federated-suns') },
      { Stat: 'trait:rank', Quantity: 50, If: conditional('affiliation:federated-suns') }
    ]));
  });
  it('uses Organized Crime source awards and conditional Clan restrictions', () => {
    const module = moduleAt('organized-crime');
    const clan = { registry: rules.tags, tags: ['location:clan'] as const, known: 'all' as const };
    expect(evaluate(module.Prereq!, clan)).toBe(false);
    expect(evaluate(module.Prereq!, { ...clan, tags: ['location:clan', 'module-4:dark-caste'] })).toBe(true);
    expect(module.Experience).toEqual(expect.arrayContaining([
      { Stat: 'skill:language', Params: choose, Quantity: 50 },
      { Stat: 'skill:leadership', Quantity: 25 }, { Stat: 'skill:martial-arts', Quantity: 30 },
      { Stat: 'skill:melee-weapons', Quantity: 45 }, { Stat: 'skill:perception', Quantity: 35 },
      { Stat: 'skill:protocol', Params: { subskill: { Bind: 'affiliation' } }, Quantity: 25 },
      { Stat: 'skill:small-arms', Quantity: 75 }, { Stat: 'skill:stealth', Quantity: 35 },
      { Stat: 'skill:streetwise', Params: { subskill: { Bind: 'affiliation' } }, Quantity: 50 }
    ]));
    for (const entry of module.Experience.filter(entry => 'Stat' in entry && entry.Stat.startsWith('trait:'))) {
      expect(entry.If).toEqual({ Not: { Tag: 'location:clan' } });
    }
    expect(module.Experience.filter(entry => 'Set' in entry).map(entry => entry.Quantity)).toEqual([100, 100]);
    const clanAwards = applicable(module.Experience, { ...clan, tags: ['location:clan', 'module-4:dark-caste'] });
    expect(clanAwards.some(entry => 'Stat' in entry && /^(trait|attribute):/.test(entry.Stat))).toBe(false);
    expect(clanAwards.find(entry => 'Set' in entry)).toEqual({ Set: { Options: [{ AnyOf: 'skill' }] }, Quantity: 100 });
  });
});
