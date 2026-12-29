import { ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, Input, OnDestroy, OnInit, Output, ViewChild } from '@angular/core';
import { Observable, Subscription } from 'rxjs';
import { EvaluationContext, evaluate } from '../../../rules-engine/evaluate';
import { Award, Bindings, experienceTotal } from '../../../rules-engine/experience';
import { Experience, ModuleFieldAward, OptionEntry, Requirement } from '../../../rules-engine/rules-data';
import { Field, marianPrereqs, Module, ModuleOption } from '../../../rules-engine/rules';
import { kindOf } from '../../../rules-engine/catalog';
import { StatRef } from '../../../rules-engine/catalog';
import { matches, resolveBindings } from '../../../rules-engine/xp';
import { RulesService } from '../../../rules-engine/rules.service';
import { TagId } from '../../../rules-engine/tags/tags';
import { Year } from '../../../rules-engine/year';
import { ExpComponent } from '../../../utils/exp/exp.component';
import { availableChoices, hybridNative, StageComponent } from '../stage';
import { EMPTY_EXPERIENCE, Report, SavedModuleStage, SavedStage } from '../../../character/saved';
import { isAffiliationLanguageAward } from '../affiliation';

/** Field requirements for a module's actual field identities. */
export function moduleFieldRequirements(fields: readonly Field[], tags: readonly TagId[], ignorePhenotype: boolean, navalField?: TagId): Requirement[] {
  return fields.filter(field => tags.includes(field.Id)).flatMap(field => {
    const req = field.Prereq;
    if (!req) return [];
    // TODO: Sibko waives prior DropShip training, not the selected Field's stat checks.  This should be encoded somewhere in the rules json but is hardcoded for now.
    if (field.Id === navalField && 'And' in req)
      return [{ ...req, And: req.And.filter(part => !('Tag' in part && part.Tag === 'field:pilot-dropship')) }];
    if (!ignorePhenotype) return [req]; //TODO: This needs to be encoded in the rules json.
    if ('Stat' in req && req.Stat === 'trait:phenotype') return [];
    if (!('And' in req)) return [req];
    return [{ ...req, And: req.And.filter(part => !('Stat' in part && part.Stat === 'trait:phenotype')) }];
  });
}

/** Old saves already spent the rebate as flexible XP; new selections leave it in the pool. */
export function separateFieldRebate(entries: readonly Experience[], rebate: number, legacy: boolean): Experience[] {
  if (legacy || !rebate) return [...entries];
  return entries.map(entry => 'Set' in entry ? { ...entry, Quantity: entry.Quantity - rebate } : entry);
}

/** Core Civilian Job: without any Field, its four-skill award becomes flexible XP. */
export function civilianJobExperience(entries: readonly Experience[], priorTags: readonly TagId[]): Experience[] {
  // TODO: this mechanism needs another pass, the behavior is too tied to what setting the game is being played in, a different world like macross or something might have different rules. 
  if (priorTags.some(tag => tag.startsWith('field:'))) return [...entries];
  const index = entries.findIndex(entry => 'Pick' in entry && entry.Quantity === 20 && entry.Pick.Count === 4);
  if (index < 0) return [...entries];
  return [...entries.slice(0, index), ...entries.slice(index + 1), { Set: { Options: [{ AnyOf: 'attribute' }, { AnyOf: 'trait' }, { AnyOf: 'skill' }] }, Quantity: 80 /** TODO: I suspect I put this as a placeholder. */ }];
}

/** Four distinct concrete skills must all be present in the same field. */
export function civilianJobFieldMatches(awards: readonly Award[], fields: readonly (readonly StatRef[])[]): boolean {
  if (awards.length !== 4) return false;
  return fields.some(field => tourFieldPicksValid(awards, field));
}

export function tourFieldPicksValid(awards: readonly Award[], eligible: readonly StatRef[]): boolean {
  const key = (award: StatRef) => JSON.stringify([award.Stat, Object.entries(award.Params ?? {}).sort(([a], [b]) => a.localeCompare(b))]);
  return new Set(awards.map(key)).size === awards.length && awards.every(award => eligible.some(skill => matches(skill, award) && matches(award, skill)));
}

/** Match each held Field occurrence to a separate nonempty group of resolved skills. */
function fieldsResolved(tags: readonly TagId[], ids: readonly TagId[], skills: readonly (readonly StatRef[])[], eligible: (id: TagId) => boolean): boolean {
  const remaining = ids.filter((_, index) => skills[index]?.length);
  return tags.every(id => {
    if (!id.startsWith('field:') || !eligible(id)) return true;
    const index = remaining.indexOf(id);
    if (index < 0) return false;
    remaining.splice(index, 1);
    return true;
  });
}

export function serviceFieldPicksValid(awards: readonly Award[], tags: readonly TagId[], ids: readonly TagId[], fields: readonly (readonly StatRef[])[]): boolean {
  if (awards.length !== 4 || !tourFieldPicksValid(awards, awards)) return false;
  const held = tags.filter(tag => tag.startsWith('field:'));
  if (!held.length || !fieldsResolved(held, ids, fields, () => true)) return true;
  return tourFieldPicksValid(awards, fields.flatMap((skills, index) => held.includes(ids[index]) ? [...skills] : []));
}

const clanWarriorFields: readonly TagId[] = ['field:clan-aerospace-warrior', 'field:clan-cavalry', 'field:clan-elemental', 'field:clan-mechwarrior', 'field:clan-protomech-warrior'];

type WarriorMode = 'washout' | 'cloister';

