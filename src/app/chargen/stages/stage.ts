import { ChangeDetectorRef, Directive, EventEmitter, Input, Output, ViewChild, inject } from '@angular/core';
import { ReplaySubject } from 'rxjs';
import { disclosure } from '../../utils/disclosure';
import { EvaluationContext, evaluate, isSatisfied, residual } from '../../rules-engine/evaluate';
import { Award, Bindings, applicable, bindExperience, bindRequirement } from '../../rules-engine/experience';
import { SuggestedModifier } from '../../rules-engine/life-events';
import { Citation, Experience, Requirement, StageText } from '../../rules-engine/rules-data';
import { RulesService } from '../../rules-engine/rules.service';
import { protoMechTrainingRequirement } from '../../rules-engine/rules';
import { TagId } from '../../rules-engine/tags/tags';
import { Year } from '../../rules-engine/year';
import { Report, SavedAffiliation, SavedLifeEvent, SavedStage } from '../../character/saved';
import { Affiliation, affiliationBindings, affiliationTags, affiliationLanguages, affiliationLanguageAwards } from './affiliation';
import { NewaffComponent } from './newaff/newaff.component';
import { RandomLifeEventComponent } from './random-life-event/random-life-event.component';

/** A stage's heading: its number, and its title if the rule files give one. */
export function stageTitle(stage: number, text: StageText | undefined): string {
  return text ? `Stage ${stage} - ${text.Title}` : `Stage ${stage}`;
}

export function hybridNative(tags: readonly TagId[]): boolean {
  return tags.includes('subaffiliation:outworlds-native') || tags.includes('subaffiliation:rasalhague-native');
}

export function stageContext(rules: RulesService, affiliation: Affiliation, priorTags: readonly TagId[]): EvaluationContext {
  const tags = [...priorTags, ...affiliationTags(affiliation)];
  // Hybrid natives follow Freeborn module rules without receiving a Clan caste or phenotype.
  if (tags.includes('rule:freeborn-modules') ||
      (hybridNative(tags) && tags.includes('module-2:freeborn-sibko')))
    tags.push('location:clan');
  return { registry: rules.tags, tags, known: 'all' };
}

export function invalidProtoMechTraining(awards: readonly Award[], context: EvaluationContext): boolean {
  const requirement = protoMechTrainingRequirement(context.years?.module);
  return !!requirement && awards.some(a => a.Quantity > 0 && (a.Stat === 'skill:gunnery' || a.Stat === 'skill:piloting')
    && a.Params?.['subskill'] === 'protomech') && evaluate(requirement, context) === false;
}

export function availableChoices<T extends { Prereq?: Requirement }>(
  choices: readonly T[], context: EvaluationContext, bindings: Bindings
): T[] {
  return choices.filter(choice => !choice.Prereq || evaluate(bindRequirement(choice.Prereq, bindings), context) !== false);
}

/**
 * What every stage after the first shares: the character's affiliation and
 * earlier choices coming in, an optional change of affiliation and a random
 * life event going out, and the requirements its choices leave the character.
 *
 * A stage offers only what the character's tags allow. The tags that come in
 * are decided (every earlier choice has been made), so a tag a requirement
 * names but the character lacks counts as missing, not as still to come.
 */
@Directive()
export abstract class StageComponent {
  @Input() lifeEventModifiers: SuggestedModifier[] = [];
  /** The affiliation the character holds when the stage starts. */
  @Input({ required: true }) affiliation!: Affiliation;
  /** Tags the character's earlier stages granted, besides its affiliation's. */
  @Input() priorTags: readonly TagId[] = [];
  @Input({ required: true }) birthYear!: Year;
  /** The year play begins and life-path stages must finish by. */
  @Input() campaignYear?: Year;

  @Output() complete = new EventEmitter<Award[]>();
  @Output() changed = new EventEmitter<void>();
  @Output() affiliationChanged = new EventEmitter<Affiliation>();
  /** The year the stage ends, as the next stage's start; undefined if it ends outside the setting's years. */
  @Output() affYearChanged = new ReplaySubject<Year | undefined>(1);

  @ViewChild('newaff') newaff?: NewaffComponent;
  @ViewChild('rle') rle?: RandomLifeEventComponent;

  changeAffState: 'on' | 'off' = 'off';
  readonly panel = disclosure(true, () => this.isComplete);
  currentStartingYear?: Year;

  protected readonly ref = inject(ChangeDetectorRef);
  protected readonly rules = inject(RulesService);
  /** The stage's number, which picks its title and its rules. */
  abstract readonly stage: number;

  /** The year the stage ends, when a change of affiliation would happen; undefined until it has a start year. */
  abstract get affYear(): number | undefined;
  /** Whether everything the stage asks for, besides the life event and affiliation change, is chosen. */
  protected abstract get selectionComplete(): boolean;
  /** XP from what the stage asks for, besides the life event. */
  protected abstract get selectionExperience(): Award[];
  /** The prerequisites of what was chosen, with bindings filled. */
  protected abstract get selectionPrereqs(): Requirement[];
  /** Tags what was chosen grants, besides the affiliation's. */
  abstract get grantedTags(): TagId[];
  /** Whether anything is chosen yet. */
  abstract get hasSelection(): boolean;

  /** Required type of the immediately following stage, if any. */
  get nextStage(): 3 | 4 | undefined { return undefined; }

  get stageEndYear(): number | undefined {
    return this.hasSelection ? this.affYear : undefined;
  }

