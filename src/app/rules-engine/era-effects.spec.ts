import { describe, expect, it } from 'vitest';
import { bundledRules } from './rules-files';
import { applicable, expandExperience } from './experience';
import { XpLedger } from './xp';
import { Rules } from './rules';
import {
  antiBlakistEffect,
  elstarPackage,
  exchangeVehicleTrait,
} from './era-effects';

describe('F09 character-wide triggered era effects', () => {
  const rules = new Rules(bundledRules);

  it('grants FM:3085 anti-Blakist Compulsion at -1 or -2 TP with matching freeXp offset', () => {
    expect(antiBlakistEffect(rules.catalog, -1)).toEqual({
      award: { Stat: 'trait:compulsion', Params: { trigger: 'Hate Word of Blake' }, Quantity: -100 },
      freeXp: -100,
    });
    expect(antiBlakistEffect(rules.catalog, -2)).toEqual({
      award: { Stat: 'trait:compulsion', Params: { trigger: 'Hate Word of Blake' }, Quantity: -200 },
      freeXp: -200,
    });
  });

  it.each([-1, -2] as const)('keeps a GM-assigned %i TP Compulsion XP-neutral', level => {
    const { award, freeXp } = antiBlakistEffect(rules.catalog, level);
    const ledger = XpLedger.fromAwards(rules.catalog, [award], undefined, freeXp);
    expect(ledger.level(award)).toBe(level);
    expect(ledger.total).toBe(0);
  });

  it('exchanges Vehicle Level XP without consuming Custom Vehicle (FM:3085 p. 242)', () => {
    const base = [
      { Stat: 'trait:custom-vehicle' as const, Quantity: 100 },
      { Stat: 'trait:vehicle-level' as const, Quantity: 250 },
      { Stat: 'trait:vehicle-level' as const, Quantity: -50 },
    ];
    expect(() => exchangeVehicleTrait([base[0]], 0, 0)).toThrow(/equivalent/);
    const exchanged = exchangeVehicleTrait(base, 150, 50);
    expect(exchanged).toEqual([
      base[0],
      { Stat: 'trait:citizenship', Quantity: 150 },
      { Stat: 'trait:property', Quantity: 50 },
    ]);
    expect(XpLedger.fromAwards(rules.catalog, exchanged).total).toBe(XpLedger.fromAwards(rules.catalog, base).total);
    expect(() => exchangeVehicleTrait(base, 100, 50)).toThrow(/equivalent/);
    expect(() => exchangeVehicleTrait(base, 200, 50)).toThrow(/equivalent/);
  });

  it('charges League Nobility only under the applicable package', () => {
    for (const [year, label, penalty] of [
      [3076, 'Free Worlds League', 0], [3086, 'Former Free Worlds League', -150],
      [3145, 'Free Worlds League', -100], [3145, 'Former Free Worlds States', 0]
    ] as const) {
      const date = rules.year(year)!;
      const origin = rules.affiliations(date).find(a => a.Label === label)!;
      const entries = rules.modules(date, 1).find(m => m.Id === 'module-1:nobility')!.Experience;
      const awards = applicable(expandExperience(entries), { registry: rules.tags, tags: [origin.Id, ...origin.Tags ?? []], known: 'all' });
      expect(awards.filter(a => 'Stat' in a && a.Stat === 'trait:reputation').map(a => a.Quantity))
        .toEqual(penalty ? [175, penalty] : [175]);
    }
  });

  it('returns the 100 XP Elstar package (ER:3145 p. 189)', () => {
    const pkg = elstarPackage(rules);
    expect(pkg.cost).toBe(100);
    expect(pkg.experience).toContainEqual({ Stat: 'trait:reputation', Quantity: 100 });
    expect(pkg.experience).toContainEqual({ Stat: 'trait:unattractive', Quantity: -50 });
    expect(pkg.experience).toContainEqual({ Or: [{ Stat: 'trait:enemy' }, { Stat: 'trait:dark-secret' }], Quantity: -100 });
  });
});
