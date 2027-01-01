import { describe, expect, it } from 'vitest';
import { bundledRules } from './rules-files';
import { Rules } from './rules';
import { validateImplantSlots, validateNaturalAptitude, validateUniqueIdentities } from './trait-identities';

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
    })).toEqual([]);
    expect(validateNaturalAptitude(rules.catalog, {
      Stat: 'trait:natural-aptitude',
      Params: { skill: 'skill:gunnery' },
    })).toEqual(['Natural Aptitude for skill:gunnery requires a subskill']);
    expect(validateNaturalAptitude(rules.catalog, {
      Stat: 'trait:natural-aptitude',
      Params: { skill: 'skill:gunnery', subskill: 'mech' },
    })).toEqual([]);
  });

  it.each([' ', 'unknown'])('rejects invalid Gunnery aptitude subskill "%s"', subskill => {
    expect(validateNaturalAptitude(rules.catalog, {
      Stat: 'trait:natural-aptitude', Params: { skill: 'skill:gunnery', subskill },
    })).not.toEqual([]);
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
});
