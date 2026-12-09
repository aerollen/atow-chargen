import { Catalog, ParamValue, StatId, StatRef, isBinding, isChoice } from './catalog';
import { StatTotals } from './evaluate';

const SKILL_THRESHOLDS = [20, 30, 50, 80, 120, 170, 230, 300, 380, 470, 570] as const;

/** Replaces `{ Bind }` parameters with the values the character's choices supply. Unknown bindings stay. */
export function resolveBindings(ref: StatRef, bindings: Readonly<Record<string, string>>): StatRef {
  if (!ref.Params) return ref;
  let changed = false;
  const params: Record<string, ParamValue> = {};
  for (const [name, value] of Object.entries(ref.Params)) {
    if (isBinding(value) && bindings[value.Bind] !== undefined) {
      params[name] = bindings[value.Bind];
      changed = true;
    } else {
      params[name] = value;
    }
  }
  return changed ? { ...ref, Params: params } : ref;
}

/** Whether a stored stat is one a reference names: same stat, same values, with `{ Choose }` matching anything. */
export function matches(ref: StatRef, stored: StatRef): boolean {
  if (ref.Stat !== stored.Stat) return false;
  for (const [name, value] of Object.entries(ref.Params ?? {})) {
    if (isChoice(value)) continue;
    if (JSON.stringify(stored.Params?.[name]) !== JSON.stringify(value)) return false;
  }
  return true;
}

/**
 * The XP a character has in each stat. Stats are told apart by the catalog's
 * key (stat id plus parameter values), so `Craft/Wood` and `Craft/Metal`
 * are separate entries.
 */
export class XpLedger {
  private readonly entries = new Map<string, { Ref: StatRef, Xp: number }>();

  constructor(private readonly catalog: Catalog) {}

  add(ref: StatRef, xp: number): this {
    const key = this.catalog.key(ref);
    const existing = this.entries.get(key);
    this.entries.set(key, { Ref: existing?.Ref ?? ref, Xp: (existing?.Xp ?? 0) + xp });
    return this;
  }

  /** XP in exactly this stat. */
  xp(ref: StatRef): number {
    return this.entries.get(this.catalog.key(ref))?.Xp ?? 0;
  }

  /** Every stat with XP, in the order first added. */
  get all(): readonly { Ref: StatRef, Xp: number }[] {
    return [...this.entries.values()];
  }

  get total(): number {
    return this.all.reduce((sum, entry) => sum + entry.Xp, 0);
  }

  /** For the evaluator: the XP of every stored stat a reference names. */
  readonly totals: StatTotals = ref => this.all.filter(entry => matches(ref, entry.Ref)).map(entry => entry.Xp);

  /** The level of a stat, applying Fast/Slow Learner and Tech Empathy/Gremlins to skills. */
  level(ref: StatRef): number | undefined {
    const totalXp = this.xp(ref);

    if (ref.Stat.startsWith('skill:')) {
      const thresholds = this.skillThresholds(ref.Stat);
      return thresholds.filter((t) => totalXp >= t).length - 1;
    }

    return this.catalog.level(ref.Stat, totalXp);
  }

  /** XP thresholds for levels 0..10 of a skill, adjusted for learning traits. */
  skillThresholds(skillId: StatId): number[] {
    const multiplier = this.skillCostMultiplier(skillId);
    return SKILL_THRESHOLDS.map((t) => Math.round(t * multiplier));
  }


  /** Excess XP above the current attained level (for Optimization). */
  excessXp(ref: StatRef): number {
    const totalXp = this.xp(ref);
    const currentLevel = this.level(ref);
    if (currentLevel === undefined) return 0;

    if (ref.Stat.startsWith('skill:')) {
      if (currentLevel < 0) return totalXp; // Untrained skill XP can be recovered
      const threshold = this.skillThresholds(ref.Stat)[currentLevel] ?? 0;
      return totalXp - threshold;
    }

    if (ref.Stat.startsWith('attribute:')) {
      const maxLevel = this.maxAttributeLevel(ref.Stat);
      const effectiveLevel = Math.min(currentLevel, maxLevel);
      return totalXp - Math.max(1, effectiveLevel) * 100;
    }

    // Traits (positive or negative)
    return totalXp - currentLevel * 100;
  }

  /** Maximum allowed level for an attribute, accounting for Phenotype and Exceptional Attribute (+1). */
  maxAttributeLevel(attributeId: StatId): number {
    const baseMax = 8; // Adjust here if your Phenotype rules alter specific attribute caps
    return baseMax + (this.hasExceptionalAttribute(attributeId) ? 1 : 0);
  }

  private hasExceptionalAttribute(attributeId: StatId): boolean {
    const traitXp = this.xp({
      Stat: 'trait:exceptional-attribute',
      Params: { attribute: attributeId },
    });
    return (this.catalog.level('trait:exceptional-attribute', traitXp) ?? 0) > 0;
  }
  
  private skillCostMultiplier(skillId: StatId): number {
    let multiplier = 1.0;

    if (this.hasTrait('trait:fast-learner')) multiplier -= 0.2;
    if (this.hasTrait('trait:slow-learner')) multiplier += 0.2;

    if (skillId === 'skill:technician') {
      if (this.hasTrait('trait:tech-empathy')) multiplier -= 0.1;
      if (this.hasTrait('trait:gremlins')) multiplier += 0.1;
    }

    return multiplier;
  }

  private hasTrait(traitId: StatId): boolean {
    const traitXp = this.xp({ Stat: traitId });
    return (this.catalog.level(traitId, traitXp) ?? 0) > 0;
  }
}