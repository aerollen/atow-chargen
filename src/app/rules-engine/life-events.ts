import { EvaluationContext, evaluate } from './evaluate';
import { LifeEventModifierRule, LifeEventOutcome } from './rules-data';

export type SuggestedModifier = { label: string, value: number };

/** A modified life-event roll and the XP its outcome grants a stage. */
export class LifeEventRoll {
  constructor(readonly outcomes: readonly LifeEventOutcome[], readonly stage: number, readonly roll: number, readonly modifiers: readonly SuggestedModifier[]) {}

  get modifierTotal(): number {
    return this.modifiers.reduce((total, modifier) => total + modifier.value, 0);
  }

  get finalRoll(): number {
    const [lowest, highest] = rollRange(this.outcomes);
    return Math.min(Math.max(this.roll + this.modifierTotal, lowest), highest);
  }

  get outcome(): LifeEventOutcome {
    return outcomeFor(this.outcomes, this.finalRoll);
  }

  get stageExperience(): number {
    return this.outcome.Experience[String(this.stage)] ?? 0;
  }

  get restrictedExperience(): number {
    const restricted = this.outcome.Restricted;
    return restricted ? Math.ceil(this.stageExperience / restricted.Fraction) : 0;
  }

  /** XP left after the restricted share. */
  get freeExperience(): number {
    return this.stageExperience - this.restrictedExperience;
  }
}

/**
 * The modifiers to a life-event roll that apply to a character: those whose
 * requirement its tags meet, and those that depend on its XP (not counting
 * XP from life events). Use the starting allotment, not XP spent so far.
 */
export function lifeEventModifiers(
  rules: readonly LifeEventModifierRule[],
  context: EvaluationContext,
  experience: number
): SuggestedModifier[] {
  return rules.flatMap(rule => {
    if ('When' in rule) return evaluate(rule.When, context) === true ? [{ label: rule.Label, value: rule.Value }] : [];
    const { Minimum, Over, Step } = rule.PerXp;
    return experience >= Minimum ? [{ label: rule.Label, value: rule.Value * Math.ceil((experience - Over) / Step) }] : [];
  });
}

/** The lowest and highest roll the table lists. */
export function rollRange(outcomes: readonly LifeEventOutcome[]): [number, number] {
  const rolls = outcomes.map(outcome => outcome.Roll);
  return [Math.min(...rolls), Math.max(...rolls)];
}

/** The outcome for a roll, kept within the table: the highest roll listed that the roll reaches. */
export function outcomeFor(outcomes: readonly LifeEventOutcome[], roll: number): LifeEventOutcome {
  const [lowest, highest] = rollRange(outcomes);
  const kept = Math.min(Math.max(roll, lowest), highest);
  return [...outcomes].sort((a, b) => b.Roll - a.Roll).find(outcome => outcome.Roll <= kept)!;
}

/** The points-only column has no starred allocation restrictions or rounding rule. */
export function pointsOnlyEvent(outcomes: readonly LifeEventOutcome[], roll: number, startingXp: number) {
  if (!outcomes.length || !Number.isInteger(roll)) return undefined;
  const { Label: label, PointsOnlyPercent: percent } = outcomeFor(outcomes, roll);
  return percent === undefined ? undefined : { label, percent, xp: startingXp * percent / 100 };
}
