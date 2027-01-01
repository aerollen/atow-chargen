/*
 * Working with experience entries the way the stages present them: filling
 * bindings, finding the parameters a player still has to choose, offering the
 * values a parameter can take, and turning a finished choice into an award.
 */
import { Catalog, ParamDomain, ParamOption, StatId, StatRef, isBinding, isChoice, phenotypeOptions } from './catalog';
import { EvaluationContext, evaluate } from './evaluate';
import { Experience, ExperienceEntry, FieldSkill, OptionEntry, Requirement } from './rules-data';
import { BirthContext, resolvePhenotype, selectedPhenotype } from './phenotypes';
import { resolveBindings, XpLedger } from './xp';

/** XP the character gets in one stat. Every parameter has a value. */
export type Award = { Stat: StatId, Params?: Record<string, string>, Quantity: number };

/** A change to the XP a widget gives: awards to add and awards to take back. */
export type AwardChange = { add: Award[], remove: Award[] };

/** Values the character's choices supply to `{ Bind }` parameters, by binding id. */
export type Bindings = Readonly<Record<string, string>>;

/** A stat to pick, with the most XP it may take when XP is shared out. */
export type StatOption = StatRef & { Limit?: number };

/* ---------- bindings ---------- */

export function bindRequirement(requirement: Requirement, bindings: Bindings): Requirement {
  if ('And' in requirement) return { ...requirement, And: requirement.And.map(child => bindRequirement(child, bindings)) };
  if ('Or' in requirement) return { ...requirement, Or: requirement.Or.map(child => bindRequirement(child, bindings)) };
  if ('Not' in requirement) return { ...requirement, Not: bindRequirement(requirement.Not, bindings) };
  if ('If' in requirement) {
    const list = (children: readonly Requirement[]) => children.map(child => bindRequirement(child, bindings));
    return {
      ...requirement,
      If: list(requirement.If),
      Then: list(requirement.Then),
      ...(requirement.Else ? { Else: list(requirement.Else) } : {})
    };
  }
  if ('Tag' in requirement) return requirement;
  if ('Sum' in requirement) return { ...requirement, Sum: requirement.Sum.map(ref => resolveBindings(ref, bindings)) };
  return { ...requirement, ...resolveBindings(requirement, bindings) };
}

function bindOption<T extends OptionEntry>(entry: T, bindings: Bindings): T {
  return 'AnyOf' in entry ? entry : { ...entry, ...resolveBindings(entry, bindings) };
}

/** Expand groups before Field insertion so award and saved choice positions stay stable. */
export function expandExperience(entries: readonly ExperienceEntry[]): Experience[] {
  return entries.flatMap(entry => 'Experience' in entry
    ? entry.Experience.map(child => ({ ...child, If: child.If ? { And: [entry.If, child.If] } : entry.If }))
    : [entry]);
}

/** A group shares its condition only within this binding or evaluation pass. */
function sharedCondition<T>(resolve: (condition: Requirement) => T) {
  const results = new Map<Requirement, T>();
  return (condition: Requirement): T => {
    if (!results.has(condition)) results.set(condition, resolve(condition));
    return results.get(condition)!;
  };
}

export function bindExperience(entries: readonly Experience[], bindings: Bindings): Experience[] {
  const bind = sharedCondition(condition => bindRequirement(condition, bindings));
  return entries.map(entry => {
    const condition = entry.If ? { If: bind(entry.If) } : {};
    if ('Or' in entry) return { ...entry, Or: entry.Or.map(ref => resolveBindings(ref, bindings)), ...condition };
    if ('Pick' in entry) {
      return { ...entry, Pick: { ...entry.Pick, Options: entry.Pick.Options.map(option => bindOption(option, bindings)) }, ...condition };
    }
    if ('Set' in entry) return { ...entry, Set: { ...entry.Set, Options: entry.Set.Options.map(option => bindOption(option, bindings)) }, ...condition };
    return { ...entry, ...resolveBindings(entry, bindings), ...condition };
  });
}

/* ---------- conditions and totals ---------- */

/** The entries whose `If` holds in the context, without the `If`. */
export function applicable(entries: readonly Experience[], context: EvaluationContext): Experience[] {
  const applies = sharedCondition(condition => evaluate(condition, context) === true);
  return entries.flatMap(entry => {
    if (!entry.If) return [entry];
    if (!applies(entry.If)) return [];
    return [withoutCondition(entry)];
  });
}

/** The same entry with no `If`. */
export function withoutCondition(entry: Experience): Experience {
  const { Quantity } = entry;
  if ('Or' in entry) return { Or: entry.Or, Quantity };
  if ('Pick' in entry) return { Pick: entry.Pick, Quantity };
  if ('Set' in entry) return { Set: entry.Set, Quantity };
  return { Stat: entry.Stat, ...(entry.Params ? { Params: entry.Params } : {}), Quantity };
}

