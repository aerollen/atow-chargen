import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output, ViewChild } from '@angular/core';
import { Award, AwardChange } from '../../../../rules-engine/experience';
import { AffiliationBenefits } from '../../../../rules-engine/affiliation-benefits';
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

  get isComplete(): boolean {
    return !!this.currentAffiliation && (this.exp?.isComplete ?? false);
  }

  get benefits(): AffiliationBenefits | undefined {
    return this.currentAffiliation && new AffiliationBenefits(this.currentAffiliation);
  }

  currentAffiliationChanged(): void {
    this.affiliationChanged.emit(this.currentAffiliation);
  }
}
