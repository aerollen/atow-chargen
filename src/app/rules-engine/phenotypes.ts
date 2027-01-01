import type { Catalog, StatId, StatRef } from './catalog';
import { evaluate, EvaluationContext } from './evaluate';
import type { Citation, Requirement, TimelineEntity } from './rules-data';
import type { Field } from './rules';
import { matches } from './xp';
import { at } from './timeline';
import { Year } from './year';

export type AttributeBounds = { Modifier: number, Minimum: number, Maximum: number, PurchasedMinimum?: number };
export type AttributeEffect = { Citation?: Citation, Attribute: StatId | { Param: string }, Modifier?: number, MaximumAdjustment?: number, When: Requirement };
export type PhenotypeInfo = {
  Label: string, Citation?: Citation, Eligibility?: Requirement,
  Attributes: Partial<Record<StatId, AttributeBounds>>,
  BonusTraits?: StatRef[], FieldAptitude?: string, FieldAptitudeField?: string, BonusRulesUnverified?: boolean,
  Variants?: { When: Requirement, Attributes: Partial<Record<StatId, AttributeBounds>> }[]
};
export type PhenotypeRules = { Default: string, Selection: { Stat: StatId, Param: string }, Entities: TimelineEntity<PhenotypeInfo>[] };
export type BirthContext = { year: number, context: EvaluationContext };
export type PhenotypeResolution = { id: string, label: string, from?: number, birthYear: number, attributes: Partial<Record<StatId, AttributeBounds>>, bonusTraits: StatRef[], bonusRulesUnverified: boolean, fieldAptitude?: string, fieldAptitudeField?: string, aptitudeSuppressed?: boolean, problems: string[], citation?: Citation };

/** Only birth facts enter this path. Current affiliation/campaign year never do. */
export function resolvePhenotype(catalog: Catalog, selected?: string, birth?: BirthContext): PhenotypeResolution {
  const rules = catalog.data.Phenotypes;
  const value = selected ?? rules?.Default ?? '';
  const id = value.includes(':') ? value : `phenotype:${value}`;
  const entity = rules?.Entities.find(entity => entity.Id === id);
  // Undated catalog previews use the latest definition, not the first experimental generation.
  const year = birth?.year ?? entity?.Timeline.at(-1)?.From ?? 0;
  const info = entity && at(entity.Timeline, year as Year);
  const defaultEntity = rules?.Entities.find(entry => entry.Id === rules.Default || entry.Id === 'phenotype:' + rules.Default);
  const defaultInfo = defaultEntity && at(defaultEntity.Timeline, year as Year);
  const result: PhenotypeResolution = {
    id, label: info?.Label ?? id, birthYear: year,
    from: entity?.Timeline.filter(event => event.From <= year).at(-1)?.From,
    attributes: { ...defaultInfo?.Attributes, ...info?.Attributes }, bonusTraits: info?.BonusTraits ?? [], bonusRulesUnverified: !info || !!info.BonusRulesUnverified, fieldAptitude: info?.FieldAptitude, fieldAptitudeField: info?.FieldAptitudeField, problems: [], citation: info?.Citation
  };
  // ER:3145 p. 189 and Dark Age p. 25: keep the base phenotype, never its aptitude.
  if (birth?.context.tags.includes('caste:tankwarrior') && (id === 'phenotype:mechwarrior' || id === 'phenotype:elemental')) {
    result.fieldAptitude = 'Clan Cavalry';
    result.fieldAptitudeField = 'field:clan-cavalry';
    result.aptitudeSuppressed = birth.context.tags.includes('rule:early-tankwarrior');
  }
  if (!rules) return result;
  if (!info) { result.problems.push(`${id}: unavailable at birth in ${year} (missing historical definition)`); return result; }
  if (info.BonusRulesUnverified) result.problems.push(`${id}: bonus rules unverified for birth in ${year}`);
  // Eligibility may inspect purchased birth traits, never phenotype-adjusted attributes.
  if (!defaultInfo) result.problems.push('Missing default phenotype definition at birth in ' + year);
  const context = birth && { ...birth.context, years: { ...birth.context.years, birth: birth.year }, stats: birth.context.stats && { ...birth.context.stats, level: undefined } };
  if (info.Eligibility && context) {
    const eligible = evaluate(info.Eligibility, context);
    if (eligible !== true) result.problems.push(eligible === false ? id + ': birth origin is not eligible' : id + ': birth eligibility unresolved');
  }
  const variants = (info.Variants ?? []).filter(variant => context && evaluate(variant.When, context) === true);
  if (variants.length > 1) result.problems.push(`${id}: ambiguous overlapping birth variants`);
  else if (variants.length === 1) Object.assign(result.attributes, variants[0].Attributes);
  for (const [attribute, bounds] of Object.entries(result.attributes)) {
    if (!catalog.statsOfKind('attribute').some(stat => stat.Id === attribute)) result.problems.push(`${id}: invalid attribute '${attribute}'`);
    if (!bounds || impossibleBounds(bounds))
      result.problems.push(`${id}: impossible bounds for ${attribute}`);
  }
  return result;
}

/** TN modifier for a concrete skill instance; unresolved field identities do not match. */
export function fieldAptitudeModifier(phenotype: PhenotypeResolution, fields: readonly Field[], skill: StatRef, chosenSkills?: readonly StatRef[]): number | undefined {
  if (phenotype.bonusRulesUnverified) return undefined;
  if (!phenotype.fieldAptitude || phenotype.aptitudeSuppressed) return 0;
  const field = fields.find(item => item.Id === phenotype.fieldAptitudeField);
  if (!field) return undefined;
  let unresolved = false;
  for (const entry of field.Skills) {
    const options = 'Or' in entry ? entry.Or : 'Pick' in entry ? entry.Pick.Options : [entry];
    for (const option of options) {
      const matched = 'AnyOf' in option ? skill.Stat.startsWith(option.AnyOf + ':') : matches(option, skill);
      if (!matched) continue;
      const choice = 'Or' in entry || 'Pick' in entry || 'AnyOf' in option || Object.values(option.Params ?? {}).some(value => typeof value !== 'string');
      if (!choice) return -1;
      if (!chosenSkills) unresolved = true;
      else if (chosenSkills.some(chosen => matches(chosen, skill) && matches(skill, chosen))) return -1;
    }
  }
  return unresolved ? undefined : 0;
}

/** Effective bounds must leave at least one legal purchased score. */
export function impossibleBounds(bounds: AttributeBounds): boolean {
  return bounds.Minimum > bounds.Maximum || Math.max(bounds.PurchasedMinimum ?? 1, bounds.Minimum - bounds.Modifier) > bounds.Maximum - bounds.Modifier;
}

export function selectedPhenotype(catalog: Catalog, refs: readonly StatRef[]): string | undefined {
  const selection = catalog.data.Phenotypes?.Selection;
  const values = selection ? refs.filter(ref => ref.Stat === selection.Stat).map(ref => ref.Params?.[selection.Param]).filter(value => typeof value === 'string') : [];
  return values[0];
}
