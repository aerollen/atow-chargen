import { ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, Input, Output, ViewChild, inject } from '@angular/core';
import { resolvePhenotype } from '../../../rules-engine/phenotypes';
import { affiliationShare, darkCasteChange } from '../../../rules-engine/affiliation-benefits';
import { StatRef } from '../../../rules-engine/catalog';
import { Award, toAward } from '../../../rules-engine/experience';
import { ArchetypeId, Requirement } from '../../../rules-engine/rules-data';
import { CampaignTheater } from '../../../rules-engine/rules';
import { RulesService } from '../../../rules-engine/rules.service';
import { Year } from '../../../rules-engine/year';
import { OrExpComponent } from '../../../utils/or-exp/or-exp.component';
import { Affiliation } from '../affiliation';
import { Stage0 } from './stage0-model';
import { AffComponent } from '../newaff/aff/aff.component';
import { NewaffComponent } from '../newaff/newaff.component';
import { disclosure } from '../../../utils/disclosure';
import { stageTitle } from '../stage';
import { DefaultExpComponent } from './default-exp/default-exp.component';
import { EMPTY_EXPERIENCE, Report, SavedStage0 } from '../../../character/saved';

/** Stage 0: the experience every character starts with, an affiliation, and a language of it. */
@Component({
  selector: 'app-stage0',
  templateUrl: './stage0.component.html',
  styleUrls: ['./stage0.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class Stage0Component {
  @Input({ required: true }) startingYear!: Year;
  @Input() campaignYear?: Year;
  @Input() goldenCentury = false;
  @Input() campaignTheater?: CampaignTheater;
  /** Not a requirement yet; it will drive suggestions. */
  @Input() archtype?: ArchetypeId;

  @Output() complete = new EventEmitter<Award[]>();
  @Output() changed = new EventEmitter<void>();

  @ViewChild('default') default?: DefaultExpComponent;
  @ViewChild('aff') aff?: NewaffComponent;

  @ViewChild('order') order?: AffComponent;

  private activeOrder?: Affiliation;
  @ViewChild('langsel') langsel?: OrExpComponent;

  readonly panel = disclosure(true, () => this.isComplete);
  /** Undefined preserves legacy stage-1 selections; new explicit choices are birth facts. */
  selectedPhenotype?: string;
  @Input() legacyPhenotype?: string;

  get defaultPhenotypeId(): string {
    return resolvePhenotype(this.rules.catalog).id.replace(/^phenotype:/, '');
  }

  get phenotypeOptions() {
    return (this.rules.catalog.data.Phenotypes?.Entities ?? []).flatMap(entity => {
      const resolved = resolvePhenotype(this.rules.catalog, entity.Id, this.phenotypeBirth);
      return resolved.problems.some(problem => !problem.includes('eligibility unresolved')) ? [] : [{ Id: entity.Id.replace(/^phenotype:/, ''), Label: resolved.label }];
    });
  }

  private get phenotypeBirth() {
    return { year: this.startingYear, context: { registry: this.rules.tags, tags: this.grantedTags, known: 'all' as const } };
  }

  get phenotypeProblems(): string[] {
    return resolvePhenotype(this.rules.catalog, this.selectedPhenotype ?? this.legacyPhenotype, this.phenotypeBirth).problems.filter(problem => !problem.includes('eligibility unresolved'));
  }

  get phenotypeAward(): Award[] {
    const selection = this.rules.catalog.data.Phenotypes?.Selection;
    return selection && this.selectedPhenotype ? [{ Stat: selection.Stat, Params: { [selection.Param]: this.selectedPhenotype }, Quantity: 0 }] : [];
  }

  private readonly rules = inject(RulesService);
  private readonly ref = inject(ChangeDetectorRef);
  private transition?: ReturnType<typeof darkCasteChange>;
  private pirate?: Affiliation; // TODO: This really should be some sort data encoded in the rules json.

  get darkCaste() {
    if (!this.goldenCentury) return undefined;
    return this.transition ??= darkCasteChange(this.rules);
  }

  get darkCasteCosts() {
    return this.aff?.isDarkCaste && this.darkCaste && this.model.changeCosts(this.darkCaste.primary);
  }

  /** "Stage 0 - Title", with the title from the rule files. */
  get title(): string {
    return stageTitle(0, this.rules.stageText(0));
  }

  get languageExperienceQuantity(): number {
    return this.rules.affiliationLanguageXp;
  }

  get birthAffiliation(): Affiliation | undefined {
    return this.aff?.currentAffiliation;
  }

  get currentAffiliation(): Affiliation | undefined {
    if (this.aff?.isDarkCaste && this.darkCaste) {
      return this.pirate ??= new Affiliation(this.darkCaste.primary, this.darkCaste.pirate);
    }
    const primary = this.order?.currentAffiliation;
    if (!primary) return this.birthAffiliation;
    if (this.activeOrder?.primary !== primary) this.activeOrder = new Affiliation(primary);
    return this.activeOrder;
  }

  private readonly model = new Stage0(
    this.rules,
    () => this.birthAffiliation,
    () => this.order?.currentAffiliation,
    () => this.selectedPhenotype,
  );

  get grantedTags() {
    return this.model.grantedTags();
  }

  /** The languages the affiliation offers, with its bindings filled. */
  get languages(): StatRef[] {
    return this.model.languages(this.aff?.bindings ?? {});
  }

  get language(): Award | undefined {
    return this.langsel?.experience;
  }

  get automaticLanguage(): Award | undefined {
    const languages = this.languages;
    return languages.length === 1 ? toAward(this.rules.catalog, languages[0], this.languageExperienceQuantity) : undefined;
  }

  get isComplete(): boolean {
    return !!this.language && (this.aff?.isComplete ?? false) && (this.order?.currentAffiliation ? this.order.isComplete : !this.aff?.requiredOrder) && !this.phenotypeProblems.length;
  }

  get experience(): Award[] {
    return this.model.experience(this.language, this.default?.defaultExperience ?? []);
  }

  get affiliationExperience(): Award[] {
    if (this.aff?.isDarkCaste) return affiliationShare(this.aff.experience, 0.5);
    return [...(this.aff?.experience ?? []), ...(this.order?.currentAffiliation ? this.order.experience : [])];
  }

  get reqs(): Requirement[] {
    return [];
  }

  get affReqs(): Requirement[] {
    const requirement = this.order?.benefits?.requirement;
    return [...(this.aff?.reqs ?? []), ...(requirement ? [requirement] : [])];
  }

  snapshot(): SavedStage0 {
    return {
      affiliation: this.aff?.snapshot() ?? { experience: EMPTY_EXPERIENCE, subaffiliationExperience: EMPTY_EXPERIENCE },
      ...(this.order?.currentAffiliation ? { order: { affiliation: this.order.currentAffiliation.Id,
        experience: this.order.exp?.snapshot() ?? EMPTY_EXPERIENCE, subaffiliationExperience: EMPTY_EXPERIENCE } } : {}),
      language: this.langsel?.snapshot() ?? {},
      ...(this.selectedPhenotype ? { phenotype: this.selectedPhenotype } : {})
    };
  }

  clearOrigin(): void {
    this.selectedPhenotype = undefined;
    if (this.aff?.aff) {
      this.aff.aff.currentAffiliationIndex = undefined;
      this.aff.onAffiliationChanged();
    }
  }

  restore(saved: SavedStage0, report: Report): void {
    this.selectedPhenotype = saved.phenotype;
    this.aff?.restore(saved.affiliation, report);
    this.ref.detectChanges();
    if (this.order) this.order.currentAffiliationIndex = undefined;
    if (saved.order?.affiliation) {
      const index = this.order?.affiliations.findIndex(a => a.Id === saved.order?.affiliation) ?? -1;
      if (!this.order || index < 0) report('The selected order is unavailable.');
      else {
        this.order.currentAffiliationIndex = index;
        this.ref.detectChanges();
        this.order.exp?.restore(saved.order.experience, report);
      }
    }
    this.langsel?.restore(saved.language, report);
    this.phenotypeProblems.forEach(report);
    this.checkForComplete();
  }

  checkForComplete(): void {
    this.ref.detectChanges();
    if (this.isComplete) {
      this.complete.emit(this.experience);
    } else {
      this.changed.emit();
    }
  }
}
