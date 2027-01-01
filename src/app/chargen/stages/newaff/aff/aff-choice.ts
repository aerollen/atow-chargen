import { PrimaryAffiliation } from '../../../../rules-engine/rules';
import { SingleChoice } from '../../../../utils/model';

/** Domain model for primary affiliation selection and completion. */
export class AffChoice implements SingleChoice<PrimaryAffiliation> {
  private choice?: PrimaryAffiliation;

  constructor(
    readonly affiliations: readonly PrimaryAffiliation[],
    readonly optional = false,
  ) {}

  select(affiliation: PrimaryAffiliation | undefined): void {
    this.choice = affiliation;
  }

  selected(): PrimaryAffiliation | undefined {
    return this.choice;
  }

  isComplete(): boolean {
    return this.optional || this.choice !== undefined;
  }
}
