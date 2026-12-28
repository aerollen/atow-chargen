import { Rules } from '../../../../rules-engine/rules';
import { Requirement } from '../../../../rules-engine/rules-data';
import { RequirementSource } from '../../../../utils/model';

/** Domain model for universal character requirements. */
export class DefaultReqs implements RequirementSource {
  constructor(private readonly rules: Rules) {}

  reqs(): Requirement[] {
    const prereq = this.rules.files.defaults.Prereq;
    return prereq ? [prereq] : [];
  }
}
