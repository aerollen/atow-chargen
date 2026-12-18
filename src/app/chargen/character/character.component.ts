import { AfterViewInit, ChangeDetectionStrategy, ChangeDetectorRef, Component, ElementRef, Input, QueryList, ViewChild, ViewChildren, inject } from '@angular/core';
import { Character } from '../../character/character';
import { kindOf } from '../../rules-engine/catalog';
import { EvaluationContext, decideConditions, isSatisfied } from '../../rules-engine/evaluate';
import { Award, resolveExperience, toAward } from '../../rules-engine/experience';
import { SuggestedModifier, lifeEventModifiers } from '../../rules-engine/life-events';
import { BirthContext, fieldAptitudeModifier, selectedPhenotype } from '../../rules-engine/phenotypes';
import { naturalAptitudeApplies } from '../../rules-engine/natural-aptitude';
import { Requirement } from '../../rules-engine/rules-data';
import { RulesService } from '../../rules-engine/rules.service';
import { TagId } from '../../rules-engine/tags/tags';
import { XpLedger } from '../../rules-engine/xp';
import { requirementsForDisplay } from '../../utils/reqs/requirements';
import { Affiliation, affiliationBindings, affiliationTags } from '../stages/affiliation';
import { availableModules, moduleFits, ModuleStageComponent } from '../stages/module-stage/module-stage.component';
import { Year } from '../../rules-engine/year';
import { stageContext, StageComponent } from '../stages/stage';
import { availableSchools, schoolCanStart, Stage3Component } from '../stages/stage3/stage3.component';
import { Stage0Component } from '../stages/stage0/stage0.component';
import { VitalsComponent } from './vitals/vitals.component';
import { SAVED_FORMAT, SAVED_VERSION, SavedCharacter, within } from '../../character/saved';
import { SourcedAward, SourcedRequirement, WrapUpStepComponent } from '../stages/wrap-up-step/wrap-up-step.component';

/** A stage added after childhood, education (3) or a life module (4), following the stage before it. */
export type RealLifeStage = { id: number, stage: 3 | 4, previous: StageComponent };

/**
 * The whole character: its stages, the XP they add up to, and the requirements
 * they leave it. Stages pass tags forward, so each one offers only what the
 * character's earlier choices allow.
 */
