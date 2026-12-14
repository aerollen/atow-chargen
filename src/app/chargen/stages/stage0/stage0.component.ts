import { ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, Input, Output, ViewChild, inject } from '@angular/core';
import { resolvePhenotype } from '../../../rules-engine/phenotypes';
import { evaluate } from '../../../rules-engine/evaluate';
import { Rules } from '../../../rules-engine/rules';
import { Bindings } from '../../../rules-engine/experience';
import { StatRef } from '../../../rules-engine/catalog';
import { Award } from '../../../rules-engine/experience';
import { ArchetypeId, Requirement } from '../../../rules-engine/rules-data';
import { RulesService } from '../../../rules-engine/rules.service';
import { resolveBindings } from '../../../rules-engine/xp';
import { Year } from '../../../rules-engine/year';
import { OrExpComponent } from '../../../utils/or-exp/or-exp.component';
import { Affiliation, affiliationTags } from '../affiliation';
import { NewaffComponent } from '../newaff/newaff.component';
import { stageTitle } from '../stage';
import { DefaultExpComponent } from './default-exp/default-exp.component';
import { EMPTY_EXPERIENCE, Report, SavedStage0 } from '../../../character/saved';

export function affiliationLanguages(rules: Rules, choice: Affiliation, bindings: Bindings): StatRef[] {
  const { primary, subaffiliation } = choice;
  const context = { registry: rules.tags, tags: affiliationTags(choice), known: 'all' as const };
  const extras = (subaffiliation?.SecondaryLanguages ?? []).filter(option => !option.Prereq || evaluate(option.Prereq, context) === true).map(option => option.Language);
  const refs = [primary.PrimaryLanguage, ...(primary.SecondaryLanguages ?? []), ...extras].flatMap(ref => ref ? [resolveBindings(ref, bindings)] : []);
  return refs.filter((ref, index) => refs.findIndex(other => rules.catalog.key(other) === rules.catalog.key(ref)) === index);
}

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
  /** Not a requirement yet; it will drive suggestions. */
  @Input() archtype?: ArchetypeId;

  @Output() complete = new EventEmitter<Award[]>();
  @Output() changed = new EventEmitter<void>();

  @ViewChild('default') default?: DefaultExpComponent;
  @ViewChild('aff') aff?: NewaffComponent;
  @ViewChild('langsel') langsel?: OrExpComponent;

  visible = true;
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

  /** "Stage 0 - Title", with the title from the rule files. */
  get title(): string {
    return stageTitle(0, this.rules.stageText(0));
  }

  get languageExperienceQuantity(): number {
    return this.rules.affiliationLanguageXp;
  }

  get currentAffiliation(): Affiliation | undefined {
    return this.aff?.currentAffiliation;
  }

  get grantedTags() {
    return affiliationTags(this.currentAffiliation);
  }

  /** The languages the affiliation offers, with its bindings filled. */
  get languages(): StatRef[] {
    const affiliation = this.currentAffiliation;
    if (!affiliation) return [];
    return affiliationLanguages(this.rules, affiliation, this.aff?.bindings ?? {});
  }

  get language(): Award | undefined {
    return this.langsel?.experience;
  }

  get isComplete(): boolean {
    return !!this.language && (this.aff?.isComplete ?? false) && !this.phenotypeProblems.length;
  }

  get experience(): Award[] {
    return [...this.phenotypeAward, ...(this.language ? [this.language] : []), ...(this.default?.defaultExperience ?? [])];
  }

  get affiliationExperience(): Award[] {
    return this.aff?.experience ?? [];
  }

  get reqs(): Requirement[] {
    return [];
  }

  get affReqs(): Requirement[] {
    return this.aff?.reqs ?? [];
  }

  snapshot(): SavedStage0 {
    return {
      affiliation: this.aff?.snapshot() ?? { experience: EMPTY_EXPERIENCE, subaffiliationExperience: EMPTY_EXPERIENCE },
      language: this.langsel?.snapshot() ?? {},
      ...(this.selectedPhenotype ? { phenotype: this.selectedPhenotype } : {})
    };
  }

  restore(saved: SavedStage0, report: Report): void {
    this.selectedPhenotype = saved.phenotype;
    this.aff?.restore(saved.affiliation, report);
    this.ref.detectChanges();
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

  toggleVisibility(visible: boolean): void {
    this.visible = visible;
  }
}
