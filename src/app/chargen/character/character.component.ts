import { AfterViewInit, ChangeDetectionStrategy, ChangeDetectorRef, Component, Input, QueryList, ViewChild, ViewChildren, inject } from '@angular/core';
import { disclosure } from '../../utils/disclosure';
import { Character } from '../../character/character';
import { Rank } from '../../character/rank';
import { kindOf } from '../../rules-engine/catalog';
import { EvaluationContext, decideConditions, isSatisfied } from '../../rules-engine/evaluate';
import { Award, resolveExperience, toAward } from '../../rules-engine/experience';
import { SuggestedModifier, lifeEventModifiers } from '../../rules-engine/life-events';
import { BirthContext, fieldAptitudeModifier, selectedPhenotype } from '../../rules-engine/phenotypes';
import { naturalAptitudeApplies } from '../../rules-engine/natural-aptitude';
import { Requirement } from '../../rules-engine/rules-data';
import { comStarMilitaryAwards } from '../../rules-engine/affiliation-benefits';
import { externalService, isOrder, isProtoMechTraining } from '../../rules-engine/rules';
import { GOLDEN_CENTURY, RulesService } from '../../rules-engine/rules.service';
import { TagId } from '../../rules-engine/tags/tags';
import { XpLedger } from '../../rules-engine/xp';
import { requirementsForDisplay } from '../../utils/reqs/requirements';
import { Affiliation } from '../stages/affiliation';
import { availableModules, clanWarriorFieldPicksValid, moduleFits, ModuleStageComponent } from '../stages/module-stage/module-stage.component';
import { Year } from '../../rules-engine/year';
import { stageContext, StageComponent } from '../stages/stage';
import { schoolCanStart, Stage3Component } from '../stages/stage3/stage3.component';
import { Schooling } from '../stages/stage3/schooling';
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
  providers: [{ provide: GOLDEN_CENTURY, useFactory: () => {
    const owner = inject(CharacterComponent);
    return () => owner.character.goldenCentury;
  } }],
  templateUrl: './character.component.html',
  styleUrls: ['./character.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class CharacterComponent implements AfterViewInit {
  readonly summary = {
    ...disclosure(true),
    experience: disclosure(true),
    requirements: disclosure(true),
  };
  @Input({ required: true }) character!: Character;

  @ViewChild('vitals') vitals?: VitalsComponent;
  @ViewChild('stageZero') stageZero?: Stage0Component;
  @ViewChild('stageOne') stageOne?: ModuleStageComponent;
  @ViewChild('stageTwo') stageTwo?: ModuleStageComponent;
  @ViewChildren('realLife') realLife?: QueryList<StageComponent>;
  @ViewChild('wrapUpStep') wrapUpStep?: WrapUpStepComponent;

  /** Stages 3 and 4, oldest first. */
  RealLife: RealLifeStage[] = [];
  ghostBearPilotSkill?: string;
  private nextId = 0;
  private ledgerCache?: { key: string, ledger: XpLedger };
  private experienceCache?: { ledger: XpLedger, experience: Award[] };
  private wrapUpAdjustments: SourcedAward[] = [];
  private wrapUpBaseSignature?: string;

  private readonly ref = inject(ChangeDetectorRef);
  private readonly rules = inject(RulesService);
  private readonly schooling = new Schooling(this.rules);

  readonly tabs = this.createTabs();

  private createTabs() {
    // No selection means Life Path alone, before Wrap-up has opened.
    let selected: 'stages' | 'wrapup' | undefined;
    const selection = () => {
      if (selected && !this.readyForWrapupStep) selected = undefined;
      return selected;
    };

    const tab = (id: 'stages' | 'wrapup', label: string) => ({
      label,

      get active() { return (selection() ?? 'stages') === id; },

      select: () => {
        if (id === 'wrapup' && !this.readyForWrapupStep) return;
        if (id === 'wrapup' || selection()) selected = id;
        this.ref.detectChanges();
      },
    });
    const stages = tab('stages', 'Life Path');
    const wrapup = tab('wrapup', 'Wrap-up');

    return {
      stages,
      wrapup,
      items: [stages, wrapup],

      get visible() { return selection() !== undefined; },

      close() {
        const wasOpen = selected !== undefined;
        selected = undefined;
        return wasOpen;
      },
    };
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
    return this.character?.currentAffiliation(this.stageZero, this.stages)
      ?? (this.stages.length ? this.stages[this.stages.length - 1].currentAffiliation : this.stageZero?.currentAffiliation);
  }

  /* ---------- experience ---------- */

  get affiliationExperience(): Award[] {
    const hasPenalty = Boolean(this.serviceDescription && (this.character?.joinedExternalService || this.joinedComStar));
    return this.character?.affiliationExperience(this.rules, this.stageZero, this.stages, hasPenalty) ?? [];
  }

  private get baseAwards(): SourcedAward[] {
    return this.sourcedBaseAwards;
  }

  private get sourcedBaseAwards(): SourcedAward[] {
    const hasPenalty = Boolean(this.serviceDescription && (this.character?.joinedExternalService || this.joinedComStar));
    return this.character?.sourcedBaseAwards(this.rules, this.stageZero, this.stages, hasPenalty) ?? [];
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
    return { year: this.vitals.age.yearOfBirth, context: { registry: this.rules.tags,
      tags: [...(this.stageZero?.birthAffiliation?.tags() ?? []), ...(this.stageOne?.grantedTags ?? [])], known: 'all',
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

  get serviceDescription() {
    const birth = this.stageZero?.birthAffiliation;
    return birth && externalService(birth.primary, birth.subaffiliation);
  }

  private get joinedComStar(): boolean {
    return !!this.serviceDescription?.comStar &&
      ((this.stageZero?.currentAffiliation?.tags() ?? []).includes('affiliation:comstar') ||
       this.stages.some(stage => stage.currentAffiliation.tags().includes('affiliation:comstar')));
  }

  get ghostBearPilotSkills() {
    if (!this.stageTwo?.grantedTags.includes('field:clan-aerospace-warrior') ||
        !(this.stageZero?.birthAffiliation?.tags() ?? []).includes('affiliation:clan-ghost-bear') ||
        this.ledger.phenotype.fieldAptitudeField !== 'field:clan-mechwarrior') return undefined;
    // Golden Century, Clan Notes: substitute only an existing aptitude, using the Sibko Field's rules year.
    const grant = this.stageTwo.currentOption?.FieldAwards?.find(g => g.Field === 'field:clan-aerospace-warrior');
    return grant && this.rules.grantedField(grant).Skills.flatMap(s => 'Stat' in s ? [{ key: this.rules.catalog.key(s), label: this.rules.catalog.label(s) }] : []);
  }

  aptitudeModifier(award: Award): number | undefined {
    const skills = this.ghostBearPilotSkills;
    if (skills) return skills.some(s => s.key === this.ghostBearPilotSkill && s.key === this.rules.catalog.key(award)) ? -1 : 0;
    const year = this.vitals?.age.startingYear;
    if (year === undefined) return 0;
    const phenotype = this.ledger.phenotype;
    const chosen = phenotype.fieldAptitudeField === 'field:clan-cavalry'
      ? this.stageTwo?.acquiredFieldGroups.find(group => group.id === phenotype.fieldAptitudeField)?.skills : undefined;
    return fieldAptitudeModifier(phenotype, this.rules.fields(year), award, chosen);
  }

  naturalAptitude(award: Award): boolean {
    return naturalAptitudeApplies(this.rules.catalog, this.ledger, award);
  }

  get aptitudeUnresolved(): boolean {
    const aptitude = this.ledger.phenotype;
    const year = this.vitals?.age.startingYear;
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
    if (this.character?.rankTrack) tags.push(`rank:${this.character.rankTrack}`);
    return tags;
  }

  get hasOfficerTraining(): boolean {
    return this.grantedTags.includes('field:officer-training');
  }

  get rankLevel(): number {
    return this.ledger.level({ Stat: 'trait:rank' }) ?? 0;
  }

  get rank(): Rank {
    return new Rank(this.character?.rankTrack, this.rankLevel, this.hasOfficerTraining);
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
      tags: [...this.tagsThrough(stage), ...(affiliation?.tags() ?? [])],
      known: 'all',
      years: { birth: this.vitals?.age.yearOfBirth, module: year, campaign: this.vitals?.age.startingYear }
    };
    return lifeEventModifiers(this.rules.lifeEventModifiers(year), context, this.vitals?.targetExperience ?? this.rules.vitals.TargetExperience);
  }

  /* ---------- requirements ---------- */

  /** Everything the character must still meet, retaining its originating stage. */
  private get sourcedReqs(): SourcedRequirement[] {
    const defaults = this.rules.files.defaults.Prereq;
    const context: EvaluationContext = {
      registry: this.rules.tags,
      tags: [...this.grantedTags, ...(this.currentAffiliation?.tags() ?? [])],
      known: 'all',
      stats: { catalog: this.rules.catalog, totals: this.ledger.totals, level: ref => this.ledger.level(ref) },
      years: { birth: this.vitals?.age.yearOfBirth, campaign: this.vitals?.age.startingYear }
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

  readonly stage3Offer = this.stageOffer(3);
  readonly stage4Offer = this.stageOffer(4);
  readonly stageOffers = [this.stage3Offer, this.stage4Offer];

  private stageOffer(stage: 3 | 4) {
    const available = () => this.canOfferRealLifeStage(stage);
    const incomplete = () => this.RealLife.length !== 0 && !this.realLife?.last?.isComplete;
    return {
      stage,

      get available() { return available(); },

      get disabled() { return incomplete(); },

      add: () => {
        const previous = this.latestStage;
        if (previous?.isComplete && !incomplete() && available()) this.appendRealLife(stage, previous);
      },
    };
  }

  /** Whether another stage fits before the character's starting year. */
  get canAddRealLifeStage(): boolean {
    return this.stageOffers.some(offer => offer.available);
  }

  private canOfferRealLifeStage(stage: 3 | 4): boolean {
    const previous = this.latestStage;
    const vitals = this.vitals;
    if (!previous || !vitals) return false;
    if (previous.nextStage !== undefined && previous.nextStage !== stage) return false;
    const year = previous.changeYear;
    const cutoff = vitals.age.startingYear;
    if (year === undefined || year >= cutoff) return false;
    const affiliation = previous.currentAffiliation;
    const context = { ...stageContext(this.rules, affiliation, this.tagsThrough(previous)), years: { birth: vitals.age.yearOfBirth, module: year, campaign: cutoff } };
    const bindings = affiliation?.bindings() ?? {};
    if (stage === 3) {
      const first = this.rules.levels.find(level => level.First);
      return this.schooling.schools(year, affiliation, context, bindings, this.character.goldenCentury)
        .some(school => schoolCanStart(school, first, cutoff - year, context, bindings));
    }
    // TODO: this needs a looking at, the eventual goal might be to allow custom settings beyond the current one.  For example I don't know if gothic has a golden century at all!
    return availableModules(this.rules, year, stage, context, bindings, previous.grantedTags, this.character.goldenCentury)
      .some(module => moduleFits(module, year, vitals.age.yearOfBirth, cutoff, context, bindings));
  }

  private appendRealLife(stage: 3 | 4, previous: StageComponent): void {
    this.RealLife = [...this.RealLife, { id: this.nextId++, stage, previous }];
    this.tabs.close();
    this.ref.detectChanges();
  }

  removeRealLife(): void {
    this.RealLife = this.RealLife.slice(0, -1);
    this.tabs.close();
    this.ref.detectChanges();
  }

  /** Campaigns have disjoint origins. Clear the previous path before the summary reads it. */
  campaignChanged(): void {
    this.stageZero?.clearOrigin();
    this.resetRealLife();
  }

  /** Drops the real-life stages, which may no longer fit after stage 2. */
  resetRealLife(): void {
    const wasOpen = this.tabs.close();
    if (!this.RealLife.length && !wasOpen) return;
    this.RealLife = [];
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
      ...(this.serviceDescription && this.character?.joinedExternalService ? { joinedExternalService: true } : {}),
      ...(this.character?.rankTrack ? { rankTrack: this.character.rankTrack } : {}),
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
    this.character.joinedExternalService = !!saved.joinedExternalService;
    this.character.rankTrack = saved.rankTrack;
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
      if (stage.stage === 3 && previous && !this.rules.canEnterStage3(previous.currentAffiliation.tags(), this.character.goldenCentury)) {
        report('Golden Century Warriors cannot enter Stage 3; the remaining stages could not be loaded.');
        break;
      }
      if (index >= 2 && previous) this.appendRealLife(stage.stage === 3 ? 3 : 4, previous);
      const target = index === 0 ? this.stageOne : index === 1 ? this.stageTwo : this.realLife?.last;
      if (!target) break;
      const reportStage = within(report, target.title);
      target.restore(stage, reportStage);
      this.ref.detectChanges();
      if (this.stageOverruns(target, this.vitals.age.startingYear)) {
        reportStage('this stage ends after the campaign start year; consider changing or removing it before Wrap-up, or consider changing the characters age to fit within the campaign timeline.');
      }
      previous = target;
    }
    const selection = this.rules.catalog.data.Phenotypes?.Selection;
    this.wrapUpBaseSignature = JSON.stringify(this.baseAwards.filter(award => award.Stat !== selection?.Stat && !this.rules.catalog.stat(award.Stat)?.AttributeEffects));
    this.wrapUpAdjustments = (saved.adjustments ?? []).filter(award => {
      const issues = this.rules.catalog.validate(award, 'Wrap-up');
      if (this.character.goldenCentury && award.Quantity > 0 && isProtoMechTraining(award))
        issues.push('Wrap-up: ProtoMech training is unavailable in the Golden Century.');
      problems.push(...issues);
      return !issues.length;
    });
    this.ref.markForCheck();
    return problems;
  }

  get missingWarriorSkills(): boolean {
    const picks = this.stageZero?.aff?.subaff?.elstarPicks?.[2]?.experience;
    const latest = this.latestStage;
    if (!picks || picks.length !== 3 || !latest) return false;
    const ids = this.careerFieldIdsThrough(latest);
    return !clanWarriorFieldPicksValid(picks, 'elstar', ids, ids, this.careerFieldsThrough(latest));
  }

  get readyForWrapupStep(): boolean {
    if (this.missingWarriorSkills) return false;
    if (!this.vitals || !this.stageZero?.isComplete || !this.stageOne || !this.stageTwo || this.ledger.phenotype.problems.length) return false;
    const cutoff = this.vitals.age.startingYear;
    if (!this.stages.every(stage => stage.isComplete && !this.stageOverruns(stage, cutoff))) return false;
    if (this.latestStage?.nextStage !== undefined || this.rank.problem) return false;
    if (this.ghostBearPilotSkills?.every(s => s.key !== this.ghostBearPilotSkill)) return false;
    return true;
  }

  private stageOverruns(stage: StageComponent, cutoff: number): boolean {
    const end = stage.stageEndYear;
    return end !== undefined && end > cutoff;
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
