import { ChangeDetectorRef, Directive, EventEmitter, Input, Output, ViewChild, inject } from '@angular/core';
import { ReplaySubject } from 'rxjs';
import { disclosure } from '../../utils/disclosure';
import { EvaluationContext } from '../../rules-engine/evaluate';
import { Award, Bindings } from '../../rules-engine/experience';
import { SuggestedModifier } from '../../rules-engine/life-events';
import { Citation, Experience, Requirement, StageText } from '../../rules-engine/rules-data';
import { RulesService } from '../../rules-engine/rules.service';
import { CampaignTheater } from '../../rules-engine/rules';
import { TagId } from '../../rules-engine/tags/tags';
import { Year } from '../../rules-engine/year';
import { Report, SavedAffiliation, SavedLifeEvent, SavedStage } from '../../character/saved';
import { Affiliation } from './affiliation';
import { NewaffComponent } from './newaff/newaff.component';
import { RandomLifeEventComponent } from './random-life-event/random-life-event.component';
import { Stage } from './stage-model';

export { availableChoices, freebornTraining, hybridNative, invalidProtoMechTraining, stageContext } from './stage-model';

export function stageTitle(stage: number, text: StageText | undefined): string {
  return text ? `Stage ${stage} - ${text.Title}` : `Stage ${stage}`;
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
  @Input({ required: true }) affiliation!: Affiliation;
  @Input() priorTags: readonly TagId[] = [];
  @Input({ required: true }) birthYear!: Year;
  @Input() campaignYear?: Year;
  @Input() goldenCentury = false;
  @Input() campaignTheater?: CampaignTheater;

  @Output() complete = new EventEmitter<Award[]>();
  @Output() changed = new EventEmitter<void>();
  @Output() affiliationChanged = new EventEmitter<Affiliation>();
  @Output() affYearChanged = new ReplaySubject<Year | undefined>(1);

  @ViewChild('newaff') newaff?: NewaffComponent;
  @ViewChild('rle') rle?: RandomLifeEventComponent;

  changeAffState: 'on' | 'off' = 'off';
  readonly panel = disclosure(true, () => this.isComplete);
  currentStartingYear?: Year;

  protected readonly ref = inject(ChangeDetectorRef);
  protected readonly rules = inject(RulesService);
  abstract readonly stage: number;

  abstract get affYear(): number | undefined;
  protected abstract get selectionComplete(): boolean;
  protected abstract get selectionExperience(): Award[];
  protected abstract get selectionPrereqs(): Requirement[];
  abstract get grantedTags(): TagId[];
  abstract get hasSelection(): boolean;

  get nextStage(): 3 | 4 | undefined { return undefined; }

  get stageEndYear(): number | undefined {
    return this.hasSelection ? this.affYear : undefined;
  }

  get changeYear(): Year | undefined {
    const year = this.affYear;
    return year === undefined ? undefined : this.rules.year(year);
  }

  get stageCompletionAge(): number | undefined {
    return this.stageEndYear === undefined ? undefined : this.stageEndYear - this.birthYear;
  }

  get title(): string {
    return stageTitle(this.stage, this.rules.stageText(this.stage));
  }

  get prompt(): string | undefined {
    return this.rules.stageText(this.stage)?.Prompt;
  }

  get canChangeAffiliation(): boolean {
    //TODO: This implementation is crap and will need to be looked at when settings unrelated to the primary one are implemented.  That being said, I think the property itself is good.
    return !this.goldenCentury;
  }

  get affChangeCitation(): Citation {
    return this.rules.affiliationChangeCitation;
  }

  get currentAffiliation(): Affiliation {
    return (this.changeAffState === 'on' ? this.newaff?.currentAffiliation : undefined) ?? this.affiliation;
  }

  protected readonly stageModel = new Stage(
    this.rules,
    () => this.affiliation,
    () => this.priorTags,
    () => ({ birth: this.birthYear, module: this.currentStartingYear, campaign: this.campaignYear }),
  );

  get bindings(): Bindings {
    return this.stageModel.bindings();
  }

  get context(): EvaluationContext {
    return this.stageModel.context();
  }

  available<T extends { Prereq?: Requirement }>(choices: readonly T[], context = this.context): T[] {
    return this.stageModel.available(choices, context);
  }

  remaining(prereq: Requirement | undefined, context = this.context): Requirement | undefined {
    return this.stageModel.remaining(prereq, context);
  }

  shown(entries: readonly Experience[]): Experience[] {
    return this.stageModel.shown(entries, this.context, this.bindings);
  }

  get experience(): Award[] {
    return [...this.selectionExperience, ...(this.rle?.experience ?? [])];
  }

  get affiliationExperience(): Award[] {
    return this.changeAffState === 'on' ? this.newaff?.experience ?? [] : [];
  }

  protected get remainingPrereqs(): Requirement[] {
    return this.selectionPrereqs.flatMap(prereq => this.remaining(prereq) ?? []);
  }

  get reqs(): Requirement[] {
    return [...this.remainingPrereqs, ...(this.changeAffState === 'on' ? this.newaff?.reqs ?? [] : [])];
  }

  get trainingProblem(): string | undefined {
    return this.stageModel.trainingProblem(this.selectionExperience);
  }

  get isComplete(): boolean {
    const check = this.selectionComplete && !this.trainingProblem && (this.rle?.isComplete ?? false);
    return !this.canChangeAffiliation || this.changeAffState === 'off' ? check : check && (this.newaff?.isComplete ?? false);
  }

  get excludedAffiliations(): TagId[] {
    return [this.affiliation.primary.Id];
  }

  protected snapshotCommon(): { lifeEvent: SavedLifeEvent, newAffiliation?: SavedAffiliation } {
    const lifeEvent = this.rle?.snapshot() ?? { roll: 0, rerolls: 0, applyModifiers: true, accepted: false, modifiers: [], shares: [] };
    const newAffiliation = this.changeAffState === 'on' ? this.newaff?.snapshot() : undefined;
    return { lifeEvent, ...(newAffiliation ? { newAffiliation } : {}) };
  }

  /** Restores the life event, then any change of affiliation, which happens at the stage's end. */
  protected restoreCommon(saved: { lifeEvent: SavedLifeEvent, newAffiliation?: SavedAffiliation }, report: Report): void {
    this.ref.detectChanges();
    this.rle?.restore(saved.lifeEvent, report);
    if (saved.newAffiliation && !this.canChangeAffiliation) {
      //TODO: This is going to need to be expanded in the future.  Not all settings have a golden century.
      report('A separate affiliation change is unavailable in a Golden Century campaign.');
    } else if (saved.newAffiliation) {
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
