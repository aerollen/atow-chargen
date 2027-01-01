import { Catalog, ParamValue, StatId, StatRef, isBinding, isChoice } from './catalog';
import { evaluate, StatTotals } from './evaluate';
import { BirthContext, resolvePhenotype, selectedPhenotype } from './phenotypes';
import { TagRegistry } from './tags/tags';

// Purchasing table (core rules): Fast/Slow Learner modify costs by 20%.
// Tech Empathy and Gremlins affect Technician costs only after character creation
// (A Time of War errata v4.0, p. 2); this engine calculates creation costs.
const LEARNING_MODIFIERS: readonly [StatId, number][] = [
  ['trait:fast-learner', -0.2], ['trait:slow-learner', 0.2],
];

export function skillThresholds(catalog: Catalog, totals: StatTotals, skillId: StatId): number[] {
  const progression = catalog.progression(skillId);
  if (!progression || !('Thresholds' in progression)) return [];
  const modifier = LEARNING_MODIFIERS.reduce((sum, [trait, change]) => {
    const active = totals({ Stat: trait }).some(xp => (catalog.level(trait, xp) ?? 0) !== 0);
    return sum + (active ? change : 0);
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

  constructor(private readonly catalog: Catalog, readonly birth?: BirthContext, private readonly freeXp = 0) {}

  static fromAwards(catalog: Catalog, awards: readonly (StatRef & { Quantity: number })[], birth?: BirthContext, freeXp = 0): XpLedger {
    const ledger = new XpLedger(catalog, birth, freeXp);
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
    const entries = [...this.entries.values()];
    const rules = this.catalog.data.Phenotypes;
    if (rules && !entries.some(entry => entry.Ref.Stat === rules.Selection.Stat)) entries.push({
      Ref: { Stat: rules.Selection.Stat, Params: { [rules.Selection.Param]: rules.Default.replace(/^phenotype:/, '') } }, Xp: 0
    });
    return entries;
  }

  get total(): number {
    return this.all.reduce((sum, entry) => sum + entry.Xp, 0) - this.freeXp;
  }

  /** For the evaluator: the XP of every stored stat a reference names. */
  readonly totals: StatTotals = ref => this.all.filter(entry => matches(ref, entry.Ref)).map(entry => entry.Xp);

  /** The level of a stat, including learning traits and Illiterate skill costs. */
  level(ref: StatRef): number | undefined {
    return ref.Stat.startsWith('attribute:') ? this.attributeState(ref.Stat).effective : statLevel(this.catalog, this.totals, ref, this.xp(ref));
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
      const state = this.attributeState(ref.Stat);
      return totalXp - Math.max(state.purchasedMin, Math.min(state.purchased, state.purchasedMax)) * 100;
    }

    return totalXp - this.catalog.optimizationTargetXp(ref, totalXp);
  }

  get phenotype() {
    const refs = this.all.map(entry => entry.Ref);
    const result = resolvePhenotype(this.catalog, selectedPhenotype(this.catalog, refs), this.birth);
    const selection = this.catalog.data.Phenotypes?.Selection;
    if (selection && new Set(refs.filter(ref => ref.Stat === selection.Stat).map(ref => ref.Params?.[selection.Param])).size > 1) result.problems.push('Multiple birth phenotypes selected');
    return result;
  }

  attributeState(attributeId: StatId) {
    const phenotype = this.phenotype;
    const bounds = phenotype.attributes[attributeId];
    let modifier = bounds?.Modifier ?? 0;
    const purchased = this.catalog.level(attributeId, this.xp({ Stat: attributeId })) ?? 0;
    let adjustment = 0;
    for (const { Ref } of this.all) {
      for (const effect of this.catalog.stat(Ref.Stat)?.AttributeEffects ?? []) {
        const target = typeof effect.Attribute === 'string' ? effect.Attribute : Ref.Params?.[effect.Attribute.Param];
        if (target !== attributeId) continue;
        const condition = effect.When;
        const context = { registry: new TagRegistry([]), tags: [], known: 'all' as const, stats: { catalog: this.catalog, totals: (ref: StatRef) => this.totals(resolveBindings(ref, Object.fromEntries(Object.entries(Ref.Params ?? {}).filter((pair): pair is [string, string] => typeof pair[1] === 'string')))) } };
        if (evaluate(condition, context) === true) {
          adjustment += effect.MaximumAdjustment ?? 0;
          modifier += effect.Modifier ?? 0;
        }
      }
    }
    const effectiveMin = bounds?.Minimum ?? 1;
    const effectiveMax = (bounds?.Maximum ?? Infinity) + adjustment;
    const purchasedMin = Math.max(bounds?.PurchasedMinimum ?? 1, effectiveMin - modifier);
    const purchasedMax = effectiveMax - modifier;
    const problems = [...phenotype.problems];
    if (purchasedMin > purchasedMax) problems.push(attributeId + ': impossible effective bounds');
    if (purchased < purchasedMin) problems.push(attributeId + ': below effective minimum ' + effectiveMin);
    if (this.xp({ Stat: attributeId }) > (this.catalog.xpAtLevel({ Stat: attributeId }, purchasedMax) ?? Infinity)) problems.push(attributeId + ': above effective maximum ' + effectiveMax + '; correct the purchased allocation');
    return { purchasedXp: this.xp({ Stat: attributeId }), purchased, modifier, effective: purchased + modifier, effectiveMin, effectiveMax,
      purchasedMin, purchasedMax,
      source: phenotype.label, problems };
  }

  /** Maximum effective score, not the purchased XP ceiling. */
  maxAttributeLevel(attributeId: StatId): number { return this.attributeState(attributeId).effectiveMax; }
}