function warriorGroups(mode: WarriorMode, tags: readonly TagId[], ids: readonly TagId[], fields: readonly (readonly StatRef[])[]) {
  const held = tags.filter(tag => tag.startsWith('field:'));
  if (!held.length || !held.every(tag => clanWarriorFields.includes(tag) ||
    (mode === 'cloister' && tag === 'field:clan-basic-training') ||
    (tag === 'field:infantry' && tags.includes('module-2:freeborn-sibko'))) ||
    !fieldsResolved(held, ids, fields, () => true)) return undefined;
  const groups = fields.filter((_, index) => held.includes(ids[index]));
  return mode === 'cloister' ? [groups.flat()] : groups;
}

export function clanWarriorFieldPicksValid(awards: readonly Award[], mode: WarriorMode, tags: readonly TagId[], ids: readonly TagId[], fields: readonly (readonly StatRef[])[]): boolean {
  const count = mode === 'washout' ? 2 : 3;
  if (awards.length !== count || !tourFieldPicksValid(awards, awards)) return false;
  const eligible = warriorGroups(mode, tags, ids, fields);
  return !eligible || eligible.some(field => tourFieldPicksValid(awards, field));
}

export function insiderFieldPicksValid(awards: readonly Award[], eligible: readonly StatRef[]): boolean {
  return awards.length === 6 && tourFieldPicksValid(awards, awards) && awards.every(award => eligible.some(skill => matches(skill, award)));
}

export function merchantFieldPicksValid(awards: readonly Award[], count: number, merchant: readonly StatRef[] | undefined, warrior: readonly StatRef[], warriorOption: boolean, warriorUnknown: boolean): boolean {
  if (awards.length !== count || !tourFieldPicksValid(awards, awards)) return false;
  if (!merchant || awards.every(award => merchant.some(skill => matches(skill, award)))) return true;
  return warriorOption && (warriorUnknown || tourFieldPicksValid(awards, warrior));
}

export function availableModules(
  rules: RulesService, year: Year, stage: number, context: EvaluationContext, bindings: Bindings,
  previousTags: readonly TagId[] = [], goldenCentury = false
): Module[] {
  let choices = marianPrereqs(rules.modules(year, stage, context.years?.campaign, goldenCentury), context.tags, stage);
  if (context.tags.includes('rule:comstar-no-military'))
    choices = choices.filter(m => m.Id !== 'module-2:military-school' && m.Id !== 'module-4:tour-of-duty');
  if (hybridNative(context.tags)) {
    choices = choices.filter(m => m.Id !== 'module-1:trueborn-creche' && m.Id !== 'module-2:trueborn-sibko' &&
      (m.Id !== 'module-2:military-school' || (context.years?.campaign ?? year) <= 3080));
  }
  const modules = availableChoices(choices
    .filter(module => (!module.PreviousStageTags || module.PreviousStageTags.some(tag => previousTags.includes(tag))) &&
      (!module.OfferedWhen || evaluate(module.OfferedWhen, context) === true)), context, bindings);
  // Core p. 70: apply once, before checking option cutoffs or advancing the timeline.
  if (stage === 2 && context.tags.some(tag => tag === 'subaffiliation:clan-steel-viper' || tag === 'subaffiliation:clan-steel-viper-invading'))
    return modules.map(module => module.Id === 'module-2:trueborn-sibko' ? { ...module, Duration: module.Duration! - 1 } : module);
  if (stage !== 4 || !previousTags.includes('module-2:freeborn-sibko')) return modules;
  // Check Clan compatibility as well as actual eligibility, even after an affiliation change.
  const clanContext: EvaluationContext = { ...context, tags: [...context.tags, 'location:clan'] };
  return availableChoices(modules, clanContext, bindings).flatMap(module => {
    if (module.Id !== 'module-4:tour-of-duty') return [module];
    const Options = availableChoices(module.Options.filter(option => option.Id === 'clan-tour'), context, bindings);
    return Options.length ? [{ ...module, Options }] : [];
  });
}

function moduleEndYear(start: number, birth: number, module?: Module, option?: ModuleOption): number {
  if (module?.UntilAge !== undefined) return birth + module.UntilAge;
  return start + (module?.Duration ?? 0) + (option?.DurationModifier ?? 0);
}

function repeatableOption(entry: OptionEntry): boolean {
  return 'AnyOf' in entry
    ? entry.AnyOf !== 'attribute' && entry.AnyOf !== 'trait'
    : kindOf(entry.Stat) === 'skill';
}

/** Necessary (but not sufficient) check until University field provenance is available. */
export function postgraduateSkillMinimum(awards: readonly Award[], universitySkills: readonly StatRef[]): boolean {
  const totals = new Map<string, number>();
  for (const award of awards) {
    if (!award.Stat.startsWith('skill:') || !universitySkills.some(skill => matches(skill, award) && matches(award, skill))) continue;
    const key = JSON.stringify([award.Stat, Object.entries(award.Params ?? {}).sort(([a], [b]) => a.localeCompare(b))]);
    totals.set(key, (totals.get(key) ?? 0) + award.Quantity);
  }
  return [...totals.values()].sort((a, b) => b - a).slice(0, 4).reduce((sum, xp) => sum + xp, 0) >= 100;
}

/** Repeated Stage 4 modules retain Skills and full flexible pools, not fixed Attributes or Traits. */
export function repeatedStage4Experience(entries: readonly Experience[], repeated: boolean): Experience[] {
  if (!repeated) return [...entries];
  return entries.flatMap((entry): Experience[] => {
    if ('Or' in entry) {
      const options = entry.Or.filter(option => kindOf(option.Stat) === 'skill');
      return options.length ? [{ ...entry, Or: options }] : [];
    }
    if ('Pick' in entry) {
      const options = entry.Pick.Options.filter(repeatableOption);
      return options.length ? [{ ...entry, Pick: { ...entry.Pick, Options: options } }] : [];
    }
    if ('Set' in entry) return [entry];
    return kindOf(entry.Stat) === 'skill' ? [entry] : [];
  });
}

