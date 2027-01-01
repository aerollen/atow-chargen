import { EvaluationContext, evaluate, isSatisfied, residual } from '../../rules-engine/evaluate';
import { Award, Bindings, applicable, bindExperience, bindRequirement } from '../../rules-engine/experience';
import { isProtoMechTraining, protoMechTrainingRequirement, Rules } from '../../rules-engine/rules';
import { Experience, Requirement } from '../../rules-engine/rules-data';
import { TagId } from '../../rules-engine/tags/tags';
import { Year } from '../../rules-engine/year';
import { BindingSource } from '../../utils/model';
import { Affiliation, affiliationLanguageAwards } from './affiliation';

export interface StageYears {
  readonly birth?: Year;
  readonly module?: Year;
  readonly campaign?: Year;
}

export function hybridNative(tags: readonly TagId[]): boolean {
  return tags.includes('subaffiliation:outworlds-native') || tags.includes('subaffiliation:rasalhague-native');
}

/** Freeborn Sibko grants Clan Field eligibility without changing the character's origin. */
export function freebornTraining(tags: readonly TagId[]): boolean {
  return hybridNative(tags) || tags.includes('rule:require-freeborn-sibko');
}

export function stageContext(rules: Pick<Rules, 'tags'>, affiliation: Affiliation | undefined, priorTags: readonly TagId[]): EvaluationContext {
  const tags = [...priorTags, ...(affiliation?.tags() ?? [])];
  if (tags.includes('rule:freeborn-modules') ||
      (freebornTraining(tags) && tags.includes('module-2:freeborn-sibko')))
    tags.push('location:clan');
  return { registry: rules.tags, tags, known: 'all' };
}

export function invalidProtoMechTraining(awards: readonly Award[], context: EvaluationContext): boolean {
  const requirement = protoMechTrainingRequirement(context.years?.module);
  return !!requirement && awards.some(a => a.Quantity > 0 && isProtoMechTraining(a)) && evaluate(requirement, context) === false;
}

export function availableChoices<T extends { Prereq?: Requirement }>(
  choices: readonly T[], context: EvaluationContext, bindings: Bindings,
): T[] {
  return choices.filter(choice => !choice.Prereq || evaluate(bindRequirement(choice.Prereq, bindings), context) !== false);
}

/** Domain model for a character-creation stage's rules context, prerequisites, and experience. */
export class Stage implements BindingSource {
  constructor(
    private readonly rules: Rules,
    private readonly getAffiliation: () => Affiliation | undefined,
    private readonly getPriorTags: () => readonly TagId[],
    private readonly getYears: () => StageYears,
  ) {}

  bindings(): Bindings {
    return this.getAffiliation()?.bindings() ?? {};
  }

  /** What the stage's choices are judged against: every tag and year the character holds so far. */
  context(): EvaluationContext {
    return { ...stageContext(this.rules, this.getAffiliation(), this.getPriorTags()), years: this.getYears() };
  }

  /** The choices whose prerequisite the character's tags don't rule out. */
  available<T extends { Prereq?: Requirement }>(choices: readonly T[], context = this.context()): T[] {
    return availableChoices(choices, context, this.bindings());
  }

  /** What a prerequisite still asks of the character once its tags are taken into account; undefined if nothing. */
  remaining(prereq: Requirement | undefined, context = this.context()): Requirement | undefined {
    if (!prereq) return undefined;
    const rest = residual(bindRequirement(prereq, this.bindings()), context);
    return isSatisfied(rest) ? undefined : rest;
  }

  /** Experience as the stage shows it: bindings filled, and only entries whose condition holds. */
  shown(entries: readonly Experience[], context = this.context(), bindings = this.bindings()): Experience[] {
    const affiliation = this.getAffiliation();
    const languages = affiliation ? affiliation.languages(this.rules, bindings) : [];
    return applicable(bindExperience(affiliationLanguageAwards(entries, languages), bindings), context);
  }

  trainingProblem(awards: readonly Award[]): string | undefined {
    if (!protoMechTrainingRequirement(this.getYears().module)) return undefined;
    return invalidProtoMechTraining(awards, this.context())
      ? "After 3080, only Hell's Horses, Nova Cat and Snow Raven may train in ProtoMech Gunnery or Piloting. Choose another specialty."
      : undefined;
  }
}
