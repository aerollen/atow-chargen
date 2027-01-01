import { Bindings } from '../../../rules-engine/experience';
import { AffiliationContext, PrimaryAffiliation, Rules } from '../../../rules-engine/rules';
import { TagId } from '../../../rules-engine/tags/tags';
import { Year } from '../../../rules-engine/year';
import { Affiliation } from '../affiliation';

/** Domain model for affiliation filtering and binding resolution. */
export class AffiliationSelection {
  constructor(private readonly rules: Rules) {}

  affiliations(year: Year, context: AffiliationContext, excluded: readonly TagId[]): PrimaryAffiliation[] {
    return this.rules.affiliations(year, context, excluded);
  }

  bindings(choice: Affiliation | undefined): Bindings {
    return choice?.bindings() ?? {};
  }
}
