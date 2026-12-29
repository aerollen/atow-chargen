import { EvaluationContext } from '../../../rules-engine/evaluate';
import { Bindings } from '../../../rules-engine/experience';
import { marianPrereqs, Rules, School } from '../../../rules-engine/rules';
import { Year } from '../../../rules-engine/year';
import { Affiliation } from '../affiliation';
import { availableChoices, hybridNative } from '../stage-model';
import { Cached } from '../../../utils/model';

/** Apply affiliation and prior-stage restrictions to the entry-year schools. */
export function availableSchools(schools: School[], context: EvaluationContext, bindings: Bindings): School[] {
  const restricted = context.tags.includes('rule:comstar-no-military') || hybridNative(context.tags) &&
    (context.years?.campaign ?? context.years?.module ?? 0) > 3080;
  const choices = restricted ? schools.filter(s => !s.Tags?.includes('class:warrior')) : schools;
  return availableChoices(marianPrereqs(choices, context.tags, 3), context, bindings);
}

/** Domain model for Stage 3 schooling: available schools and curriculum evaluation. */
export class Schooling {
  private readonly cache = new Cached<School[]>();

  constructor(private readonly rules: Rules) {}

  schools(year: Year | undefined, affiliation: Affiliation | undefined, context: EvaluationContext, bindings: Bindings, goldenCentury = false): School[] {
    if (year === undefined) return [];
    return this.cache.get([year, context.years, goldenCentury, context.tags, bindings],
      () => availableSchools(this.rules.schools(year, affiliation?.tags() ?? [], goldenCentury), context, bindings));
  }
}
