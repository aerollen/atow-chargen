import { describe, expect, it } from 'vitest';
import { naturalAptitudeApplies } from './natural-aptitude';
import { Catalog } from './catalog';
import { bundledRules } from './rules-files';
import { XpLedger } from './xp';

describe('skill and subskill matching', () => {
  it('matches an active aptitude to only its selected skill and subskill', () => {
    const catalog = new Catalog(bundledRules.catalog);
    const ledger = XpLedger.fromAwards(catalog, [
      { Stat: 'trait:natural-aptitude', Params: { skill: 'skill:technician', subskill: 'mechanical' }, Quantity: 500 },
      { Stat: 'trait:natural-aptitude', Params: { skill: 'skill:computers' }, Quantity: 500 }
    ]);
    expect(naturalAptitudeApplies(catalog, ledger, { Stat: 'skill:technician', Params: { subskill: 'mechanical' } })).toBe(true);
    expect(naturalAptitudeApplies(catalog, ledger, { Stat: 'skill:technician', Params: { subskill: 'weapons' } })).toBe(false);
    expect(naturalAptitudeApplies(catalog, ledger, { Stat: 'skill:computers' })).toBe(true);
    const legacy = XpLedger.fromAwards(catalog, [{ Stat: 'trait:natural-aptitude', Params: { skill: 'skill:technician' }, Quantity: 500 }]);
    expect(naturalAptitudeApplies(catalog, legacy, { Stat: 'skill:technician', Params: { subskill: 'mechanical' } })).toBe(false);
    const partial = XpLedger.fromAwards(catalog, [{ Stat: 'trait:natural-aptitude', Params: { skill: 'skill:computers' }, Quantity: 100 }]);
    expect(naturalAptitudeApplies(catalog, partial, { Stat: 'skill:computers' })).toBe(false);
  });
});
