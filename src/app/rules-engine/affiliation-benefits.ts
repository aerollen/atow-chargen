import { Award, Bindings, fieldSkillOptions, bindExperience, bindRequirement, experienceTotal } from './experience';
import { PrimaryAffiliation, Rules, Subaffiliation } from './rules';
import { TagId } from './tags/tags';
import { matches, resolveBindings } from './xp';
import { StatRef } from './catalog';
import { Year } from './year';

export const policeFieldIds: readonly TagId[] = ['field:police-officer', 'field:police-tactical-officer', 'field:detective'];
export const intelligencePoliceFields: readonly TagId[] = ['field:analysis', 'field:covert-operations', 'field:intelligence', ...policeFieldIds];

/** Era Digest: Dark Age p. 24: each group is a legal one- or two-Field pool. */
export function affiliationFieldGroups(rules: Rules, year: Year, tags: readonly TagId[], bindings: Bindings) {
  const clan = tags.includes('rule:pick-two-clan-military');
  const civilian = tags.includes('rule:pick-civilian-military');
  const two = clan || tags.includes('rule:pick-two-police-military');
  if (!two && !civilian && !tags.includes('rule:pick-police-military')) return undefined;
  const groups = rules.fields(year).filter(({ Id }) => {
    if (Id.startsWith('field:clan-')) return clan;
    if (clan) return false;
    return rules.tags.closure(Id).has('field:military-skill-field') ||
      (civilian ? !intelligencePoliceFields.includes(Id) : policeFieldIds.includes(Id));
  }).map(field => fieldSkillOptions(field.Skills, bindings));
  return two ? groups.flatMap((group, i) => groups.slice(i).map(other => group === other ? group : [...group, ...other])) : groups;
}

/** Core p. 53: round each resolved award down, including negative XP. */
export function affiliationShare(awards: readonly Award[], share: number): Award[] {
  return share === 0 ? [] : awards.map(award => ({ ...award, Quantity: Math.floor(award.Quantity * share) }));
}

/** Golden Century p. 18 refers to core p. 63, not the campaign year's Independent roster. */
export function darkCasteChange(rules: Rules) {
  // TODO: This really should be encoded in the rules json somehow.
  const core = rules.year(3076);
  const primary = core && rules.affiliations(core).find(a => a.Id === 'affiliation:independent');
  const pirate = primary && primary.Subaffiliations.find(s => s.Id === 'subaffiliation:independent-pirate');
  if (!primary || !pirate) return undefined;
  const option: Subaffiliation = {
    ...pirate, Label: 'Dark Caste (Independent/Pirate)', Experience: [...primary.Experience, ...pirate.Experience]
  };
  return { primary, pirate, option };
}

/** Era Report 3145 p. 192: only training after joining ComStar counts. */
export function comStarMilitaryAwards(stages: readonly { affiliation: { primary: PrimaryAffiliation }, grantedTags: readonly TagId[] }[]): Award[] {
  // TODO: This really should be encoded in the rules json somehow.
  const trained = stages.some(stage => stage.affiliation?.primary.Tags?.includes('rule:comstar-military-secret') &&
    stage.grantedTags.some(tag => tag === 'school:military-academy' || tag === 'module-4:tour-of-duty'));
  return trained ? [{ Stat: 'trait:dark-secret', Quantity: -300 }, { Stat: 'trait:in-for-life', Quantity: -300 }] : [];
}

/** Core p. 62: secondary Language picks must name different Skills. */
export function repeatedLanguage(picks: readonly Award[]): boolean {
  const names = picks.flatMap(a => a.Stat === 'skill:language' ? a.Params?.['subskill']?.toLowerCase() ?? [] : []);
  return new Set(names).size !== names.length;
}

/** The XP and prerequisites supplied by an affiliation, with its bindings applied. */
export class AffiliationBenefits {
  constructor(readonly affiliation: PrimaryAffiliation | Subaffiliation, readonly inheritedBindings: Bindings = {},
    private readonly unavailableLanguages: readonly StatRef[] = [], private readonly parentPicks: readonly Award[] = []) {}

  private get bindings(): Bindings {
    return { ...this.inheritedBindings, ...this.affiliation.Bindings };
  }

  get requirement() {
    const { Prereq } = this.affiliation;
    return Prereq && bindRequirement(Prereq, this.bindings);
  }

  get experience() {
    const awards = bindExperience(this.affiliation.Experience, this.bindings);
    return awards.map(entry => {
      // Core p. 62: a secondary language loss applies to a previous Pick, not fixed English.
      if ('Stat' in entry && entry.Stat === 'skill:language' && entry.Quantity < 0 && typeof entry.Params?.['subskill'] === 'object') {
        const Or = this.parentPicks.filter(a => a.Stat === entry.Stat).map(({ Stat, Params }) => ({ Stat, Params }));
        return { Or, Quantity: entry.Quantity };
      }
      if ('Or' in entry && this.unavailableLanguages.length)
        return { ...entry, Or: entry.Or.filter(option => !this.unavailableLanguages.some(language => matches(language, option))) };
      return entry;
    });
  }

  get flexibleExperience() {
    const { FlexibleExperience } = this.affiliation;
    return FlexibleExperience && { Quantity: FlexibleExperience.Quantity, Options: FlexibleExperience.Options.map(ref => resolveBindings(ref, this.bindings)) };
  }

  get subtotal(): number {
    return experienceTotal(this.affiliation.Experience);
  }
}
