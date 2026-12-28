import { EvaluationContext } from '../../../rules-engine/evaluate';
import { Bindings } from '../../../rules-engine/experience';
import { Rules, School } from '../../../rules-engine/rules';
import { Year } from '../../../rules-engine/year';
import { Affiliation } from '../affiliation';
import { availableChoices } from '../stage-model';

export function availableSchools(schools: School[], context: EvaluationContext, bindings: Bindings): School[] {
  return availableChoices(schools, context, bindings);
}

/** Domain model for Stage 3 schooling: available schools and curriculum evaluation. */
export class Schooling {
  private cache?: { key: string; schools: School[] };

  constructor(private readonly rules: Rules) {}

  schools(year: Year | undefined, affiliation: Affiliation | undefined, context: EvaluationContext, bindings: Bindings): School[] {
    if (year === undefined) return [];
    const key = JSON.stringify([year, context.years, context.tags, bindings]);
    if (this.cache?.key !== key) {
      this.cache = { key, schools: availableSchools(this.rules.schools(year, affiliation?.tags() ?? []), context, bindings) };
    }
    return this.cache.schools;
  }
}
