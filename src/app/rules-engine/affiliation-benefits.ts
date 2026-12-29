import { Award, Bindings, bindExperience, bindRequirement, experienceTotal } from './experience';
import { PrimaryAffiliation, Rules, Subaffiliation } from './rules';
import { TagId } from './tags/tags';
import { matches, resolveBindings } from './xp';
import { StatRef } from './catalog';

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

/** The XP and prerequisites supplied by an affiliation, with its bindings applied. */
export class AffiliationBenefits {
  constructor(readonly affiliation: PrimaryAffiliation | Subaffiliation, readonly inheritedBindings: Bindings = {},
    private readonly unavailableLanguages: readonly StatRef[] = []) {}

  private get bindings(): Bindings {
    return { ...this.inheritedBindings, ...this.affiliation.Bindings };
  }

  get requirement() {
    const { Prereq } = this.affiliation;
    return Prereq && bindRequirement(Prereq, this.bindings);
  }

  get experience() {
    const awards = bindExperience(this.affiliation.Experience, this.bindings);
    if (!this.unavailableLanguages.length) return awards;
    return awards.map(entry => 'Or' in entry
      ? { ...entry, Or: entry.Or.filter(option => !this.unavailableLanguages.some(language => matches(language, option))) }
      : entry);
  }

  get flexibleExperience() {
    const { FlexibleExperience } = this.affiliation;
    return FlexibleExperience && { Quantity: FlexibleExperience.Quantity, Options: FlexibleExperience.Options.map(ref => resolveBindings(ref, this.bindings)) };
  }

  get subtotal(): number {
    return experienceTotal(this.affiliation.Experience);
  }
}
