import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output, ViewChild } from '@angular/core';
import { Award, AwardChange } from '../../../../rules-engine/experience';
import { AffiliationBenefits, repeatedLanguage } from '../../../../rules-engine/affiliation-benefits';
import { PrimaryAffiliation } from '../../../../rules-engine/rules';
import { ExpComponent } from '../../../../utils/exp/exp.component';

@Component({
  selector: 'app-stage0-aff',
  templateUrl: './aff.component.html',
  styleUrls: ['./aff.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class AffComponent {
  @Input() order = false;
  @Input() requiredOrder = false;
  @Input() showRequirement = true;

  private items: PrimaryAffiliation[] = [];
  @Input({ required: true }) set affiliations(value: PrimaryAffiliation[]) {
    const id = this.currentAffiliation?.Id;
    this.items = value;
    if (id) {
      const index = value.findIndex(item => item.Id === id);
      this.currentAffiliationIndex = index < 0 ? undefined : index;
    }
  }
  get affiliations(): PrimaryAffiliation[] { return this.items; }
  @Output() affiliationChanged = new EventEmitter<PrimaryAffiliation | undefined>();
  @Output() choice = new EventEmitter<AwardChange>();

  @ViewChild('exp') exp?: ExpComponent;

  currentAffiliationIndex?: number;

  get currentAffiliation(): PrimaryAffiliation | undefined {
    return this.currentAffiliationIndex !== undefined ? this.affiliations[this.currentAffiliationIndex] : undefined;
  }

  get experience(): Award[] {
    return this.exp?.experience ?? [];
  }

  get picks(): Award[] {
    return this.exp?.pickChoices?.toArray().flatMap(pick => pick.experience) ?? [];
  }

  get duplicateLanguage(): boolean {
    return repeatedLanguage(this.picks);
  }

  get isComplete(): boolean {
    return !!this.currentAffiliation && (this.exp?.isComplete ?? false) && !this.duplicateLanguage;
  }

  get benefits(): AffiliationBenefits | undefined {
    return this.currentAffiliation && new AffiliationBenefits(this.currentAffiliation);
  }

  currentAffiliationChanged(): void {
    this.affiliationChanged.emit(this.currentAffiliation);
  }
}