/** The XP a list of entries is worth: a Pick counts once for each stat picked. */
export function experienceTotal(entries: readonly Experience[]): number {
  return entries.reduce((total, entry) => total + ('Pick' in entry ? entry.Pick.Count : 1) * entry.Quantity, 0);
}

/** Individual Skill options across a Field's fixed awards and choices. */
export function fieldSkillOptions(skills: readonly FieldSkill[], bindings: Bindings): StatRef[] {
  return skills.flatMap(skill =>
    'Or' in skill ? skill.Or : 'Pick' in skill ? skill.Pick.Options.filter((option): option is StatRef => 'Stat' in option) : [skill]
  ).map(skill => resolveBindings(skill, bindings));
}

/** A field's skills as experience, each worth the same XP. */
export function fieldExperience(skills: readonly FieldSkill[], quantity: number): Experience[] {
  return skills.map((skill): Experience => ({ ...skill, Quantity: quantity }));
}

/* ---------- parameters still to choose ---------- */

export type OpenParam = {
  name: string,
  domain: ParamDomain,
  /** For free text: the template the value goes into, where `{}` stands. */
  template?: string,
  exclude?: readonly string[]
};

/** The parameters of a stat that still need a value: `{ Choose }` ones, and required ones left out. */
export function openParams(catalog: Catalog, ref: StatRef): OpenParam[] {
  return catalog.params(ref.Stat).flatMap(([name, originalDomain]) => {
    const skill = ref.Stat === 'trait:natural-aptitude' && name === 'subskill' ? ref.Params?.['skill'] : undefined;
    const domain = typeof skill === 'string' ? catalog.param(skill as StatId, 'subskill') ?? originalDomain : originalDomain;
    const value = ref.Params?.[name];
    if (isChoice(value)) {
      if (Array.isArray(value.Choose) && 'Open' in domain) {
        const { Open: _open, ...base } = domain;
        return [{ name, domain: { ...base, Options: value.Choose.map(option => ({ Id: option, Label: option })) } }];
      }
      return [{
        name,
        domain,
        ...(typeof value.Choose === 'string' ? { template: value.Choose } : {}),
        ...(value.Exclude?.length ? { exclude: value.Exclude } : {})
      }];
    }
    return value === undefined && domain.Required ? [{ name, domain }] : [];
  });
}

/** Every value to offer for a parameter, or undefined when it takes free text. */
export function paramOptions(catalog: Catalog, domain: ParamDomain): ParamOption[] | undefined {
  if ('Options' in domain) return domain.Options;
  if ('Entities' in domain) return phenotypeOptions(catalog.data);
  if ('Ref' in domain) return catalog.statsOfKind(domain.Ref).map(stat => ({ Id: stat.Id, Label: stat.Label }));
  return undefined;
}

export function withParam<T extends StatRef>(ref: T, name: string, value: string): T {
  return { ...ref, Params: { ...ref.Params, [name]: value } };
}

/** Free text put into a parameter's template, if it has one. */
export function fillTemplate(param: OpenParam, text: string): string {
  return param.template ? param.template.replace('{}', text) : text;
}

/** The award for a stat, or undefined while it has parameters left to choose or bind. */
export function toAward(catalog: Catalog, ref: StatRef, quantity: number): Award | undefined {
  if (openParams(catalog, ref).length) return undefined;
  const params: Record<string, string> = {};
  for (const [name, value] of Object.entries(ref.Params ?? {})) {
    if (typeof value !== 'string') return undefined;
    params[name] = value;
  }
  return { Stat: ref.Stat, ...(Object.keys(params).length ? { Params: params } : {}), Quantity: quantity };
}

/** The same award with the opposite amount, to take it back. */
export function negate(award: Award): Award {
  return { ...award, Quantity: -award.Quantity };
}

/* ---------- options ---------- */

/** Every stat a list of option entries stands for. `{ AnyOf }` is every stat of a kind. */
export function expandOptions(catalog: Catalog, entries: readonly OptionEntry[]): StatOption[] {
  return entries.flatMap(entry => {
    const limit = entry.Limit !== undefined ? { Limit: entry.Limit } : {};
    if (!('AnyOf' in entry)) return [entry];
    return catalog.statsOfKind(entry.AnyOf).filter(stat => !entry.Exclude?.includes(stat.Id)).map(stat => ({ Stat: stat.Id, ...limit }));
  });
}


