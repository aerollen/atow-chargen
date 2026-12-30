import { describe, expect, it } from 'vitest';
import { bundledRules } from './rules-files';
import { Rules } from './rules';
import { XpLedger } from './xp';
import { validateImplantSlots, validateNaturalAptitude, validateSeaFoxTraitCaps, validateUniqueIdentities } from './trait-identities';

describe('F08 trait identities and restrictions', () => {
  const rules = new Rules(bundledRules);

  it('enforces Implant/Prosthetic per-limb, eye, ear, and full-body slot limits', () => {
    expect(validateImplantSlots(['left-arm', 'right-eye', 'left-ear'])).toEqual([]);
    expect(validateImplantSlots(['full-body', 'left-eye'])).toEqual([]);
    expect(validateImplantSlots(['left-arm', 'left-arm'])).toEqual(['Duplicate implant slot: left-arm']);
    expect(validateImplantSlots(['full-body', 'right-leg'])).toEqual(['Full-body implant already occupies right-leg']);
  });

  it('requires a subskill parameter on Natural Aptitude when the target skill uses subskills', () => {
    expect(validateNaturalAptitude(rules.catalog, {
      Stat: 'trait:natural-aptitude',
      Params: { skill: 'skill:perception' },
      Quantity: 300,
    })).toEqual([]);
    expect(validateNaturalAptitude(rules.catalog, {
      Stat: 'trait:natural-aptitude',
      Params: { skill: 'skill:gunnery' },
      Quantity: 300,
    })).toEqual(['Natural Aptitude for skill:gunnery requires a subskill']);
    expect(validateNaturalAptitude(rules.catalog, {
      Stat: 'trait:natural-aptitude',
      Params: { skill: 'skill:gunnery', subskill: 'mech' },
      Quantity: 300,
    })).toEqual([]);
  });

  it('validates distinct identity parameters for multi-instance traits such as Rank and Alternate ID', () => {
    expect(validateUniqueIdentities([
      { Stat: 'trait:rank', Params: { organization: 'AFFS' }, Quantity: 100 },
      { Stat: 'trait:rank', Params: { organization: 'Mercenary' }, Quantity: 100 },
    ], 'organization')).toEqual([]);
    expect(validateUniqueIdentities([
      { Stat: 'trait:rank', Params: { organization: 'AFFS' }, Quantity: 100 },
      { Stat: 'trait:rank', Params: { organization: 'AFFS' }, Quantity: 100 },
    ], 'organization')).toEqual(['Duplicate trait identity: AFFS']);
  });

  // ER:3145 p. 188: only Clan Sea Fox may possess Property or Extra Income, up to Rank level.
  it('enforces Clan Sea Fox Property and Extra Income Rank caps and excludes other Clans', () => {
    const rank2 = new XpLedger(rules.catalog)
      .add({ Stat: 'trait:rank' }, 200)
      .add({ Stat: 'trait:property' }, 200)
      .add({ Stat: 'trait:extra-income' }, 200);
    expect(validateSeaFoxTraitCaps(rank2, ['location:clan', 'affiliation:clan-sea-fox'])).toEqual([]);

    const overRank = rank2.add({ Stat: 'trait:property' }, 100);
    expect(validateSeaFoxTraitCaps(overRank, ['location:clan', 'affiliation:clan-sea-fox'])).toEqual([
      'Clan Sea Fox Property level (3) cannot exceed Rank level (2)',
    ]);

    const otherClan = new XpLedger(rules.catalog).add({ Stat: 'trait:extra-income' }, 100);
    expect(validateSeaFoxTraitCaps(otherClan, ['location:clan'])).toEqual([
      'Only Clan Sea Fox characters may possess Extra Income',
    ]);

    expect(validateSeaFoxTraitCaps(overRank, ['location:inner-sphere'])).toEqual([]);
  });
});
