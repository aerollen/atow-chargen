import { ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, Input, Output, ViewChild, inject } from '@angular/core';
import { Award } from '../../../rules-engine/experience';
import { Requirement } from '../../../rules-engine/rules-data';
import { CampaignTheater, PrimaryAffiliation, Subaffiliation, isOrder, protoMechCaste } from '../../../rules-engine/rules';
import { RulesService } from '../../../rules-engine/rules.service';
import { TagId } from '../../../rules-engine/tags/tags';
import { Year } from '../../../rules-engine/year';
import { EMPTY_EXPERIENCE, Report, SavedAffiliation } from '../../../character/saved';
import { Affiliation } from '../affiliation';
import { AffComponent } from './aff/aff.component';
import { SubaffComponent } from './subaff/subaff.component';

/** Choosing an affiliation and a subaffiliation under it, with their experience. */
@Component({
  selector: 'app-newaff',
  templateUrl: './newaff.component.html',
  styleUrls: ['./newaff.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class NewaffComponent {
  /** Affiliations not to offer, such as the one the character is leaving. */
  @Input() excludedAffiliations: readonly TagId[] = [];
  /** The year the choice is made in; nothing is offered without one. */
  @Input({ required: true }) currentYear!: Year | undefined;
  @Input() birthYear?: Year;
  @Input() campaignYear?: Year;
  @Input() goldenCentury = false; // TODO: This is poor design
  @Input() campaignTheater?: CampaignTheater;
  @Input() darkCaste?: Subaffiliation; // TODO: This is poor deisgn

  @Output() complete = new EventEmitter<Award[]>();
  @Output() changed = new EventEmitter<void>();
  @Output() affiliationChanged = new EventEmitter<Affiliation | undefined>();

  @ViewChild('aff') aff?: AffComponent;
  @ViewChild('subaff') subaff?: SubaffComponent;
  @ViewChild('overlay') overlay?: SubaffComponent;
  private overlayCache?: { source: unknown, transition?: Subaffiliation, options: Subaffiliation[] };
  get overlays() {
    const sub = this.subaff?.currentSubaffiliation;
    const source = sub?.Overlays;
    const transition = sub?.Parent === 'affiliation:homeworld-clan' ? this.darkCaste : undefined;
    if (this.overlayCache?.source !== source || this.overlayCache?.transition !== transition) {
      const options: Subaffiliation[] = (source ?? []).map(item => ({ ...item, Parent: sub!.Id }));
      if (transition) options.push(transition);
      this.overlayCache = { source, transition, options };
    }
    return this.overlayCache?.options ?? [];
  }

  // TODO: This is crap, not every setting will have a dark caste.
  get isDarkCaste(): boolean {
    return !!this.darkCaste && this.overlay?.currentSubaffiliation === this.darkCaste;
  }

  get overlayLabel() {
    return this.overlays.some(option => option.Id.startsWith('caste:')) ? 'Caste' : 'Origin';
  }

  get overlayPicks() {
    if (!this.overlay?.currentSubaffiliation) return [];
    return [...(this.aff?.picks ?? []), ...(this.subaff?.exp?.pickChoices?.toArray().flatMap(pick => pick.experience) ?? [])];
  }

  private cache?: { key: string, affiliations: PrimaryAffiliation[] };

  private readonly rules = inject(RulesService);
  private readonly ref = inject(ChangeDetectorRef);

  private get choices(): PrimaryAffiliation[] {
    const year = this.currentYear;
    const key = JSON.stringify([year, this.birthYear, this.campaignYear, this.goldenCentury, this.campaignTheater, this.excludedAffiliations]);
    if (this.cache?.key !== key) {
      this.cache = {
        key,
        affiliations: year === undefined ? [] : this.rules.affiliations(year,
          this.birthYear !== undefined && this.campaignYear !== undefined ? { birthYear: this.birthYear, campaignYear: this.campaignYear, goldenCentury: this.goldenCentury, campaignTheater: this.campaignTheater } : undefined,
          this.excludedAffiliations)
      };
    }
    return this.cache.affiliations;
  }

  get affiliations(): PrimaryAffiliation[] {
    return this.excludedAffiliations.length ? this.choices : this.choices.filter(a => !isOrder(a));
  }

  get requiredOrder() {
    const prereq = this.currentAffiliation?.primary.Prereq;
    return prereq && 'Tag' in prereq ? this.choices.find(a => isOrder(a) && a.Id === prereq.Tag) : undefined;
  }

  get orders(): PrimaryAffiliation[] {
    const required = this.requiredOrder;
    return required ? [required] : this.choices.filter(isOrder);
  }

  /** The same object while the choice stays the same, so bindings to it don't change on every check. */
  get currentAffiliation(): Affiliation | undefined {
    const affiliation = this.aff?.currentAffiliation;
    if (!affiliation) return this.choice = undefined;
    const subaffiliation = this.subaff?.currentSubaffiliation;
    // TODO: this is crap.
    const overlay = this.isDarkCaste ? undefined : this.overlay?.currentSubaffiliation;
    if (this.choice?.primary !== affiliation || this.choice.subaffiliation !== subaffiliation || this.choice.overlay !== overlay) {
      this.choice = new Affiliation(affiliation, subaffiliation, overlay);
    }
    return this.choice;
  }
  private choice?: Affiliation;

  get bindings() {
    return this.currentAffiliation?.bindings() ?? {};
  }

  get unavailableLanguages() {
    return this.currentAffiliation?.unavailableLanguages(this.rules) ?? [];
  }

  serviceYear?: number;
  private get serviceWindow() {
    const choice = this.currentAffiliation;
    const campaign = this.campaignYear ?? this.currentYear;
    if (choice?.overlay?.Id !== 'caste:protomech' || !choice.subaffiliation || campaign === undefined) return undefined;
    return protoMechCaste(choice.primary.Id, choice.subaffiliation.Id, campaign, this.rules.tags);
  }

  get serviceThrough(): number | undefined { return this.serviceWindow?.serviceThrough; }
  get serviceFrom(): number { return Math.max(this.serviceWindow?.serviceFrom ?? 0, this.birthYear ?? this.currentYear ?? 0); }

  get serviceYearValid(): boolean {
    const end = this.serviceThrough;
    return end === undefined || (this.serviceYear != null && Number.isInteger(this.serviceYear) &&
      this.serviceYear >= this.serviceFrom && this.serviceYear <= end);
  }

  get isComplete(): boolean {
    return this.serviceYearValid && (this.aff?.isComplete ?? false) && (this.subaff?.isComplete ?? false) && (this.overlay?.isComplete ?? false);
  }

  get experience(): Award[] {
    return [...(this.aff?.experience ?? []), ...(this.subaff?.experience ?? []), ...(this.overlay?.experience ?? [])];
  }

  get reqs(): Requirement[] {
    // TODO: this is crap.
    const choices = this.isDarkCaste ? [this.overlay] : [this.aff, this.subaff, this.overlay];
    return choices.flatMap(choice => choice?.benefits?.requirement ?? []);
  }

  snapshot(): SavedAffiliation {
    const affiliation = this.aff?.currentAffiliation?.Id;
    const subaffiliation = this.subaff?.currentSubaffiliation?.Id;
    return {
      ...(affiliation ? { affiliation } : {}),
      ...(subaffiliation ? { subaffiliation } : {}),
      ...(this.overlay?.currentSubaffiliation ? { overlay: this.overlay.currentSubaffiliation.Id, overlayExperience: this.overlay.exp?.snapshot() ?? EMPTY_EXPERIENCE } : {}),
      ...(this.serviceThrough !== undefined && this.serviceYear != null ? { serviceYear: this.serviceYear } : {}),
      experience: this.aff?.exp?.snapshot() ?? EMPTY_EXPERIENCE,
      subaffiliationExperience: this.subaff?.exp?.snapshot() ?? EMPTY_EXPERIENCE
    };
  }

  /** Chooses the saved affiliation and subaffiliation again, if they are still offered. */
  restore(saved: SavedAffiliation, report: Report): void {
    if (!saved.affiliation || !this.aff) return;
    const index = this.affiliations.findIndex(affiliation => affiliation.Id === saved.affiliation);
    if (index < 0) {
      report(`the affiliation '${saved.affiliation}' isn't offered in ${this.currentYear}`);
      return;
    }
    this.aff.currentAffiliationIndex = index;
    this.onAffiliationChanged();
    this.aff.exp?.restore(saved.experience, report);
    if (!saved.subaffiliation || !this.subaff) return this.checkForComplete();
    const subindex = this.subaff.subaffiliations.findIndex(subaffiliation => subaffiliation.Id === saved.subaffiliation);
    if (subindex < 0) {
      report(`the subaffiliation '${saved.subaffiliation}' isn't offered`);
      return this.checkForComplete();
    }
    this.subaff.currentSubaffiliationIndex = subindex;
    this.onSubaffiliationChanged();
    if (saved.subaffiliation === 'subaffiliation:victoria-commonality' && (this.subaff.exp?.orChoices?.length ?? 0) > saved.subaffiliationExperience.or.length)
      report('Choose Victoria’s Canopian language; the previous saved award used an unresolved TODO.');
    if (saved.overlay && this.overlay) {
      const index = this.overlay.subaffiliations.findIndex(item => item.Id === saved.overlay);
      if (index < 0) report(`the ${this.overlayLabel.toLowerCase()} '${saved.overlay}' isn't offered`);
      else {
        this.overlay.currentSubaffiliationIndex = index;
        if (this.serviceThrough !== undefined) this.serviceYear = saved.serviceYear;
        this.ref.detectChanges();
      }
    } else if (this.overlays.length) report(this.overlayLabel === 'Caste' ? 'a caste selection is required' : 'an origin selection is required');
    // Golden Century: the caste determines which secondary language XP can be restored.
    this.subaff.exp?.restore(saved.subaffiliationExperience, report);
    if (this.overlay?.currentSubaffiliation && saved.overlayExperience) {
      this.ref.detectChanges();
      this.overlay.exp?.restore(saved.overlayExperience, report);
    }
    this.checkForComplete();
  }

  onAffiliationChanged(): void {
    this.serviceYear = undefined;
    if (this.subaff) this.subaff.currentSubaffiliationIndex = undefined;
    this.affiliationChanged.emit(this.currentAffiliation);
    this.checkForComplete();
  }

  onSubaffiliationChanged(): void {
    this.serviceYear = undefined;
    if (this.overlay) this.overlay.currentSubaffiliationIndex = undefined;
    this.affiliationChanged.emit(this.currentAffiliation);
    this.checkForComplete();
  }

  onOverlayChanged(): void {
    this.serviceYear = undefined;
    this.affiliationChanged.emit(this.currentAffiliation);
    this.checkForComplete();
  }

  checkForComplete(): void {
    this.ref.detectChanges();
    if (this.isComplete) this.complete.emit(this.experience);
    else this.changed.emit();
  }
}