export const OPPOSED_TRAITS: readonly [positive: StatId, negative: StatId][] = [
  ['trait:animal-empathy', 'trait:animal-antipathy'],
  ['trait:attractive', 'trait:unattractive'],
  ['trait:combat-sense', 'trait:combat-paralysis'],
  ['trait:fast-learner', 'trait:slow-learner'],
  ['trait:fit', 'trait:handicap'],
  ['trait:good-hearing', 'trait:poor-hearing'],
  ['trait:good-vision', 'trait:poor-vision'],
  ['trait:gregarious', 'trait:introvert'],
  ['trait:patient', 'trait:impatient'],
  ['trait:tech-empathy', 'trait:gremlins'],
  ['trait:thick-skinned', 'trait:thin-skinned'],
  ['trait:toughness', 'trait:glass-jaw'],
];

export interface OpposedResolutionResult<T extends Award = Award> {
  awards: T[];
  refundedXp: number;
}

export function resolveOpposedTraits<T extends Award>(
  catalog: Catalog,
  awards: readonly T[]
): OpposedResolutionResult<T> {
  let refundedXp = 0;

  // Resolve learning traits first: they determine Language levels below.
  const working = awards;
  const handled = new Set<StatId>();
  const resolvedPairs: T[] = [];

  for (const [posId, negId] of OPPOSED_TRAITS) {
    const posAwards = working.filter((a) => a.Stat === posId);
    const negAwards = working.filter((a) => a.Stat === negId);

    if (posAwards.length === 0 && negAwards.length === 0) continue;

    handled.add(posId);
    handled.add(negId);

    const posXp = posAwards.reduce((sum, a) => sum + a.Quantity, 0);
    const negXp = negAwards.reduce((sum, a) => sum + a.Quantity, 0);

    // If only one side exists, keep its awards as-is (handled in step 3 if negative > 0)
    if (posAwards.length === 0) {
      resolvedPairs.push(...negAwards);
      continue;
    }
    if (negAwards.length === 0) {
      resolvedPairs.push(...posAwards);
      continue;
    }

    const netXp = posXp + negXp;

    if (netXp > 0) {
      resolvedPairs.push(...withAwardTotal(posAwards, netXp));
    } else if (netXp < 0) {
      resolvedPairs.push(...withAwardTotal(negAwards, netXp));
    }
    // netXp === 0 removes both traits
  }

  // Combine untouched awards with resolved pair results
  let combined: T[] = [
    ...working.filter((a) => !handled.has(a.Stat)),
    ...resolvedPairs,
  ];

  // Refund positive negative-trait XP before Language removal can discard it.
  let ledger = XpLedger.fromAwards(catalog, combined);
  const refunds = new Set<string>();
  for (const { Ref, Xp } of ledger.all) {
    if (catalog.isNegativeTrait(Ref.Stat) && Xp > 0) {
      refundedXp += Xp;
      refunds.add(catalog.key(Ref));
    }
  }
  combined = combined.filter(award => !refunds.has(catalog.key(award)));

  // Correct signed out-of-range XP without mutating the original awards.
  ledger = XpLedger.fromAwards(catalog, combined);
  for (const { Ref, Xp } of ledger.all) {
    if (!Ref.Stat.startsWith('trait:')) continue;
    const target = catalog.boundedXp(Ref, Xp);
    if (target === Xp) continue;
    refundedXp += Math.max(0, Xp - target);
    const key = catalog.key(Ref);
    const corrected = withAwardTotal(combined.filter(award => catalog.key(award) === key), target);
    let inserted = false;
    combined = combined.flatMap(award => {
      if (catalog.key(award) !== key) return [award];
      if (inserted) return [];
      inserted = true;
      return corrected;
    });
  }

  // Learning traits are already canceled; check Language while Illiterate is active.
  ledger = XpLedger.fromAwards(catalog, combined);
  if (ledger.all.some(({ Ref }) => Ref.Stat === 'skill:language' && (ledger.level(Ref) ?? -1) >= 4)) {
    combined = combined.filter(award => award.Stat !== 'trait:illiterate');
  }
  return { awards: combined, refundedXp };
}

/** Reduce a group's signed total, retaining surviving entries and their provenance. */
function withAwardTotal<T extends Award>(awards: readonly T[], target: number): T[] {
  let remaining = awards.reduce((sum, award) => sum + award.Quantity, 0) - target;
  const result = awards.flatMap(award => {
    const adjustment = remaining * award.Quantity > 0
      ? Math.sign(remaining) * Math.min(Math.abs(remaining), Math.abs(award.Quantity)) : 0;
    remaining -= adjustment;
    const Quantity = award.Quantity - adjustment;
    return Quantity === 0 ? [] : [{ ...award, Quantity }];
  });
  if (remaining !== 0 && awards.length) result.push({ ...awards[0], Quantity: -remaining });
  return result;
}

export type AutomaticGrant = Award & { source: string };
export type ResolvedExperience<T extends Award = Award> = OpposedResolutionResult<T | AutomaticGrant> & { ledger: XpLedger };

