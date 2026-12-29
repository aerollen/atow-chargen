import { describe, expect, it } from 'vitest';
import { evaluate } from './evaluate';
import { Requirement } from './rules-data';
import { Rules } from './rules';
import { bundledRules } from './rules-files';
import { at } from './timeline';
import { XpLedger } from './xp';

const rules = new Rules(bundledRules);
const year = rules.year(3076)!;

/** Extract the specific trait restriction so unrelated prerequisites do not mask it. */
function restriction(req: Requirement, trait: string): Requirement | undefined {
  if ('Stat' in req && req.Stat === trait) return req;
  if ('Not' in req) return restriction(req.Not, trait) ? req : undefined;
  if ('And' in req || 'Or' in req) {
    return ('And' in req ? req.And : req.Or).map(child => restriction(child, trait)).find(Boolean);
  }
  return undefined;
}

function check(req: Requirement, trait: `trait:${string}`, xp: number): boolean | undefined {
  const ledger = new XpLedger(rules.catalog).add({ Stat: trait }, xp);
  return evaluate(req, { registry: rules.tags, tags: [], known: 'all',
    stats: { catalog: rules.catalog, totals: ledger.totals } });
}

const modules = [
  ['module-2:high-school', 'trait:illiterate'],
  ['module-2:preparatory-school', 'trait:illiterate'],
  ['module-2:spacer-family', 'trait:tds'],
  ['module-4:combat-correspondent', 'trait:combat-paralysis'],
  ['module-4:covert-operations', 'trait:combat-paralysis'],
  ['module-4:explorer', 'trait:tds'],
  ['module-4:travel', 'trait:tds']
] as const;

describe('module requirements', () => {
  it('limits Think Tank flexible XP to traits and skills, not attributes', () => {
    const module = rules.modules(year, 4).find(item => item.Id === 'module-4:think-tank')!;
    const pool = module.Experience.find(entry => 'Set' in entry);
    expect(pool && 'Set' in pool && pool.Set.Options).toEqual([{ AnyOf: 'trait' }, { AnyOf: 'skill' }]);
  });

  it('includes both Civilian Job Interest awards', () => {
    const module = rules.modules(year, 4).find(item => item.Id === 'module-4:civilian-job')!;
    expect(module.Experience.filter(entry => 'Stat' in entry && entry.Stat === 'skill:interest')).toEqual([
      { Stat: 'skill:interest', Params: { subskill: { Choose: true } }, Quantity: 50 },
      { Stat: 'skill:interest', Params: { subskill: { Choose: true } }, Quantity: 50 }
    ]);
  });

  it('sets Preparatory School’s aggregate trait cap on its flexible pool', () => {
    const module = rules.modules(year, 2).find(item => item.Id === 'module-2:preparatory-school')!;
    const pool = module.Experience.find(entry => 'Set' in entry);
    expect(pool && 'Set' in pool && pool.Set.GroupLimits).toEqual([{ Kind: 'trait', Limit: 80 }]);
  });

  it.each(modules)('%s excludes the attained %s trait', (id, trait) => {
    const module = rules.modules(year, id.startsWith('module-2:') ? 2 : 4).find(item => item.Id === id)!;
    const req = restriction(module.Prereq!, trait)!;
    expect(req).toBeDefined();
    const fullXp = trait === 'trait:combat-paralysis' ? -400 : -100;
    expect(check(req, trait, 0)).toBe(true);
    expect(check(req, trait, -50)).toBe(true);
    expect(check(req, trait, fullXp)).toBe(false);
  });

  it('does not extend the naval TDS exclusion to combat aerospace pilots (core p. 84)', () => {
    const pilot = rules.fields(year).find(item => item.Id === 'field:pilot-aerospace-combat')!;
    expect(pilot.Prereq).toEqual({ And: [
      { Or: [{ Tag: 'field:basic-training' }, { Tag: 'field:basic-training-naval' }] },
      { Stat: 'attribute:dexterity', Op: '>=', Level: 4 },
      { Stat: 'attribute:reflexes', Op: '>=', Level: 4 }
    ] });
  });

  it.each(['field:basic-training-naval', 'field:marine',
    'field:pilot-warship', 'field:ships-crew', 'field:scout'] as const)('%s excludes its forbidden trait', id => {
    const field = rules.fields(year).find(item => item.Id === id)!;
    const trait = id === 'field:scout' ? 'trait:illiterate' : 'trait:tds';
    const req = restriction(field.Prereq!, trait)!;
    expect(req).toBeDefined();
    expect(check(req, trait, 0)).toBe(true);
    expect(check(req, trait, -100)).toBe(false);
  });
});

