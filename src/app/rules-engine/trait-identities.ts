import { Catalog, isResolved, isStatId, StatRef } from './catalog';
import { Award } from './experience';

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
export function validateNaturalAptitude(catalog: Catalog, ref: StatRef): string[] {
  if (ref.Stat !== 'trait:natural-aptitude') return [];
  const skill = ref.Params?.['skill'];
  if (!isResolved(ref) || typeof skill !== 'string' || !isStatId(skill) || !skill.startsWith('skill:'))
    return ['Natural Aptitude requires a specific skill'];
  const subskill = ref.Params?.['subskill'];
  if (catalog.param(skill, 'subskill')?.Required && (typeof subskill !== 'string' || !subskill.trim()))
    return [`Natural Aptitude for ${skill} requires a subskill`];
  return [
    ...catalog.validate(ref, 'Natural Aptitude'),
    ...(typeof subskill === 'string' ? catalog.validate({ Stat: skill, Params: { subskill } }, 'Skill') : []),
  ];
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
