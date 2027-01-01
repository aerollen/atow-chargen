import { EvaluationContext } from '../../../rules-engine/evaluate';
import { Bindings } from '../../../rules-engine/experience';
import { Module, Rules } from '../../../rules-engine/rules';
import { Year } from '../../../rules-engine/year';
import { availableChoices } from '../stage-model';
import { Cached } from '../../../utils/model';

/** Domain model for a module-based stage's available modules and caching. */
export class ModuleStage {
  private readonly cache = new Cached<Module[]>();

  constructor(
    private readonly rules: Rules,
    private readonly getStage: () => number,
  ) {}

  modules(year: Year | undefined, context: EvaluationContext, bindings: Bindings): Module[] {
    if (year === undefined) return [];
    const stage = this.getStage();
    return this.cache.get([stage, year, context.years, context.tags, bindings],
      () => availableChoices(this.rules.modules(year, stage), context, bindings));
  }
}