/** Canonical resolved state for display, prerequisites, previews and pool accounting. */
export function resolveExperience<T extends Award>(catalog: Catalog, raw: readonly T[], birth?: BirthContext): ResolvedExperience<T> {
  const phenotype = resolvePhenotype(catalog, selectedPhenotype(catalog, raw), birth);
  const grants: AutomaticGrant[] = phenotype.bonusTraits.map(ref => {
    const levels = catalog.validLevels(ref);
    if (!levels || levels.length !== 1) throw new Error(`Phenotype bonus trait ${ref.Stat} needs exactly one level`);
    const Quantity = catalog.xpAtLevel(ref, levels[0]);
    const award = Quantity === undefined ? undefined : toAward(catalog, ref, Quantity);
    if (!award) throw new Error(`Invalid phenotype bonus trait ${ref.Stat}`);
    return { ...award, source: phenotype.label };
  });
  // Golden Century, Early Clan Eugenics: XP and variable-level bonuses are not fixed-level traits.
  if (birth?.context.tags.includes('location:clan') && birth.year >= 2819 && birth.year <= 2900) {
    const source = phenotype.label;
    if (birth.year < 2860 && ['phenotype:aerospace', 'phenotype:elemental', 'phenotype:mechwarrior'].includes(phenotype.id)) {
      grants.push({ Stat: 'trait:reputation', Quantity: 100, source }, { Stat: 'attribute:charisma', Quantity: -50, source });
    } else if (birth.year >= 2860 && phenotype.id === 'phenotype:mechwarrior') {
      grants.push({ Stat: 'trait:compulsion', Params: { trigger: 'Arrogant' }, Quantity: -100, source });
    }
  }
  // Core p. 56, FM:3085 p. 234 and ER:3145 p. 187: once per character, not per implant.
  const leaguePenalty = birth?.context.tags.includes('rule:league-implant-penalty');
  if (leaguePenalty || birth?.context.tags.includes('rule:fwl-implant-penalty')) {
    const ledger = XpLedger.fromAwards(catalog, raw);
    if (ledger.all.some(({ Ref }) => (Ref.Stat === 'trait:implant' || Ref.Stat === 'trait:prosthetic') && (ledger.level(Ref) ?? 0) > 0))
      grants.push({ Stat: 'trait:reputation', Quantity: leaguePenalty ? -200 : -100, source: 'Free Worlds League: Implant/Prosthetic' });
  }
  // Core p. 58: starting without Wealth is not a reduction to zero.
  if (birth?.context.tags.includes('subaffiliation:hanseatic-league') &&
      raw.some(a => a.Stat === 'trait:wealth' && a.Quantity < 0)) {
    const ledger = XpLedger.fromAwards(catalog, raw);
    if ((ledger.level({ Stat: 'trait:wealth' }) ?? 0) <= 0) {
      const source = 'Hanseatic League: Serf';
      const citizenship = ledger.xp({ Stat: 'trait:citizenship' });
      if (citizenship > 0) grants.push({ Stat: 'trait:citizenship', Quantity: -citizenship, source });
      grants.push({ Stat: 'trait:reputation', Quantity: -20, source }, { Stat: 'trait:in-for-life', Quantity: -40, source });
    }
  }
  // Core p. 58: Combat Sense can cancel Combat Paralysis before the penalty applies.
  if (birth?.context.tags.includes('subaffiliation:umayyad-caliphate')) {
    const ledger = XpLedger.fromAwards(catalog, resolveOpposedTraits(catalog, raw).awards);
    if ((ledger.level({ Stat: 'trait:combat-paralysis' }) ?? 0) < 0)
      grants.push({ Stat: 'trait:reputation', Quantity: -10, source: 'Umayyad Caliphate: Combat Paralysis' });
  }
  const result = resolveOpposedTraits(catalog, [...raw, ...grants]);
  const freeXp = grants.reduce((sum, grant) => sum + grant.Quantity, 0);
  return { ...result, ledger: XpLedger.fromAwards(catalog, result.awards, birth, freeXp) };
}

export function previewExperience(catalog: Catalog, raw: readonly Award[], change: Award, birth?: BirthContext):
  { state: ResolvedExperience, poolCost: number } {
  const before = resolveExperience(catalog, raw, birth);
  const state = resolveExperience(catalog, [...raw, change], birth);
  return { state, poolCost: state.ledger.total - before.ledger.total };
}

/** Combine identical instances from the same source, retaining stable order and parameters. */
export function groupAwardsBySource<T extends Award & { source?: string }>(catalog: Catalog, awards: readonly T[]): T[] {
  const groups = new Map<string, T>();
  for (const award of awards) {
    const key = JSON.stringify([catalog.key(award), award.source ?? '']);
    const previous = groups.get(key);
    groups.set(key, { ...(previous ?? award), Quantity: (previous?.Quantity ?? 0) + award.Quantity });
  }
  return [...groups.values()].filter(award => award.Quantity !== 0 || catalog.validLevels(award)?.includes(0));
}
