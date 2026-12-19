import { Bindings } from '../../rules-engine/experience';
import { PrimaryAffiliation, Subaffiliation } from '../../rules-engine/rules';
import { TagId } from '../../rules-engine/tags/tags';
import { AffiliationOverlay } from '../../rules-engine/rules-data';
import { Experience } from '../../rules-engine/rules-data';
import { StatRef } from '../../rules-engine/catalog';
import { Rules } from '../../rules-engine/rules';
import { evaluate } from '../../rules-engine/evaluate';
import { resolveBindings } from '../../rules-engine/xp';

/**
 * An affiliation a character holds: its primary affiliation, and the
 * subaffiliation chosen under it.
 */
export type Affiliation = {
  primary: PrimaryAffiliation,
  subaffiliation?: Subaffiliation,
  overlay?: AffiliationOverlay
};

/** The tags holding an affiliation grants: its id and tags, and its subaffiliation's. */
export function affiliationTags(choice: Affiliation | undefined): TagId[] {
  if (!choice) return [];
  const { primary, subaffiliation, overlay } = choice;
  return [
    primary.Id, ...(primary.Tags ?? []),
    ...(subaffiliation ? [subaffiliation.Id, ...(subaffiliation.Tags ?? [])] : []),
    ...(overlay ? [overlay.Id, ...(overlay.Tags ?? [])] : [])
  ];
}

/** The values the affiliation supplies to `{ Bind }` parameters; the subaffiliation's take precedence. */
export function affiliationBindings(choice: Affiliation | undefined): Bindings {
  return { ...(choice?.primary.Bindings ?? {}), ...(choice?.subaffiliation?.Bindings ?? {}) };
}

export function affiliationLanguages(rules: Rules, choice: Affiliation, bindings: Bindings, order?: PrimaryAffiliation): StatRef[] {
  const { primary, subaffiliation } = choice;
  const context = { registry: rules.tags, tags: affiliationTags(choice), known: 'all' as const };
  const extras = (subaffiliation?.SecondaryLanguages ?? []).filter(option => !option.Prereq || evaluate(option.Prereq, context) === true).map(option => option.Language);
  const refs = [primary.PrimaryLanguage, ...(primary.AdditionalPrimaryLanguages ?? []), ...(primary.SecondaryLanguages ?? []), ...extras, order?.PrimaryLanguage, ...(order?.SecondaryLanguages ?? [])].flatMap(ref => ref ? [resolveBindings(ref, bindings)] : []);
  return refs.filter((ref, index) => refs.findIndex(other => rules.catalog.key(other) === rules.catalog.key(ref)) === index);
}

/** Append language choices so existing saved Or-choice indexes remain stable. */
export function affiliationLanguageAwards(entries: readonly Experience[], languages: readonly StatRef[]): Experience[] {
  const ordinary: Experience[] = [], choices: Experience[] = [];
  for (const entry of entries) {
    if (isAffiliationLanguageAward(entry)) {
      choices.push({ Or: languages.length ? [...languages] : [{ Stat: 'skill:language', Params: { subskill: { Choose: true } } }], Quantity: entry.Quantity, ...(entry.If ? { If: entry.If } : {}) });
    } else ordinary.push(entry);
  }
  return [...ordinary, ...choices];
}

export function isAffiliationLanguageAward(entry: Experience): boolean {
  return 'Stat' in entry && entry.Stat === 'skill:language' && typeof entry.Params?.['subskill'] === 'object' && entry.Params['subskill'] !== null && 'Bind' in entry.Params['subskill'] && entry.Params['subskill'].Bind === 'affiliation';
}
