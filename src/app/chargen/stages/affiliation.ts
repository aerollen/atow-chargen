import { Bindings } from '../../rules-engine/experience';
import { PrimaryAffiliation, Subaffiliation } from '../../rules-engine/rules';
import { TagId } from '../../rules-engine/tags/tags';
import { AffiliationOverlay } from '../../rules-engine/rules-data';
import { Experience } from '../../rules-engine/rules-data';
import { StatRef } from '../../rules-engine/catalog';
import { Rules } from '../../rules-engine/rules';
import { evaluate } from '../../rules-engine/evaluate';
import { resolveBindings } from '../../rules-engine/xp';
import { BindingSource, TagSource } from '../../utils/model';

/**
 * An affiliation a character holds: its primary affiliation, and the
 * subaffiliation and overlay chosen under it.
 */
export class Affiliation implements TagSource, BindingSource {
  constructor(
    readonly primary: PrimaryAffiliation,
    readonly subaffiliation?: Subaffiliation,
    readonly overlay?: AffiliationOverlay,
  ) {}

  /** The tags holding this affiliation grants: its id and tags, and its subaffiliation's and overlay's. */
  tags(): TagId[] {
    return [
      this.primary.Id, ...(this.primary.Tags ?? []),
      ...(this.subaffiliation ? [this.subaffiliation.Id, ...(this.subaffiliation.Tags ?? [])] : []),
      ...(this.overlay ? [this.overlay.Id, ...(this.overlay.Tags ?? [])] : []),
    ];
  }

  /** The values this affiliation supplies to `{ Bind }` parameters; the subaffiliation's take precedence. */
  bindings(): Bindings {
    return { ...(this.primary.Bindings ?? {}), ...(this.subaffiliation?.Bindings ?? {}) };
  }

  /** Secondary language restrictions apply to both birth language and Clan XP. */
  unavailableLanguages(rules: Rules): StatRef[] {
    const context = { registry: rules.tags, tags: this.tags(), known: 'all' as const };
    return (this.subaffiliation?.SecondaryLanguages ?? [])
      .filter(option => option.Prereq && evaluate(option.Prereq, context) !== true)
      .map(option => option.Language);
  }

  /** Languages available from this affiliation and any additional order. */
  languages(rules: Rules, bindings: Bindings, order?: PrimaryAffiliation): StatRef[] {
    const unavailable = this.unavailableLanguages(rules);
    const extras = (this.subaffiliation?.SecondaryLanguages ?? []).map(option => option.Language)
      .filter(language => !unavailable.includes(language));
    const refs = [
      this.primary.PrimaryLanguage,
      ...(this.primary.AdditionalPrimaryLanguages ?? []),
      ...(this.primary.SecondaryLanguages ?? []),
      ...extras,
      order?.PrimaryLanguage,
      ...(order?.SecondaryLanguages ?? []),
    ].flatMap(ref => ref ? [resolveBindings(ref, bindings)] : []);
    return refs.filter((ref, index) => refs.findIndex(other => rules.catalog.key(other) === rules.catalog.key(ref)) === index);
  }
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
