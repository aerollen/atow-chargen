import { EvaluationContext } from '../../../rules-engine/evaluate';
import { Bindings } from '../../../rules-engine/experience';
import { Rules, School } from '../../../rules-engine/rules';
import { Year } from '../../../rules-engine/year';
import { Affiliation } from '../affiliation';
import { availableChoices } from '../stage-model';
import { Cached } from '../../../utils/model';

export function availableSchools(schools: School[], context: EvaluationContext, bindings: Bindings): School[] {
  return availableChoices(schools, context, bindings);
}

/** Domain model for Stage 3 schooling: available schools and curriculum evaluation. */
export class Schooling {
  private readonly cache = new Cached<School[]>();

  constructor(private readonly rules: Rules) {}

  schools(year: Year | undefined, affiliation: Affiliation | undefined, context: EvaluationContext, bindings: Bindings): School[] {
    if (year === undefined) return [];
    return this.cache.get([year, context.years, context.tags, bindings],
      () => availableSchools(this.rules.schools(year, affiliation?.tags() ?? []), context, bindings));
  }
}