export function solarisRepeatExperience(entries: readonly Experience[], repeated: boolean): Experience[] {
  return repeated ? [...entries, { Stat: 'trait:in-for-life', Quantity: -150 }] : [...entries];
}

export function moduleFits(
  module: Module, start: number, birth: number, cutoff: number,
  context: EvaluationContext, bindings: Bindings
): boolean {
  const options = availableChoices(module.Options ?? [], context, bindings);
  return options.length
    ? options.some(option => moduleEndYear(start, birth, module, option) <= cutoff)
    : moduleEndYear(start, birth, module) <= cutoff;
}

/** A stage made of one life module, and one of its options if it has any: stages 1, 2 and 4. */
@Component({
  selector: 'app-module-stage',
  templateUrl: './module-stage.component.html',
  styleUrls: ['./module-stage.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class ModuleStageComponent extends StageComponent implements OnInit, OnDestroy {
  @Input({ required: true }) stage!: number;
  @Input({ required: true }) startingYear!: Observable<Year | undefined>;
  @Input() previousTags: readonly TagId[] = [];
  @Input() universitySkills: readonly StatRef[] = [];
  @Input() internshipSkills: readonly StatRef[] = [];
  @Input() careerFieldSkills: readonly (readonly StatRef[])[] = [];
  @Input() careerFieldIds: readonly TagId[] = [];
  /** Emits when the player picks another module, since later stages may no longer fit. */
  @Output() selectionChanged = new EventEmitter<void>();

  @ViewChild('exp') exp?: ExpComponent;
  @ViewChild('optionalexp') optionalexp?: ExpComponent;

  currentModuleId?: TagId;
  currentOptionId?: string;
  private subscription?: Subscription;
  private cache?: { key: string, modules: Module[] };
  private shownCache = new Map<string, Experience[]>();
  private legacyFieldRebate = false;
  tourSkillCount?: number;
  covertSkillCount = 6;
  legacyCovertAllocation = false;
  covertIndependent = false;
  clanServiceConfirmed = false;

  get needsClanServiceReview(): boolean {
    if (this.stage !== 4 || !this.previousTags.includes('module-2:freeborn-sibko') || !this.currentModuleId) return false;
    // The book has no exhaustive classification for general-purpose modules.
    return !['module-4:clan-watch-operative', 'module-4:clan-warrior-washout', 'module-4:cloister-training',
      'module-4:dark-caste', 'module-4:goliath-scorpion-seeker', 'module-4:protomech-pilot-training',
      'module-4:scientist-caste-service', 'module-4:tour-of-duty'].includes(this.currentModuleId) &&
      !(this.currentModuleId === 'module-4:merchant' && this.merchantWarriorOption);
  }
  syndicate: NonNullable<SavedModuleStage['syndicate']> = { name: '', language: '' };

  get syndicateFilled(): boolean {
    return !!this.syndicate.name.trim() && !!this.syndicate.language.trim();
  }

  get syndicateConfirmed(): boolean {
    return this.syndicateFilled && this.syndicate.affiliation === this.affiliation.primary.Id &&
      this.syndicate.subaffiliation === this.affiliation.subaffiliation?.Id;
  }

  setSyndicate(name: string, language: string, confirm = false): void {
    this.syndicate = confirm ? {
      name: name.trim(), language: language.trim(), affiliation: this.affiliation.primary.Id,
      subaffiliation: this.affiliation.subaffiliation?.Id
    } : { name, language };
    this.checkForComplete();
  }

  override get bindings(): Bindings {
    if (this.currentModuleId !== 'module-4:organized-crime' || !this.syndicateConfirmed) return super.bindings;
    return { ...super.bindings, syndicate: this.syndicate.name.trim(), 'syndicate-language': this.syndicate.language.trim() };
  }

  override get context(): EvaluationContext {
    const context = super.context;
    if (this.currentModuleId === 'module-4:organized-crime' && this.syndicateConfirmed)
      return { ...context, tags: [...context.tags, 'choice:syndicate-confirmed'] };
    // Dominion natives use Clan childhood modules, not Clan membership or caste benefits.
    if ((this.stage === 1 || this.stage === 2) && context.tags.includes('subaffiliation:ghost-bear-dominion'))
      return { ...context, tags: [...context.tags, 'location:clan'] };
    return this.currentModuleId === 'module-4:covert-operations' && this.covertIndependent
      ? { ...context, tags: [...context.tags, 'choice:covert-independent-current'] } : context;
  }

  get covertIndependentAllowed(): boolean {
    const context = super.context;
    return !this.priorTags.includes('module-choice:covert-independent') &&
      evaluate({ Or: [{ Tag: 'location:inner-sphere' }, { Tag: 'location:periphery' }] }, context) === true;
  }

  get covertIndependentSatisfied(): boolean { return !this.covertIndependent || this.covertIndependentAllowed; }

  changeCovertIndependent(value: boolean): void {
    this.covertIndependent = value;
    this.selectionChanged.emit();
    this.checkForComplete();
  }


  /** The modules the character can take in this stage now. */
  get modules(): Module[] {
    const year = this.currentStartingYear;
    if (year === undefined) return [];
    const context = this.context;
    const key = JSON.stringify([year, context.years, this.goldenCentury, context.tags, this.bindings, this.previousTags]);
    if (this.cache?.key !== key) {
      this.cache = { key, modules: availableModules(this.rules, year, this.stage, context, this.bindings, this.previousTags, this.goldenCentury) };
    }
    return this.cache.modules;
  }

  get currentModule(): Module | undefined {
    return this.modules.find(module => module.Id === this.currentModuleId);
  }

  get currentOptions(): ModuleOption[] {
    return this.available(this.currentModule?.Options ?? []);
  }

  get currentOption(): ModuleOption | undefined {
    return this.currentOptions.find(option => option.Id === this.currentOptionId);
  }

  get hasSelection(): boolean {
    return !!this.currentModule;
  }

  override get nextStage(): 3 | 4 | undefined {
    return this.currentModule?.NextStage;
  }

  get affYear(): number | undefined {
    const start = this.currentStartingYear;
    return start === undefined ? undefined : moduleEndYear(start, this.birthYear, this.currentModule, this.currentOption);
  }

  moduleEndsTooLate(module: Module): boolean {
    const start = this.currentStartingYear;
    return start !== undefined && this.campaignYear !== undefined &&
      !moduleFits(module, start, this.birthYear, this.campaignYear, this.context, this.bindings);
  }

  optionEndsTooLate(option: ModuleOption): boolean {
    const start = this.currentStartingYear;
    return start !== undefined && this.campaignYear !== undefined &&
      moduleEndYear(start, this.birthYear, this.currentModule, option) > this.campaignYear;
  }

  get selectionEndsTooLate(): boolean {
    const module = this.currentModule;
    if (!module) return false;
    const option = this.currentOption;
    return option ? this.optionEndsTooLate(option) : this.moduleEndsTooLate(module);
  }

  get moduleExperience(): Experience[] {
    const repeated = this.stage === 4 && !!this.currentModule && this.priorTags.includes(this.currentModule.Id);
    let entries = repeatedStage4Experience(this.currentModule?.Experience ?? [], repeated);
    if (this.currentModule?.Id === 'module-4:civilian-job') entries = civilianJobExperience(entries, this.priorTags);
    if (this.currentModule?.Id === 'module-4:solaris-vii-games') entries = solarisRepeatExperience(entries, repeated);
    if (this.currentModule?.Id === 'module-4:solaris-insider' && repeated) entries = [...entries, { Stat: 'trait:in-for-life', Quantity: -100 }];
    if (this.currentModule?.Id === 'module-4:covert-operations' && !this.legacyCovertAllocation) {
      entries = entries.flatMap(entry => 'Set' in entry && entry.Quantity === 150
        ? this.covertSkillCount ? [{ Pick: { Count: this.covertSkillCount, Options: [{ AnyOf: 'skill' as const }] }, Quantity: 25 }] : [] : [entry]);
    }
    return this.cachedShown(`module:${this.currentModule?.Id}:${repeated}:${this.legacyCovertAllocation}:${this.covertSkillCount}`, entries);
  }

  get optionExperience(): Experience[] {
    const repeated = this.stage === 4 && !!this.currentModule && this.priorTags.includes(this.currentModule.Id);
    const option = this.currentOption;
    const entries = separateFieldRebate(option?.Experience ?? [], option?.FieldRebate ?? 0, this.legacyFieldRebate);
    const result = repeatedStage4Experience(entries, repeated);
    const count = this.currentModule?.Id === 'module-4:tour-of-duty' ? this.effectiveTourSkillCount : undefined;
    const transformed = count === undefined ? result : result.flatMap(entry => 'Pick' in entry && entry.Quantity === 25 && entry.Pick.Count >= 6
      ? count === 0 ? [] : [{ ...entry, Pick: { ...entry.Pick, Count: count } }] : [entry]);
    return this.cachedShown(`option:${this.currentModule?.Id}:${option?.Id}:${repeated}:${this.legacyFieldRebate}:${count}`, transformed);
  }

  get tourMaxSkills(): number {
    return this.currentOptionId === 'periphery-tour' ? 6 : this.currentOptionId === 'inner-sphere-tour' ? 7 : this.currentOptionId === 'clan-tour' ? 10 : 0;
  }

  get effectiveTourSkillCount(): number { return Math.max(0, Math.min(this.tourMaxSkills, this.tourSkillCount ?? this.tourMaxSkills)); }

  private heldSkills(eligible: (id: TagId) => boolean): StatRef[] {
    return this.careerFieldSkills.flatMap((skills, index) => {
      const id = this.careerFieldIds[index];
      return id && this.priorTags.includes(id) && eligible(id) ? [...skills] : [];
    });
  }

  get tourMilitarySkills(): StatRef[] {
    return this.heldSkills(id => this.rules.tags.closure(id).has('field:military-skill-field'));
  }

  private get solarisSkills(): StatRef[] {
    return this.heldSkills(id => id !== 'field:officer-training' && this.rules.tags.closure(id).has('field:military-skill-field'));
  }

  private get policeSkills(): StatRef[] {
    return this.heldSkills(id => this.policeFieldIds.includes(id));
  }

  private fieldsResolved(eligible: (id: TagId) => boolean): boolean {
    return fieldsResolved(this.priorTags, this.careerFieldIds, this.careerFieldSkills, eligible);
  }

  get tourFieldProvenanceComplete(): boolean {
    return this.fieldsResolved(id => this.rules.tags.closure(id).has('field:military-skill-field'));
  }

  get tourSkillPicksSatisfied(): boolean {
    if (this.currentModule?.Id !== 'module-4:tour-of-duty' || !this.currentOption) return true;
    if (this.effectiveTourSkillCount === 0) return true;
    const picks = this.optionalexp?.pickChoices?.last?.experience ?? [];
    if (picks.length !== this.effectiveTourSkillCount || !tourFieldPicksValid(picks, picks)) return false;
    return !this.tourFieldProvenanceComplete || tourFieldPicksValid(picks, this.tourMilitarySkills);
  }

  /** Tech Field membership is not defined by the supplied rules, so unknown categories defer to manual review. */
  get solarisFieldProvenanceComplete(): boolean {
    return this.priorTags.filter(tag => tag.startsWith('field:')).every(tag =>
      tag === 'field:officer-training' ||
      this.rules.tags.closure(tag).has('field:military-skill-field')) && this.fieldsResolved(id => id !== 'field:officer-training');
  }

  get solarisFieldPicksSatisfied(): boolean {
    if (this.currentModule?.Id !== 'module-4:solaris-vii-games') return true;
    const picks = this.exp?.pickChoices?.last?.experience ?? [];
    if (picks.length !== 6 || !tourFieldPicksValid(picks, picks)) return false;
    if (!this.solarisFieldProvenanceComplete) return true;
    return tourFieldPicksValid(picks, this.solarisSkills);
  }

  private namedFields(ids: string[]): Field[] | undefined {
    if (this.currentStartingYear === undefined) return undefined;
    const fields = this.rules.fields(this.currentStartingYear).filter(field => ids.includes(field.Id));
    return fields.length === ids.length ? fields : undefined;
  }

  private namedSkills(fields: Field[]): StatRef[] {
    const bindings = this.bindings;
    return fields.flatMap(field => field.Skills.flatMap(skill =>
      'Or' in skill ? skill.Or : 'Pick' in skill ? skill.Pick.Options.filter((option): option is StatRef => 'Stat' in option) : [skill]
    )).map(skill => resolveBindings(skill, bindings));
  }

  private get insiderSkills() {
    if (this.priorTags.includes('school:solaris-internship'))
      return this.internshipSkills.length ? this.internshipSkills : undefined;
    const fields = this.namedFields(['field:communications', 'field:manager', 'field:politician']);
    return fields && this.namedSkills(fields);
  }

  get insiderFieldProvenanceComplete(): boolean {
    return !!this.insiderSkills;
  }

  get insiderFieldPicksSatisfied(): boolean {
    if (this.currentModule?.Id !== 'module-4:solaris-insider') return true;
    const picks = this.exp?.pickChoices?.last?.experience ?? [];
    if (picks.length !== 6 || !tourFieldPicksValid(picks, picks)) return false;
    const eligible = this.insiderSkills;
    return !eligible || insiderFieldPicksValid(picks, eligible);
  }

  private readonly policeFieldIds: readonly TagId[] = ['field:police-officer', 'field:police-tactical-officer', 'field:detective'];

  get policeFieldProvenanceComplete(): boolean {
    return this.fieldsResolved(id => this.policeFieldIds.includes(id));
  }

  get policeFieldPicksSatisfied(): boolean {
    if (this.currentModule?.Id !== 'module-4:to-serve-and-protect') return true;
    const picks = this.exp?.pickChoices?.last?.experience ?? [];
    if (picks.length !== 4 || !tourFieldPicksValid(picks, picks)) return false;
    if (!this.policeFieldProvenanceComplete) return true;
    return tourFieldPicksValid(picks, this.policeSkills);
  }

  get heldFieldProvenanceComplete(): boolean {
    return this.fieldsResolved(() => true);
  }

  get serviceFieldPicksSatisfied(): boolean {
    if (this.currentModule?.Id !== 'module-4:comstar-word-of-blake-service') return true;
    const source = this.currentOption ? this.optionalexp : this.exp;
    return serviceFieldPicksValid(source?.pickChoices?.last?.experience ?? [], this.priorTags, this.careerFieldIds, this.careerFieldSkills);
  }

  private get warriorTags() {
    // Sibko grants Basic Training separately from the branch Field (core pp. 68–69).
    return this.currentModule?.Id === 'module-4:clan-warrior-washout'
      ? this.previousTags.filter(tag => tag !== 'field:clan-basic-training')
      : this.priorTags;
  }

  private get warriorMode(): WarriorMode | undefined {
    const id = this.currentModule?.Id;
    return id === 'module-4:clan-warrior-washout' ? 'washout' : id === 'module-4:cloister-training' ? 'cloister' : undefined;
  }

  get clanWarriorPicksSatisfied(): boolean {
    const mode = this.warriorMode;
    return !mode || clanWarriorFieldPicksValid(this.exp?.pickChoices?.last?.experience ?? [], mode, this.warriorTags, this.careerFieldIds, this.careerFieldSkills);
  }

  get merchantWarriorOption(): boolean {
    return this.currentOptionId === 'diamond-shark-warrior-merchant' || this.currentOptionId === 'sea-fox-warrior-merchant';
  }

  get merchantFieldDefinitions(): Field[] | undefined {
    const ids = ['field:merchant', 'field:merchant-marine', ...(this.currentOptionId === 'free-trader' || this.currentOptionId === 'deep-periphery-trader' ? [] : ['field:manager'])];
    return this.namedFields(ids);
  }

  get merchantWarriorProvenanceComplete(): boolean {
    const knownOther = ['field:merchant', 'field:merchant-marine', 'field:manager'];
    return this.priorTags.filter(tag => tag.startsWith('field:')).every(tag =>
      knownOther.includes(tag) || clanWarriorFields.includes(tag)) && this.fieldsResolved(id => clanWarriorFields.includes(id));
  }

  get merchantFieldPicksSatisfied(): boolean {
    if (this.currentModule?.Id !== 'module-4:merchant' || !this.currentOption) return true;
    const count = this.currentOptionId === 'free-trader' || this.currentOptionId === 'deep-periphery-trader' ? 5 : 6;
    const fields = this.merchantFieldDefinitions;
    const eligible = fields && this.namedSkills(fields);
    const warrior = this.heldSkills(id => clanWarriorFields.includes(id));
    return merchantFieldPicksValid(this.optionalexp?.pickChoices?.last?.experience ?? [], count, eligible, warrior, this.merchantWarriorOption, !this.merchantWarriorProvenanceComplete);
  }

  changeTourSkillCount(value: number): void {
    this.tourSkillCount = Math.max(0, Math.min(this.tourMaxSkills, Number.isFinite(value) ? Math.trunc(value) : 0));
    this.checkForComplete();
  }

  private readonly intelligencePoliceFields: readonly TagId[] = ['field:analysis', 'field:covert-operations', 'field:detective', 'field:intelligence', 'field:police-officer', 'field:police-tactical-officer'];

  private isCovertField(id: TagId): boolean {
    return this.intelligencePoliceFields.includes(id) || this.rules.tags.closure(id).has('field:military-skill-field');
  }

  get covertFieldProvenanceComplete(): boolean {
    return this.fieldsResolved(id => this.isCovertField(id));
  }

  private get covertSkills(): StatRef[] {
    return this.heldSkills(id => this.isCovertField(id));
  }

  private get heldFields() {
    return this.careerFieldSkills.filter((_, i) => this.priorTags.includes(this.careerFieldIds[i]));
  }

  private get servicePickFields() {
    if (!this.priorTags.some(tag => tag.startsWith('field:')) || !this.heldFieldProvenanceComplete) return undefined;
    return [this.heldFields.flat()];
  }

  get modulePickFields() {
    const mode = this.warriorMode;
    if (mode) return warriorGroups(mode, this.warriorTags, this.careerFieldIds, this.careerFieldSkills);
    if (this.currentModule?.Id === 'module-4:solaris-insider') {
      const skills = this.insiderSkills;
      return skills && [skills];
    }
    if (this.currentModule?.Id === 'module-4:comstar-word-of-blake-service' && !this.currentOption)
      return this.servicePickFields;
    if (this.currentModule?.Id === 'module-4:to-serve-and-protect' && this.policeFieldProvenanceComplete)
      return [this.policeSkills];
    if (this.currentModule?.Id === 'module-4:solaris-vii-games' && this.solarisFieldProvenanceComplete)
      return [this.solarisSkills];
    if (this.currentModule?.Id === 'module-4:covert-operations' && !this.legacyCovertAllocation && this.covertSkillCount && this.covertFieldProvenanceComplete)
      return [this.covertSkills];
    if (this.currentModule?.Id === 'module-4:civilian-job' && this.priorTags.some(tag => tag.startsWith('field:')) && this.heldFieldProvenanceComplete)
      return this.heldFields;
    return undefined;
  }

  get optionPickFields() {
    if (this.currentModule?.Id === 'module-4:merchant' && this.currentOption) {
      const fields = this.merchantFieldDefinitions;
      if (!fields || (this.merchantWarriorOption && !this.merchantWarriorProvenanceComplete)) return undefined;
      const groups = [this.namedSkills(fields)];
      if (this.merchantWarriorOption) groups.push(this.heldSkills(id => clanWarriorFields.includes(id)));
      return groups;
    }
    if (this.currentModule?.Id === 'module-4:comstar-word-of-blake-service' && this.currentOption)
      return this.servicePickFields;
    return this.currentModule?.Id === 'module-4:tour-of-duty' && this.effectiveTourSkillCount && this.tourFieldProvenanceComplete
      ? [this.tourMilitarySkills] : undefined;
  }

  get covertSkillPicksSatisfied(): boolean {
    if (this.currentModule?.Id !== 'module-4:covert-operations') return true;
    if (this.legacyCovertAllocation) return false;
    if (!this.covertSkillCount) return true;
    const picks = this.exp?.pickChoices?.last?.experience ?? [];
    if (picks.length !== this.covertSkillCount || !tourFieldPicksValid(picks, picks)) return false;
    if (!this.covertFieldProvenanceComplete) return true;
    return tourFieldPicksValid(picks, this.covertSkills);
  }

  changeCovertSkillCount(value: number): void {
    this.covertSkillCount = Math.max(0, Math.min(6, Number.isFinite(value) ? Math.trunc(value) : 0));
    this.legacyCovertAllocation = false;
    this.checkForComplete();
  }

  get fieldRebate(): number {
    const module = this.currentModule;
    if (!module || this.legacyFieldRebate || !this.exp?.isComplete || (module.Options.length && !this.optionalexp?.isComplete)) return 0;
    return this.rules.moduleFieldRebate(module, this.currentOption);
  }

  /** Concrete skills of explicit field grants, recovered from their source rows. */
  private fieldAwardGroups(grants: readonly ModuleFieldAward[], entries: readonly Experience[], exp: ExpComponent | undefined): { id: TagId, skills: Award[] }[] {
    if (!exp?.isComplete || !grants.length || entries.some(entry => entry.If) || entries.length !== exp.rows.length) return [];
    const resolved = grants.map(grant => ({ grant, count: this.rules.grantedField(grant).Skills.length }));
    const baseCount = exp.rows.length - resolved.reduce((sum, item) => sum + item.count, 0);
    if (baseCount < 0) return [];
    const slots: (TagId | undefined)[] = Array(baseCount).fill(undefined);
    for (const item of [...resolved].sort((a, b) => b.grant.InsertAt - a.grant.InsertAt))
      slots.splice(item.grant.InsertAt, 0, ...Array(item.count).fill(item.grant.Field));
    if (slots.length !== exp.rows.length) return [];
    const rows = exp.rowExperience;
    return grants.flatMap(grant => {
      if (!this.grantedTags.includes(grant.Field)) return [];
      const skills = slots.flatMap((id, index) => id === grant.Field ? rows[index].filter(award => award.Stat.startsWith('skill:')) : []);
      return skills.length ? [{ id: grant.Field, skills }] : [];
    });
  }

  get acquiredFieldGroups(): { id: TagId, skills: Award[] }[] {
    return [
      ...this.fieldAwardGroups(this.currentModule?.FieldAwards ?? [], this.currentModule?.Experience ?? [], this.exp),
      ...this.fieldAwardGroups(this.currentOption?.FieldAwards ?? [], this.currentOption?.Experience ?? [], this.optionalexp)
    ];
  }

  get subtotal(): number {
    return experienceTotal(this.moduleExperience) + (this.exp?.orQuantityAdjustment ?? 0);
  }

  get optionSubtotal(): number {
    return experienceTotal(this.optionExperience) + (this.optionalexp?.orQuantityAdjustment ?? 0);
  }

  get currentCost(): number | undefined {
    return this.currentOption?.Cost ?? this.currentModule?.Cost;
  }

  get moduleReq(): Requirement | undefined {
    return this.remaining(this.currentModule?.Prereq);
  }

  get optionReq(): Requirement | undefined {
    return this.remaining(this.pilotRequirement(this.currentOption?.Prereq));
  }

  private pilotRequirement(req: Requirement | undefined): Requirement | undefined {
    if (!req || !('And' in req) || !this.currentOption?.Tags?.includes('field:clan-aerospace-warrior') ||
        !this.context.tags.includes('affiliation:clan-ghost-bear')) return req;
    return { ...req, And: req.And.map(part =>
      'Stat' in part && part.Stat === 'trait:phenotype' && part.Params?.['phenotype'] === 'aerospace'
        ? { ...part, Params: { phenotype: 'mechwarrior' } } : part) };
  }

  protected get selectionComplete(): boolean {
    if (this.needsClanServiceReview && !this.clanServiceConfirmed) return false;
    if (this.currentModuleId === 'module-4:organized-crime' && !this.syndicateConfirmed) return false;
    if (!this.currentModule || this.selectionEndsTooLate || !(this.exp?.isComplete ?? false)) return false;
    if (!this.postgraduateMinimumSatisfied) return false;
    if (!this.civilianJobFieldSatisfied) return false;
    if (!this.tourSkillPicksSatisfied) return false;
    if (!this.solarisFieldPicksSatisfied) return false;
    if (!this.insiderFieldPicksSatisfied) return false;
    if (!this.policeFieldPicksSatisfied) return false;
    if (!this.serviceFieldPicksSatisfied) return false;
    if (!this.clanWarriorPicksSatisfied) return false;
    if (!this.merchantFieldPicksSatisfied) return false;
    if (!this.covertSkillPicksSatisfied) return false;
    if (!this.covertIndependentSatisfied) return false;
    return this.currentOptions.length === 0 || (!!this.currentOption && (this.optionalexp?.isComplete ?? false));
  }

  get civilianJobFieldSatisfied(): boolean {
    if (this.currentModule?.Id !== 'module-4:civilian-job' || !this.priorTags.some(tag => tag.startsWith('field:'))) return true;
    const picks = this.exp?.pickChoices?.last?.experience ?? [];
    if (!this.heldFieldProvenanceComplete) return picks.length === 4 && tourFieldPicksValid(picks, picks);
    return civilianJobFieldMatches(picks, this.heldFields);
  }

  get postgraduateMinimumSatisfied(): boolean {
    if (this.currentModule?.Id !== 'module-4:postgraduate-studies') return true;
    const pool = this.exp?.setChoices?.last;
    return !!pool?.isComplete && postgraduateSkillMinimum(pool.experience, this.universitySkills);
  }

  protected get selectionExperience(): Award[] {
    return [...(this.exp?.experience ?? []), ...(this.currentOption ? this.optionalexp?.experience ?? [] : [])];
  }

  protected get selectionPrereqs(): Requirement[] {
    const grants = [...(this.currentModule?.FieldAwards ?? []), ...(this.currentOption?.FieldAwards ?? [])];
    const fields = grants.map(grant => this.rules.grantedField(grant));
    const granted = [...(this.currentModule?.Tags ?? []), ...(this.currentOption?.Tags ?? [])];
    return [this.currentModule?.Prereq, this.currentOption?.Prereq, ...moduleFieldRequirements(fields, granted, !!this.currentModule?.IgnoreFieldPhenotype, this.currentOption?.navalField)]
      .map(req => this.pilotRequirement(req))
      .flatMap(prereq => prereq ? [prereq] : []);
  }

  protected override get remainingPrereqs(): Requirement[] {
    const context = this.context;
    const fields = [...(this.currentModule?.Tags ?? []), ...(this.currentOption?.Tags ?? [])].filter(tag => tag.startsWith('field:'));
    if (this.currentModuleId === 'module-2:freeborn-sibko' && hybridNative(context.tags))
      fields.push('location:clan');
    return this.selectionPrereqs.flatMap(prereq => this.remaining(prereq, { ...context, tags: [...context.tags, ...fields] }) ?? []);
  }

  get grantedTags(): TagId[] {
    const module = this.currentModule;
    if (!module) return [];
    return [module.Id, ...(module.Tags ?? []), ...(this.currentOption?.Tags ?? []), ...(module.Id === 'module-4:covert-operations' && this.covertIndependent ? ['module-choice:covert-independent' as TagId] : []), `stage:${this.stage}`];
  }

  snapshot(): SavedModuleStage {
    const optionExperience = this.currentOption ? this.optionalexp?.snapshot() : undefined;
    return {
      stage: this.stage === 1 || this.stage === 2 ? this.stage : 4,
      ...(this.currentModule ? { module: this.currentModule.Id } : {}),
      ...(this.needsClanServiceReview && this.clanServiceConfirmed ? { clanServiceConfirmed: true } : {}),
      ...(this.currentOption ? { option: this.currentOption.Id } : {}),
      ...(this.currentOption?.FieldRebate !== undefined ? { separateFieldRebate: !this.legacyFieldRebate } : {}),
      ...(this.currentModule?.Id === 'module-4:tour-of-duty' && this.tourSkillCount !== undefined ? { tourSkillCount: this.effectiveTourSkillCount } : {}),
      ...(this.currentModule?.Id === 'module-4:covert-operations' && !this.legacyCovertAllocation ? { covertSkillCount: this.covertSkillCount } : {}),
      ...(this.currentModule?.Id === 'module-4:covert-operations' && this.covertIndependent ? { covertIndependent: true } : {}),
      ...(this.currentModule?.Id === 'module-4:organized-crime' ? { syndicate: { ...this.syndicate } } : {}),
      experience: this.exp?.snapshot() ?? EMPTY_EXPERIENCE,
      ...(optionExperience ? { optionExperience } : {}),
      ...this.snapshotCommon()
    };
  }

  /** Chooses the saved module and option again, if they are still offered, then their experience and the life event. */
  restore(saved: SavedStage, report: Report): void {
    if (saved.stage === 3 || !saved.module) return;
    if (!this.modules.some(module => module.Id === saved.module)) {
      report(`the background '${saved.module}' isn't offered`);
      return;
    }
    this.currentModuleId = saved.module;
    this.moduleChanged();
    if (saved.module === 'module-4:organized-crime' && saved.syndicate) {
      this.syndicate = { ...saved.syndicate };
      this.ref.detectChanges();
    }
    if (saved.module === 'module-4:covert-operations') {
      this.covertIndependent = saved.covertIndependent === true;
      this.legacyCovertAllocation = saved.covertSkillCount === undefined;
      this.covertSkillCount = saved.covertSkillCount ?? 6;
      this.ref.detectChanges();
      if (this.legacyCovertAllocation) report('Covert Operations has a legacy flexible allocation; select a skill award count to replace it with Field awards.');
    }
    if (saved.module === 'module-4:civilian-job' && !this.priorTags.some(tag => tag.startsWith('field:')) && saved.experience.picks.length)
      report('Civilian Job now treats its four skill picks as 80 flexible XP when the character has no Field; reallocate those choices.');
    if (this.currentModule?.Experience.some(isAffiliationLanguageAward) && (this.exp?.orChoices?.length ?? 0) > saved.experience.or.length)
      report('Choose an affiliation language for this module; earlier versions used an affiliation label.');
    this.exp?.restore(saved.experience, report);
    if (saved.option) {
      if (this.currentOptions.some(option => option.Id === saved.option)) {
        this.currentOptionId = saved.option;
        this.optionChanged();
        this.tourSkillCount = saved.tourSkillCount;
        this.legacyFieldRebate = this.currentOption?.FieldRebate !== undefined && saved.separateFieldRebate !== true;
        this.ref.detectChanges();
        if (this.currentOption?.Experience.some(isAffiliationLanguageAward) && (this.optionalexp?.orChoices?.length ?? 0) > (saved.optionExperience?.or.length ?? 0))
          report('Choose an affiliation language for this module option; earlier versions used an affiliation label.');
        if (saved.optionExperience) this.optionalexp?.restore(saved.optionExperience, report);
      } else {
        report(`the option '${saved.option}' isn't offered`);
      }
    }
    this.clanServiceConfirmed = this.needsClanServiceReview && saved.clanServiceConfirmed === true && saved.option === this.currentOptionId;
    this.restoreCommon(saved, report);
  }

  ngOnInit(): void {
    this.subscription = this.startingYear.subscribe(year => {
      this.currentStartingYear = year;
      this.yearChanged();
      this.ref.detectChanges();
    });
  }

  ngOnDestroy(): void {
    this.subscription?.unsubscribe();
  }

  moduleChanged(): void {
    this.clanServiceConfirmed = false;
    this.syndicate = { name: '', language: '' };
    this.tourSkillCount = undefined;
    this.covertSkillCount = 6;
    this.legacyCovertAllocation = false;
    this.covertIndependent = false;
    this.legacyFieldRebate = false;
    this.currentOptionId = undefined;
    this.yearChanged();
    this.selectionChanged.emit();
    this.checkForComplete();
  }

  optionChanged(): void {
    this.clanServiceConfirmed = false;
    this.tourSkillCount = undefined;
    this.legacyFieldRebate = false;
    this.yearChanged();
    this.checkForComplete();
  }

  private cachedShown(key: string, entries: readonly Experience[]): Experience[] {
    const full = JSON.stringify([key, this.context.years, this.context.tags, this.bindings]);
    if (!this.shownCache.has(full)) {
      this.shownCache.clear();
      this.shownCache.set(full, this.shown(entries));
    }
    return this.shownCache.get(full)!;
  }
}