  /** The year the stage ends, if it falls within the setting's years: where the next stage starts. */
  get changeYear(): Year | undefined {
    const year = this.affYear;
    return year === undefined ? undefined : this.rules.year(year);
  }

  get stageCompletionAge(): number | undefined {
    return this.stageEndYear === undefined ? undefined : this.stageEndYear - this.birthYear;
  }

  /** "Stage N - Title", with the title from the rule files. */
  get title(): string {
    return stageTitle(this.stage, this.rules.stageText(this.stage));
  }

  /** What the player is asked to choose here, if the rule files say. */
  get prompt(): string | undefined {
    return this.rules.stageText(this.stage)?.Prompt;
  }

  get affChangeCitation(): Citation {
    return this.rules.affiliationChangeCitation;
  }

  /** The affiliation at the end of the stage. */
  get currentAffiliation(): Affiliation {
    return (this.changeAffState === 'on' ? this.newaff?.currentAffiliation : undefined) ?? this.affiliation;
  }

  get bindings(): Bindings {
    return affiliationBindings(this.affiliation);
  }

  /** What the stage's choices are judged against: every tag the character holds so far. */
  get context(): EvaluationContext {
    return { ...stageContext(this.rules, this.affiliation, this.priorTags), years: { birth: this.birthYear, module: this.currentStartingYear, campaign: this.campaignYear } };
  }

  /** The choices whose prerequisite the character's tags don't rule out. */
  available<T extends { Prereq?: Requirement }>(choices: readonly T[], context = this.context): T[] {
    return availableChoices(choices, context, this.bindings);
  }

  /** What a prerequisite still asks of the character once its tags are taken into account; undefined if nothing. */
  remaining(prereq: Requirement | undefined, context = this.context): Requirement | undefined {
    if (!prereq) return undefined;
    const rest = residual(bindRequirement(prereq, this.bindings), context);
    return isSatisfied(rest) ? undefined : rest;
  }

  /** Experience as the stage shows it: bindings filled, and only entries whose condition holds. */
  shown(entries: readonly Experience[]): Experience[] {
    const context = this.context;
    const languages = this.affiliation ? affiliationLanguages(this.rules, this.affiliation, this.bindings) : [];
    return applicable(bindExperience(affiliationLanguageAwards(entries, languages), this.bindings), context);
  }

  get experience(): Award[] {
    return [...this.selectionExperience, ...(this.rle?.experience ?? [])];
  }

  /** XP from a change of affiliation during this stage. */
  get affiliationExperience(): Award[] {
    return this.changeAffState === 'on' ? this.newaff?.experience ?? [] : [];
  }

  /** What the stage's choices still ask of the character. */
  protected get remainingPrereqs(): Requirement[] {
    return this.selectionPrereqs.flatMap(prereq => this.remaining(prereq) ?? []);
  }

  get reqs(): Requirement[] {
    return [...this.remainingPrereqs, ...(this.changeAffState === 'on' ? this.newaff?.reqs ?? [] : [])];
  }

  get trainingProblem(): string | undefined {
    if (!protoMechTrainingRequirement(this.currentStartingYear)) return undefined;
    return invalidProtoMechTraining(this.selectionExperience, this.context)
      ? "After 3080, only Hell's Horses, Nova Cat and Snow Raven may train in ProtoMech Gunnery or Piloting. Choose another specialty."
      : undefined;
  }

  get isComplete(): boolean {
    const check = this.selectionComplete && !this.trainingProblem && (this.rle?.isComplete ?? false);
    return this.changeAffState === 'off' ? check : check && (this.newaff?.isComplete ?? false);
  }

  get excludedAffiliations(): TagId[] {
    return [this.affiliation.primary.Id];
  }

  /** What is saved of the stage's choices; see `snapshot` in each stage. */
  protected snapshotCommon(): { lifeEvent: SavedLifeEvent, newAffiliation?: SavedAffiliation } {
    const lifeEvent = this.rle?.snapshot() ?? { roll: 0, rerolls: 0, applyModifiers: true, accepted: false, modifiers: [], shares: [] };
    const newAffiliation = this.changeAffState === 'on' ? this.newaff?.snapshot() : undefined;
    return { lifeEvent, ...(newAffiliation ? { newAffiliation } : {}) };
  }

  /** Restores the life event, then any change of affiliation, which happens at the stage's end. */
  protected restoreCommon(saved: { lifeEvent: SavedLifeEvent, newAffiliation?: SavedAffiliation }, report: Report): void {
    this.ref.detectChanges();
    this.rle?.restore(saved.lifeEvent, report);
    if (saved.newAffiliation) {
      if (this.changeAffState === 'off') this.changeAffChanged();
      this.newaff?.restore(saved.newAffiliation, report);
      this.onNewaffComplete();
    }
    this.checkForComplete();
  }

  abstract snapshot(): SavedStage;
  abstract restore(saved: SavedStage, report: Report): void;

  checkForComplete(): void {
    this.ref.detectChanges();
    if (this.isComplete) {
      this.complete.emit(this.experience);
      this.affYearChanged.next(this.changeYear);
    } else {
      this.changed.emit();
    }
  }

  changeAffChanged(): void {
    this.changeAffState = this.changeAffState === 'off' ? 'on' : 'off';
    this.ref.detectChanges();
    this.checkForComplete();
  }

  onNewaffComplete(): void {
    const choice = this.newaff?.currentAffiliation;
    if (choice) this.affiliationChanged.emit(choice);
    this.checkForComplete();
  }

  protected yearChanged(): void {
    this.affYearChanged.next(this.changeYear);
  }
}
