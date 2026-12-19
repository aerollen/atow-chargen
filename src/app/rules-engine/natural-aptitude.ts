import { Catalog, StatRef } from './catalog';
import { XpLedger } from './xp';

/** Natural Aptitude uses 3D6, keeping the best two, for its specific skill instance. */
export function naturalAptitudeApplies(catalog: Catalog, ledger: XpLedger, skill: StatRef): boolean {
  if (!skill.Stat.startsWith('skill:')) return false;
  return ledger.all.some(({ Ref, Xp }) => {
    if (Ref.Stat !== 'trait:natural-aptitude' || Ref.Params?.['skill'] !== skill.Stat || (ledger.level(Ref) ?? 0) <= 0) return false;
    const subtype = Ref.Params?.['subskill'];
    if (typeof subtype === 'string') return skill.Params?.['subskill'] === subtype;
    // Legacy entries naming a parameterized skill do not identify a subtype.
    return !catalog.param(skill.Stat, 'subskill');
  });
}
