import { describe, expect, it } from 'vitest';
import { bundledRules } from './rules-files';
import { applicable, expandExperience } from './experience';
import { Rules } from './rules';
import { XpLedger } from './xp';
import {
  antiBlakistEffect,
  elstarPackage,
  exchangeVehicleTrait,
  isElstarEligible,
  republicEnclaveWarriorCost,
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

  it('exchanges Vehicle trait XP for equivalent Citizenship and/or Property XP (FM:3085 p. 242)', () => {
    const base = [
      { Stat: 'attr:str' as const, Quantity: 100 },
      { Stat: 'trait:vehicle' as const, Quantity: 200 },
    ];
    expect(exchangeVehicleTrait(base, 150, 50)).toEqual([
      { Stat: 'attr:str', Quantity: 100 },
      { Stat: 'trait:citizenship', Quantity: 150 },
      { Stat: 'trait:property', Quantity: 50 },
    ]);
    expect(() => exchangeVehicleTrait(base, 100, 50)).toThrow(/equivalent/);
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

  // ER:3145 p. 188: 175 XP for warrior-caste Clan characters born in a Republic enclave.
  it('computes 175 XP Republic enclave warrior cost in ER:3145', () => {
    expect(republicEnclaveWarriorCost(3145, ['caste:mechwarrior'], rules.tags, true)).toBe(175);
    expect(republicEnclaveWarriorCost(3145, ['caste:merchant'], rules.tags, true)).toBe(150);
    expect(republicEnclaveWarriorCost(3145, ['caste:mechwarrior'], rules.tags, false)).toBe(150);
    expect(republicEnclaveWarriorCost(3085, ['caste:mechwarrior'], rules.tags, true)).toBe(150);
  });

  // ER:3145 p. 188: Ghost Bear, Jade Falcon, and Wolf Trueborn born outside Republic enclaves after 3105 may be Elstars.
  it('checks Elstar eligibility and returns the 100 XP Elstar package', () => {
    const trueborn = new XpLedger(rules.catalog).add({ Stat: 'trait:trueborn' }, 200);
    const freeborn = new XpLedger(rules.catalog);
    expect(isElstarEligible(3105, ['affiliation:clan-jade-falcon'], false, trueborn)).toBe(false);
    expect(isElstarEligible(3106, ['affiliation:clan-jade-falcon'], false, trueborn)).toBe(true);
    expect(isElstarEligible(3106, ['affiliation:clan-ghost-bear'], false, trueborn)).toBe(true);
    expect(isElstarEligible(3106, ['affiliation:clan-wolf'], false, trueborn)).toBe(true);
    expect(isElstarEligible(3106, ['affiliation:clan-hells-horses'], false, trueborn)).toBe(false);
    expect(isElstarEligible(3106, ['affiliation:clan-jade-falcon'], true, trueborn)).toBe(false);
    expect(isElstarEligible(3106, ['affiliation:clan-jade-falcon'], false, freeborn)).toBe(false);

    const pkg = elstarPackage(rules);
    expect(pkg.cost).toBe(100);
    expect(pkg.experience).toContainEqual({ Stat: 'trait:reputation', Quantity: 100 });
    expect(pkg.experience).toContainEqual({ Stat: 'trait:unattractive', Quantity: -50 });
    expect(pkg.experience).toContainEqual({ Or: [{ Stat: 'trait:enemy' }, { Stat: 'trait:dark-secret' }], Quantity: -100 });
  });
});
