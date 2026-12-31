import { StatRef } from '../../../rules-engine/catalog';
import { Award, Bindings } from '../../../rules-engine/experience';
import { PrimaryAffiliation, Rules } from '../../../rules-engine/rules';
import { TagId } from '../../../rules-engine/tags/tags';
import { Affiliation } from '../affiliation';

/** Domain model for Stage 0 birth origin, order, phenotype, and language awards. */
export class Stage0 {
  constructor(
    private readonly rules: Rules,
    private readonly getBirthAffiliation: () => Affiliation | undefined,
    private readonly getOrderAffiliation: () => PrimaryAffiliation | undefined,
    private readonly getSelectedPhenotype: () => string | undefined,
  ) {}

  /** Core p. 53: halve each affiliation cost separately. */
  changeCosts(final: PrimaryAffiliation) {
    const birth = this.getBirthAffiliation();
    return birth && { birth: Math.floor((birth.subaffiliation?.Cost ?? birth.primary.Cost) / 2), final: Math.floor(final.Cost / 2) };
  }

  grantedTags(): TagId[] {
    return this.getBirthAffiliation()?.tags() ?? [];
  }

  languages(bindings: Bindings): StatRef[] {
    const affiliation = this.getBirthAffiliation();
    if (!affiliation) return [];
    return affiliation.languages(this.rules, bindings, this.getOrderAffiliation());
  }

  phenotypeAward(): Award[] {
    const selection = this.rules.catalog.data.Phenotypes?.Selection;
    const phenotype = this.getSelectedPhenotype();
    return selection && phenotype ? [{ ...selection, Params: { subskill: phenotype }, Quantity: 0 }] : [];
  }

  experience(language: Award | undefined, defaultExperience: readonly Award[]): Award[] {
    return [...this.phenotypeAward(), ...(language ? [language] : []), ...defaultExperience];
  }
}