describe('training and service', () => {
  it.each(['trait:combat-paralysis', 'trait:glass-jaw', 'trait:lost-limb', 'trait:poor-hearing',
    'trait:poor-vision', 'trait:slow-learner'] as const)('ProtoMech training excludes %s', trait => {
    const module = rules.modules(year, 4).find(item => item.Id === 'module-4:protomech-pilot-training')!;
    const req = restriction(module.Prereq!, trait)!;
    const level = Math.min(...rules.catalog.stat(trait)!.Levels!.map(Math.abs));
    expect(req).toBeDefined();
    expect(check(req, trait, 0)).toBe(true);
    expect(check(req, trait, -100 * level)).toBe(false);
  });

  it('requires EI specifically for both ProtoMech paths', () => {
    const training = rules.modules(year, 4).find(m => m.Id === 'module-4:protomech-pilot-training')!;
    const ei = { Stat: 'trait:implant', Params: { subtype: 'ei-neural' } } as const;
    expect(training.Experience).toContainEqual({ ...ei, Quantity: 150 });
    const field = rules.fields(rules.year(3076)!).find(f => f.Id === 'field:clan-protomech-warrior')!;
    for (const req of [field.Prereq!, training.Prereq!]) {
      const implant = restriction(req, 'trait:implant')!;
      const ledger = new XpLedger(rules.catalog).add({ Stat: 'trait:implant' }, 200)
        .add({ Stat: 'trait:prosthetic' }, 200).add({ Stat: 'trait:implant', Params: { subtype: 'prosthetic' } }, 200);
      const context = { registry: rules.tags, tags: [], known: 'all' as const, stats: { catalog: rules.catalog, totals: ledger.totals } };
      expect(evaluate(implant, context)).toBe(false);
      ledger.add(ei, 200);
      expect(evaluate(implant, context)).toBe(true);
    }
  });

  it.each(['protomech', 'protomech-advanced'] as const)('Trueborn Sibko %s excludes its listed negative traits', option => {
    const module = rules.modules(year, 2).find(item => item.Id === 'module-2:trueborn-sibko')!;
    const branch = module.Options.find(item => item.Id === option)!;
    expect(branch.Experience).toContainEqual({ Stat: 'trait:implant', Params: { subtype: 'ei-neural' }, Quantity: 200 });
    for (const trait of ['trait:combat-paralysis', 'trait:glass-jaw', 'trait:lost-limb',
      'trait:poor-hearing', 'trait:poor-vision'] as const) {
      const req = restriction(branch.Prereq!, trait)!;
      const level = Math.min(...rules.catalog.stat(trait)!.Levels!.map(Math.abs));
      expect(req, trait).toBeDefined();
      expect(check(req, trait, 0), trait).toBe(true);
      expect(check(req, trait, -100 * level), trait).toBe(false);
    }
  });

  it.each(['diamond-shark-warrior-merchant', 'sea-fox-warrior-merchant'] as const)(
    'Merchant option %s excludes TDS', option => {
      const module = bundledRules.modules.Modules.find(item => item.Id === 'module-4:merchant')!;
      const branch = module.Options!.find(item => item.Id === option)!;
      const first = branch.Timeline[0];
      if (!('Add' in first)) throw new Error('Missing initial option');
      const req = restriction(first.Add.Prereq!, 'trait:tds')!;
      expect(req).toBeDefined();
      expect(check(req, 'trait:tds', 0)).toBe(true);
      expect(check(req, 'trait:tds', -100)).toBe(false);
    });

  it.each([
    ['trait:tds', -100, -200], ['trait:lost-limb', -100, -200],
    ['trait:poor-hearing', -100, -200], ['trait:poor-vision', -200, -300]
  ] as const)('ComStar service permits the minimum %s level only', (trait, minimum, worse) => {
    const module = rules.modules(year, 4).find(item => item.Id === 'module-4:comstar-word-of-blake-service')!;
    const req = restriction(module.Prereq!, trait)!;
    expect(req).toBeDefined();
    expect(check(req, trait, 0)).toBe(true);
    expect(check(req, trait, minimum)).toBe(true);
    if (trait !== 'trait:tds') expect(check(req, trait, worse)).toBe(false);
  });

  it('preserves the complete Cloister Training award and adds the Dark Age penalty', () => {
    const entity = bundledRules.modules.Modules.find(item => item.Id === 'module-4:cloister-training')!;
    const before = at(entity.Timeline, rules.year(3100)!)!;
    const after = at(entity.Timeline, rules.year(3101)!)!;
    expect(before.Cost).toBe(700);
    expect(after.Cost).toBe(before.Cost - 100);
    expect(after.Citation).toMatchObject({ Book: 'book:era-report-3145', Page: 193 });
    expect(after.Experience).toEqual([...before.Experience, { Stat: 'trait:reputation', Quantity: -100 }]);
  });
});
