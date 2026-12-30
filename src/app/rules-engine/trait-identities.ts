import { Catalog, StatId } from './catalog';
import { Award } from './experience';
import { TagId } from './tags/tags';
import { XpLedger } from './xp';

export type ImplantLimb = 'left-arm' | 'right-arm' | 'left-leg' | 'right-leg';
export type ImplantSlot = ImplantLimb | 'left-eye' | 'right-eye' | 'left-ear' | 'right-ear' | 'full-body';

const LIMBS = new Set<ImplantSlot>(['left-arm', 'right-arm', 'left-leg', 'right-leg']);

/** Core p. 120: Implant/Prosthetic limits apply per limb, eye and ear; full-body occupies all limbs only. */
export function validateImplantSlots(slots: readonly ImplantSlot[]): string[] {
  const seen = new Set<ImplantSlot>();
  const issues: string[] = [];
  const hasFullBody = slots.includes('full-body');
  for (const slot of slots) {
    if (seen.has(slot)) {
      issues.push(`Duplicate implant slot: ${slot}`);
      continue;
    }
    seen.add(slot);
    if (hasFullBody && LIMBS.has(slot)) {
      issues.push(`Full-body implant already occupies ${slot}`);
    }
  }
  return issues;
}

/** Core p. 121: Natural Aptitude requires one Subskill where the target skill uses subskills. */
export function validateNaturalAptitude(catalog: Catalog, award: Award): string[] {
  if (award.Stat !== 'trait:natural-aptitude') return [];
  const skill = award.Params?.['skill'];
  if (!skill) return [];
  const needsSubskill = catalog.params(skill as StatId).some(([name, domain]) => name === 'subskill' && domain.Required);
  return needsSubskill && !award.Params?.['subskill']
    ? [`Natural Aptitude for ${skill} requires a subskill`]
    : [];
}

/** Core pp. 111, 123: multi-instance traits like Rank and Alternate ID require distinct identities. */
export function validateUniqueIdentities(awards: readonly Award[], paramKey: string): string[] {
  const seen = new Set<string>();
  const issues: string[] = [];
  for (const award of awards) {
    const identity = award.Params?.[paramKey];
    if (!identity) continue;
    if (seen.has(identity)) {
      issues.push(`Duplicate trait identity: ${identity}`);
    } else {
      seen.add(identity);
    }
  }
  return issues;
}

/** ER:3145 p. 188: only Clan Sea Fox may possess Property or Extra Income, capped at Rank level. */
export function validateSeaFoxTraitCaps(ledger: XpLedger, tags: readonly TagId[]): string[] {
  if (!tags.includes('location:clan')) return [];
  const isSeaFox = tags.includes('affiliation:clan-sea-fox');
  const rank = ledger.level({ Stat: 'trait:rank' }) ?? 0;
  const issues: string[] = [];
  for (const [stat, label] of [['trait:property', 'Property'], ['trait:extra-income', 'Extra Income']] as const) {
    const level = ledger.level({ Stat: stat }) ?? 0;
    if (level <= 0) continue;
    if (!isSeaFox) {
      issues.push(`Only Clan Sea Fox characters may possess ${label}`);
    } else if (level > rank) {
      issues.push(`Clan Sea Fox ${label} level (${level}) cannot exceed Rank level (${rank})`);
    }
  }
  return issues;
}
