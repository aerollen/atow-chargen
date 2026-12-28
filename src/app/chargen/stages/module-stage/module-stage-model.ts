import { EvaluationContext } from '../../../rules-engine/evaluate';
import { Bindings } from '../../../rules-engine/experience';
import { Module, Rules } from '../../../rules-engine/rules';
import { Year } from '../../../rules-engine/year';
import { availableChoices } from '../stage-model';

/** Domain model for a module-based stage's available modules and caching. */
export class ModuleStage {
  private cache?: { key: string; modules: Module[] };

  constructor(
    private readonly rules: Rules,
    private readonly getStage: () => number,
  ) {}

  modules(year: Year | undefined, context: EvaluationContext, bindings: Bindings): Module[] {
    if (year === undefined) return [];
    const stage = this.getStage();
    const key = JSON.stringify([stage, year, context.years, context.tags, bindings]);
    if (this.cache?.key !== key) {
      this.cache = { key, modules: availableChoices(this.rules.modules(year, stage), context, bindings) };
    }
    return this.cache.modules;
  }
}