@Component({
  selector: 'app-character',
  templateUrl: './character.component.html',
  styleUrls: ['./character.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class CharacterComponent implements AfterViewInit {
  summaryExpanded = true;
  @Input({ required: true }) character!: Character;

  @ViewChild('vitals') vitals?: VitalsComponent;
  @ViewChild('stageZero') stageZero?: Stage0Component;
  @ViewChild('stageOne') stageOne?: ModuleStageComponent;
  @ViewChild('stageTwo') stageTwo?: ModuleStageComponent;
  @ViewChildren('realLife') realLife?: QueryList<StageComponent>;
  @ViewChild('itemizedExp') itemizedExp!: ElementRef<HTMLInputElement>;
  @ViewChild('itemizedReqs') itemizedReqs!: ElementRef<HTMLInputElement>;
  @ViewChild('wrapUpStep') wrapUpStep?: WrapUpStepComponent;

  /** Stages 3 and 4, oldest first. */
  RealLife: RealLifeStage[] = [];
  ghostBearPilotSkill?: string;
  dominionMilitaryService = false;
  rankTrack: SavedCharacter['rankTrack'];
  private wrapupOpened = false;
  private selectedRiverTab: 'stages' | 'wrapup' = 'stages';
  private nextId = 0;
  private ledgerCache?: { key: string, ledger: XpLedger };
  private experienceCache?: { ledger: XpLedger, experience: Award[] };
  private wrapUpAdjustments: SourcedAward[] = [];
  private wrapUpBaseSignature?: string;

  private readonly ref = inject(ChangeDetectorRef);
  private readonly rules = inject(RulesService);

  get hasWrapupTab(): boolean {
    if (!this.readyForWrapupStep) {
      this.wrapupOpened = false;
      this.selectedRiverTab = 'stages';
    }
    return this.wrapupOpened;
  }

  get activeRiverTab(): 'stages' | 'wrapup' {
    return this.hasWrapupTab ? this.selectedRiverTab : 'stages';
  }

  ngAfterViewInit(): void {
    // The summary reads the stages, which exist only once the view does.
    this.ref.detectChanges();
  }

  /** The stages after stage 0, oldest first. */
  get stages(): StageComponent[] {
    return [this.stageOne, this.stageTwo, ...(this.realLife?.toArray() ?? [])]
      .filter((stage): stage is StageComponent => !!stage);
  }

  universitySkillsThrough(previous: StageComponent): Award[] {
    const stages = this.stages;
    const end = stages.indexOf(previous);
    return stages.slice(0, end + 1).flatMap(stage => stage instanceof Stage3Component ? stage.universityFieldSkills : []);
  }

  internshipSkillsThrough(previous: StageComponent): Award[] {
    const stages = this.stages;
    return stages.slice(0, stages.indexOf(previous) + 1).flatMap(stage => stage instanceof Stage3Component ? stage.internshipFieldSkills : []);
  }

  careerFieldsThrough(previous: StageComponent): Award[][] {
    const stages = this.stages;
    return stages.slice(0, stages.indexOf(previous) + 1).flatMap(stage => stage instanceof Stage3Component ? stage.acquiredFieldSkills : stage instanceof ModuleStageComponent ? stage.acquiredFieldGroups.map(group => group.skills) : []);
  }

  careerFieldIdsThrough(previous: StageComponent): TagId[] {
    const stages = this.stages;
    return stages.slice(0, stages.indexOf(previous) + 1).flatMap(stage => stage instanceof Stage3Component ? stage.acquiredFieldIds : stage instanceof ModuleStageComponent ? stage.acquiredFieldGroups.map(group => group.id) : []);
  }

  /** The stage a new real-life stage would follow. */
  get latestStage(): StageComponent | undefined {
    return this.realLife?.last ?? this.stageTwo;
  }

  /** The character's affiliation at the end of its latest stage. */
  get currentAffiliation(): Affiliation | undefined {
    const stages = this.stages;
    return stages.length ? stages[stages.length - 1].currentAffiliation : this.stageZero?.currentAffiliation;
  }

  /* ---------- experience ---------- */

  /**
   * XP from the affiliations the character has held. It starts as stage 0's;
   * each stage that changes affiliation keeps a share of that and adds a share
   * of the new affiliation's, as the rule files set for the stage
   * (`Change.Experience`). A stage they don't list adds no affiliation XP.
   */
  get affiliationExperience(): Award[] {
    if (!this.stageZero?.currentAffiliation) return [];
    const scale = (awards: Award[], share: number) => share === 0 ? [] :
      awards.map(award => ({ ...award, Quantity: Math.floor(award.Quantity * share) }));
    let held = this.stageZero.affiliationExperience;
    for (const stage of this.stages) {
      const share = this.rules.affiliationChangeXp(stage.stage);
      const changed = stage.currentAffiliation.primary.Id !== stage.affiliation.primary.Id;
      if (share && changed) held = [...scale(held, share.Held), ...scale(stage.affiliationExperience, share.New)];
    }
    // Birth-origin penalties apply once, outside subsequent affiliation scaling.
    const birth = this.stageZero.currentAffiliation;
    const rasalhague = birth.subaffiliation?.Id === 'subaffiliation:rasalhague-native' ||
      birth.subaffiliation?.Id === 'subaffiliation:rasalhague-expatriate';
    const mercenaryOrigin = birth.primary.Id === 'affiliation:free-rasalhague' || rasalhague || this.modernDominion;
    if ((this.modernDominion && this.dominionMilitaryService) || this.stages.some(stage => {
      const tags = affiliationTags(stage.currentAffiliation);
      return (mercenaryOrigin && tags.includes('affiliation:independent-mercenary')) ||
        (rasalhague && !this.modernDominion && tags.includes('affiliation:comstar'));
    }))
      return [...held, { Stat: 'trait:reputation', Quantity: -100 }];
    return held;
  }

  private get baseAwards(): SourcedAward[] {
    return this.sourcedBaseAwards;
  }

  private get sourcedBaseAwards(): SourcedAward[] {
    const source = (awards: Award[], provenance: string): SourcedAward[] =>
      awards.map(award => ({ ...award, source: provenance }));
    const awards = [
      ...source(this.stageZero?.experience ?? [], this.stageZero?.title ?? 'Character defaults'),
      ...source(this.affiliationExperience, this.stageZero?.title ?? 'Affiliation experience'),
      ...this.stages.flatMap(stage => source(stage.experience, stage.title))
    ];
    const selection = this.rules.catalog.data.Phenotypes?.Selection;
    // An explicit step-0 choice supersedes the legacy zero-XP module picker.
    return selection && this.stageZero?.selectedPhenotype
      ? [...awards.filter(award => award.Stat !== selection.Stat), ...source(this.stageZero.phenotypeAward, this.stageZero.title)] : awards;
  }

  private get awards(): Award[] {
    const baseAwards = this.baseAwards;
    const selection = this.rules.catalog.data.Phenotypes?.Selection;
    const signature = JSON.stringify(baseAwards.filter(award => award.Stat !== selection?.Stat && !this.rules.catalog.stat(award.Stat)?.AttributeEffects));
    if (this.wrapUpBaseSignature !== undefined && signature !== this.wrapUpBaseSignature) {
      this.wrapUpAdjustments = [];
    }
    this.wrapUpBaseSignature = signature;
    return [...baseAwards, ...this.wrapUpAdjustments];
  }

  onWrapUpAdjustments(adjustments: SourcedAward[]): void {
    this.wrapUpAdjustments = adjustments.map(award => ({ ...award }));
    this.ref.markForCheck();
  }

  get legacyPhenotype(): string | undefined {
    return selectedPhenotype(this.rules.catalog, this.stageOne?.experience ?? []);
  }

  get birthContext(): BirthContext | undefined {
    if (!this.vitals) return undefined;
    return { year: this.vitals.yearOfBirth, context: { registry: this.rules.tags,
      tags: [...affiliationTags(this.stageZero?.currentAffiliation), ...(this.stageOne?.grantedTags ?? [])], known: 'all',
      stats: { catalog: this.rules.catalog, totals: XpLedger.fromAwards(this.rules.catalog, [...(this.stageZero?.experience ?? []), ...(this.stageOne?.experience ?? [])]).totals } } };
  }

  /** The character's XP in every stat. */
  get ledger(): XpLedger {
    const awards = this.awards;
    const key = JSON.stringify([awards, this.birthContext?.year, this.birthContext?.context.tags]);
    if (this.ledgerCache?.key !== key) {
      const { ledger } = resolveExperience(this.rules.catalog, awards, this.birthContext);
      this.ledgerCache = { key, ledger };
    }
    return this.ledgerCache.ledger;
  }

  get TotalExp(): number {
    return this.ledger.total;
  }

  get modernDominion(): boolean {
    const origin = this.stageZero?.currentAffiliation?.primary;
    return origin?.Id === 'affiliation:ghost-bear-dominion' && origin.Citation?.Book === 'book:era-report-3145';
  }

  get ghostBearPilotSkills() {
    if (!this.stageTwo?.grantedTags.includes('field:clan-aerospace-warrior') ||
        !affiliationTags(this.stageZero?.currentAffiliation).includes('affiliation:clan-ghost-bear') ||
        this.ledger.phenotype.id !== 'phenotype:mechwarrior' || !this.vitals?.startingYear) return undefined;
    const field = this.rules.fields(this.vitals.startingYear).find(f => f.Id === 'field:clan-aerospace-warrior');
    return field?.Skills.flatMap(s => 'Stat' in s ? [{ key: this.rules.catalog.key(s), label: this.rules.catalog.label(s) }] : []);
  }

  aptitudeModifier(award: Award): number | undefined {
    const skills = this.ghostBearPilotSkills;
    if (skills) return skills.some(s => s.key === this.ghostBearPilotSkill && s.key === this.rules.catalog.key(award)) ? -1 : 0;
    const year = this.vitals?.startingYear;
    return year === undefined ? 0 : fieldAptitudeModifier(this.ledger.phenotype, this.rules.fields(year), award);
  }

  naturalAptitude(award: Award): boolean {
    return naturalAptitudeApplies(this.rules.catalog, this.ledger, award);
  }

  get aptitudeUnresolved(): boolean {
    const aptitude = this.ledger.phenotype;
    const year = this.vitals?.startingYear;
    return !!aptitude.fieldAptitude && (year === undefined || !this.rules.fields(year).some(field => field.Id === aptitude.fieldAptitudeField));
  }

  /** XP by stat, by kind and then in catalog order. */
  get Experience(): Award[] {
    const ledger = this.ledger;
    if (this.experienceCache?.ledger !== ledger) {
      const kinds = this.rules.catalog.allKinds.map(kind => kind.Id);
      const stats = this.rules.catalog.allStats.map(stat => stat.Id);
      const experience = ledger.all
        .map((entry, index) => ({ entry, index }))
        .filter(({ entry }) => entry.Xp !== 0 || this.rules.catalog.validLevels(entry.Ref)?.includes(0))
        .sort((left, right) =>
          kinds.indexOf(kindOf(left.entry.Ref.Stat)) - kinds.indexOf(kindOf(right.entry.Ref.Stat)) ||
          stats.indexOf(left.entry.Ref.Stat) - stats.indexOf(right.entry.Ref.Stat) ||
          left.index - right.index)
        .flatMap(({ entry }) => toAward(this.rules.catalog, entry.Ref, entry.Xp) ?? []);
      this.experienceCache = { ledger, experience };
    }
    return this.experienceCache.experience;
  }

  /** Signed event XP is included in the ledger but must not consume or replenish the pool. */
  private get lifeEventExperience(): number {
    return this.stages.flatMap(stage => stage.rle?.experience ?? []).reduce((total, award) => total + award.Quantity, 0);
  }

  /* ---------- tags ---------- */

  /** Character choices, besides affiliations. */
  get grantedTags(): TagId[] {
    const tags = this.stages.flatMap(stage => stage.grantedTags);
    if (this.rankTrack) tags.push(`rank:${this.rankTrack}`);
    return tags;
  }

  get hasOfficerTraining(): boolean {
    return this.grantedTags.includes('field:officer-training');
  }

  get rankLevel(): number {
    return this.ledger.level({ Stat: 'trait:rank' }) ?? 0;
  }

  get rankGrade(): string | undefined {
    const tp = this.rankLevel;
    if (this.rankTrack === 'officer' && this.hasOfficerTraining && tp >= 4 && tp <= 15) return `O${tp - 3}`;
    if (this.rankTrack === 'enlisted' && tp >= 1 && tp <= 12) return `E${tp}`;
    return undefined;
  }

  get rankProblem(): string | undefined {
    if (this.hasOfficerTraining && this.rankTrack !== 'officer') return 'Officer Training requires an officer grade. Select Officer to continue.';
    if (!this.hasOfficerTraining && this.rankTrack === 'officer') return 'Officer rank requires Officer Training.';
    if (this.rankTrack === 'enlisted' && this.rankLevel > 12) return 'Enlisted grades end at E12.';
    return undefined;
  }

  /** The tags a stage and the stages before it grant: what the next stage starts with. */
  tagsThrough(stage: StageComponent): TagId[] {
    return [...stage.priorTags, ...stage.grantedTags];
  }

  /** The life-event roll modifiers for a stage starting in a year with an affiliation. */
  modifiersFor(year: Year | undefined, affiliation: Affiliation | undefined, stage: StageComponent): SuggestedModifier[] {
    if (year === undefined) return [];
    const context: EvaluationContext = {
      registry: this.rules.tags,
      tags: [...this.tagsThrough(stage), ...affiliationTags(affiliation)],
      known: 'all',
      years: { birth: this.vitals?.yearOfBirth, module: year, campaign: this.vitals?.startingYear }
    };
    return lifeEventModifiers(this.rules.lifeEventModifiers(year), context, this.vitals?.targetExperience ?? this.rules.vitals.TargetExperience);
  }

  /* ---------- requirements ---------- */

  /** Everything the character must still meet, retaining its originating stage. */
  private get sourcedReqs(): SourcedRequirement[] {
    const defaults = this.rules.files.defaults.Prereq;
    const context: EvaluationContext = {
      registry: this.rules.tags,
      tags: [...this.grantedTags, ...affiliationTags(this.currentAffiliation)],
      known: 'all',
      stats: { catalog: this.rules.catalog, totals: this.ledger.totals, level: ref => this.ledger.level(ref) },
      years: { birth: this.vitals?.yearOfBirth, campaign: this.vitals?.startingYear }
    };
    return [
      ...(defaults ? [{ requirement: defaults, source: 'Character defaults' }] : []),
      ...(this.stageZero?.reqs ?? []).map(requirement => ({ requirement, source: this.stageZero!.title })),
      ...(this.stageZero?.affReqs ?? []).map(requirement => ({ requirement, source: this.stageZero!.title })),
      ...this.stages.flatMap(stage => stage.reqs.map(requirement => ({ requirement, source: stage.title })))
    ]
      .map(entry => ({ ...entry, requirement: decideConditions(entry.requirement, context) }))
      .filter(entry => !isSatisfied(entry.requirement));
  }

  /** Everything the character must still meet, with conditions its XP decides applied. */
  get Reqs(): Requirement[] {
    return this.sourcedReqs.map(entry => entry.requirement);
  }

  get ReqsForDisplay(): Requirement[] {
    return requirementsForDisplay(this.rules.catalog, this.Reqs);
  }

  /* ---------- real-life stages ---------- */

  /** Whether another stage fits before the character's starting year. */
  get canAddRealLifeStage(): boolean {
    return this.canOfferRealLifeStage(3) || this.canOfferRealLifeStage(4);
  }

  canOfferRealLifeStage(stage: 3 | 4): boolean {
    const previous = this.latestStage;
    const vitals = this.vitals;
    if (!previous || !vitals) return false;
    if (previous.nextStage !== undefined && previous.nextStage !== stage) return false;
    const year = previous.changeYear;
    const cutoff = vitals.startingYear;
    if (year === undefined || year >= cutoff) return false;
    const affiliation = previous.currentAffiliation;
    const context = { ...stageContext(this.rules, affiliation, this.tagsThrough(previous)), years: { birth: vitals.yearOfBirth, module: year, campaign: cutoff } };
    const bindings = affiliationBindings(affiliation);
    if (stage === 3) {
      const first = this.rules.levels.find(level => level.First);
      return availableSchools(this.rules.schools(year), context, bindings)
        .some(school => schoolCanStart(school, first, cutoff - year, context, bindings));
    }
    return availableModules(this.rules, year, stage, context, bindings, previous.grantedTags)
      .some(module => moduleFits(module, year, vitals.yearOfBirth, cutoff, context, bindings));
  }

  /** Whether the latest real-life stage still has choices to make. */
  get latestRealLifeIncomplete(): boolean {
    return this.RealLife.length !== 0 && !(this.realLife?.last?.isComplete ?? false);
  }

  addRealLife(stage: 3 | 4): void {
    const previous = this.latestStage;
    if (!previous?.isComplete || !this.canOfferRealLifeStage(stage)) return;
    this.appendRealLife(stage, previous);
  }

  private appendRealLife(stage: 3 | 4, previous: StageComponent): void {
    this.RealLife = [...this.RealLife, { id: this.nextId++, stage, previous }];
    this.wrapupOpened = false;
    this.selectedRiverTab = 'stages';
    this.ref.detectChanges();
  }

  removeRealLife(): void {
    this.RealLife = this.RealLife.slice(0, -1);
    this.wrapupOpened = false;
    this.selectedRiverTab = 'stages';
    this.ref.detectChanges();
  }

  /** Drops the real-life stages, which may no longer fit after stage 2. */
  resetRealLife(): void {
    if (this.RealLife.length === 0 && !this.wrapupOpened) return;
    this.RealLife = [];
    this.wrapupOpened = false;
    this.selectedRiverTab = 'stages';
    this.ref.detectChanges();
  }

  /* ---------- saving and loading ---------- */

  /** Every choice made so far, to save. */
  snapshot(): SavedCharacter | undefined {
    if (!this.vitals || !this.stageZero) return undefined;
    return {
      format: SAVED_FORMAT,
      version: SAVED_VERSION,
      vitals: this.vitals.snapshot(),
      stage0: this.stageZero.snapshot(),
      ...(this.ghostBearPilotSkills && this.ghostBearPilotSkill ? { ghostBearPilotSkill: this.ghostBearPilotSkill } : {}),
      ...(this.modernDominion && this.dominionMilitaryService ? { dominionMilitaryService: true } : {}),
      ...(this.rankTrack ? { rankTrack: this.rankTrack } : {}),
      stages: this.stages.map(stage => stage.snapshot()),
      ...(this.wrapUpAdjustments.length ? { adjustments: this.wrapUpAdjustments } : {})
    };
  }

  /**
   * Makes a saved character's choices again, stage by stage, so each stage
   * offers its options from the ones before it. Returns what couldn't be
   * loaded; loading stops at a stage that can't be completed.
   */
  restore(saved: SavedCharacter): string[] {
    const problems: string[] = [];
    const report = (problem: string) => problems.push(problem);
    if (!this.vitals || !this.stageZero) return ['The character form isn’t ready.'];
    this.ghostBearPilotSkill = saved.ghostBearPilotSkill;
    this.dominionMilitaryService = !!saved.dominionMilitaryService;
    this.rankTrack = saved.rankTrack;
    this.vitals.restore(saved.vitals, within(report, 'Vitals'));
    this.ref.detectChanges();
    this.stageZero.restore(saved.stage0, within(report, this.stageZero.title));
    this.ref.detectChanges();

    let previous: StageComponent | undefined;
    for (const [index, stage] of saved.stages.entries()) {
      const blocked = !!previous && !previous.isComplete;
      if (blocked || (index >= 2 && previous?.changeYear === undefined)) {
        // Stages saved before anything was chosen in them are no loss.
        const lost = saved.stages.slice(index).filter(rest => rest.stage === 3 ? !!rest.school : !!rest.module).length;
        if (lost) problems.push(`The remaining ${lost} stage(s) couldn\u2019t be loaded, since the one before isn\u2019t complete.`);
        break;
      }
      if (index >= 2 && previous?.nextStage !== undefined && previous.nextStage !== stage.stage) {
        report(`Stage ${previous.nextStage} must immediately follow ${previous.title}; the remaining stages could not be loaded.`);
        break;
      }
      if (index >= 2 && previous) this.appendRealLife(stage.stage === 3 ? 3 : 4, previous);
      const target = index === 0 ? this.stageOne : index === 1 ? this.stageTwo : this.realLife?.last;
      if (!target) break;
      const reportStage = within(report, target.title);
      target.restore(stage, reportStage);
      this.ref.detectChanges();
      if (this.stageOverruns(target, this.vitals.startingYear)) {
        reportStage('this stage ends after the campaign start year; consider changing or removing it before Wrap-up, or consider changing the characters age to fit within the campaign timeline.');
      }
      previous = target;
    }
    const selection = this.rules.catalog.data.Phenotypes?.Selection;
    this.wrapUpBaseSignature = JSON.stringify(this.baseAwards.filter(award => award.Stat !== selection?.Stat && !this.rules.catalog.stat(award.Stat)?.AttributeEffects));
    this.wrapUpAdjustments = (saved.adjustments ?? []).filter(award => {
      const issues = this.rules.catalog.validate(award, 'Wrap-up');
      problems.push(...issues);
      return !issues.length;
    });
    this.ref.markForCheck();
    return problems;
  }

  /* ---------- summary toggles ---------- */

  showHideItemizedExp(_: Event): void {
    this.toggleItemizedList(this.itemizedExp);
  }

  showHideItemizedReqs(_: Event): void {
    this.toggleItemizedList(this.itemizedReqs);
  }

  private toggleItemizedList(input: ElementRef<HTMLInputElement>): void {
    input.nativeElement.value = input.nativeElement.value === 'on' ? 'off' : 'on';
  }

  get readyForWrapupStep(): boolean {
    if (!this.vitals || !this.stageZero?.isComplete || !this.stageOne || !this.stageTwo || this.ledger.phenotype.problems.length) return false;
    const cutoff = this.vitals.startingYear;
    if (!this.stages.every(stage => stage.isComplete && !this.stageOverruns(stage, cutoff))) return false;
    if (this.latestStage?.nextStage !== undefined || this.rankProblem) return false;
    if (this.ghostBearPilotSkills?.every(s => s.key !== this.ghostBearPilotSkill)) return false;
    if (this.canAddRealLifeStage) return false;
    // In Theory a character could be ready to start at the end of stage 2
    //  For example, a capellan could take civilian job stage 2 and start at age 18.
    return true;
  }

  private stageOverruns(stage: StageComponent, cutoff: number): boolean {
    const end = stage.stageEndYear;
    return end !== undefined && end > cutoff;
  }
  
  wrapup(): void {
    if (!this.readyForWrapupStep) return;
    this.wrapupOpened = true;
    this.selectedRiverTab = 'wrapup';
    this.ref.detectChanges();
  }

  selectRiverTab(tab: 'stages' | 'wrapup'): void {
    this.selectedRiverTab = tab;
    this.ref.detectChanges();
  }


  get wrapUpState(): { baseAwards: SourcedAward[]; adjustments: SourcedAward[]; xpPool: number } {
    const startingXp = this.vitals?.targetExperience ?? this.rules.vitals.TargetExperience;
    // The resolved ledger already excludes refunded XP; do not add it again.
    const fieldRebates = this.stages.reduce((total, stage) =>
      total + (stage instanceof Stage3Component || stage instanceof ModuleStageComponent ? stage.fieldRebate : 0), 0);
    const xpPool = startingXp - this.ledger.total + fieldRebates + this.lifeEventExperience;
    // Preserve raw inputs so removing an adjustment can restore canceled traits.
    return { baseAwards: this.baseAwards, adjustments: this.wrapUpAdjustments, xpPool };
  }
}
