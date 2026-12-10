import { Catalog, ParamValue, StatId, StatRef, isBinding, isChoice } from './catalog';
import type { StatTotals } from './evaluate';

// Purchasing table (core rules): Fast/Slow Learner modify costs by 20%.
const LEARNING_MODIFIERS: readonly [StatId, number, StatId?][] = [
  ['trait:fast-learner', -0.2], ['trait:slow-learner', 0.2],
  ['trait:tech-empathy', -0.1, 'skill:technician'], ['trait:gremlins', 0.1, 'skill:technician'],
];

export function skillThresholds(catalog: Catalog, totals: StatTotals, skillId: StatId): number[] {
  const progression = catalog.progression(skillId);
  if (!progression || !('Thresholds' in progression)) return [];
  const modifier = LEARNING_MODIFIERS.reduce((sum, [trait, change, skill]) => {
    const active = totals({ Stat: trait }).some(xp => (catalog.level(trait, xp) ?? 0) !== 0);
    return sum + (active && (!skill || skill === skillId) ? change : 0);
  }, 1);
  const illiterate = totals({ Stat: 'trait:illiterate' }).some(xp => (catalog.level('trait:illiterate', xp) ?? 0) < 0);
  return progression.Thresholds.map((threshold, level) => {
    const cost = Math.round(threshold * modifier);
    const rating = catalog.skillRating(skillId, level);
    const surcharge = illiterate && rating &&
      (rating.Attributes.includes('attribute:intelligence') || rating.Complexity.TrainingLevel === 'Advanced');
    // Apply Illiterate once to the modified cost, rounding fractions upward.
    return surcharge ? Math.ceil(cost * 110 / 100) : cost;
  });
}

/** Shared conversion for ledger displays and prerequisite evaluation. */
export function statLevel(catalog: Catalog, totals: StatTotals, ref: StatRef, xp: number): number | undefined {
  if (!ref.Stat.startsWith('skill:')) return catalog.level(ref, xp);
  const thresholds = skillThresholds(catalog, totals, ref.Stat);
  return thresholds.length ? thresholds.filter(threshold => xp >= threshold).length - 1 : undefined;
}

const PHENOTYPE_CAPS: Record<string, Partial<Record<StatId, number>>> = {
  'normal-human': { 'attribute:charisma': 9, 'attribute:edge': 9 },
  aerospace: { 'attribute:strength': 7, 'attribute:body': 7, 'attribute:dexterity': 9, 'attribute:reflexes': 9, 'attribute:intelligence': 9 },
  elemental: { 'attribute:strength': 9, 'attribute:body': 9, 'attribute:dexterity': 7, 'attribute:willpower': 9 },
  mechwarrior: { 'attribute:dexterity': 9, 'attribute:reflexes': 9, 'attribute:charisma': 9 },
};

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

  static fromAwards(catalog: Catalog, awards: readonly (StatRef & { Quantity: number })[]): XpLedger {
    const ledger = new XpLedger(catalog);
    awards.forEach(award => ledger.add(award, award.Quantity));
    return ledger;
  }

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

  /** The level of a stat, including learning traits and Illiterate skill costs. */
  level(ref: StatRef): number | undefined {
    return statLevel(this.catalog, this.totals, ref, this.xp(ref));
  }

  /** Catalog skill thresholds adjusted for learning traits. */
  skillThresholds(skillId: StatId): number[] {
    return skillThresholds(this.catalog, this.totals, skillId);
  }

  /** XP recovered by optimizing to the current positive or next valid negative level. */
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

    return totalXp - this.catalog.optimizationTargetXp(ref, totalXp);
  }

  /** Maximum allowed level for an attribute, accounting for Phenotype and Exceptional Attribute (+1). */
  maxAttributeLevel(attributeId: StatId): number {
    // Phenotype costs 0 XP; presence, not its level, selects the cap table.
    const phenotype = this.all.find(entry => entry.Ref.Stat === 'trait:phenotype')?.Ref.Params?.['phenotype'];
    const caps = PHENOTYPE_CAPS[typeof phenotype === 'string' ? phenotype : 'normal-human'];
    const baseMax = caps?.[attributeId] ?? 8;
    return baseMax + (this.hasExceptionalAttribute(attributeId) ? 1 : 0);
  }

  private hasExceptionalAttribute(attributeId: StatId): boolean {
    const traitXp = this.xp({
      Stat: 'trait:exceptional-attribute',
      Params: { attribute: attributeId },
    });
    return (this.catalog.level('trait:exceptional-attribute', traitXp) ?? 0) > 0;
  }
}
