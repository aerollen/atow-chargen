import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output, ViewChild } from '@angular/core';
import { Award, AwardChange, Bindings } from '../../../../rules-engine/experience';
import { AffiliationBenefits } from '../../../../rules-engine/affiliation-benefits';
import { Subaffiliation } from '../../../../rules-engine/rules';
import { StatRef } from '../../../../rules-engine/catalog';
import { ExpComponent } from '../../../../utils/exp/exp.component';

@Component({
  selector: 'app-stage0-subaff',
  templateUrl: './subaff.component.html',
  styleUrls: ['./subaff.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class SubaffComponent {
  @Input() selectorId = 'subaff';
  @Input() label = 'Subaffiliation';
  private items: Subaffiliation[] = [];
  @Input({ required: true }) set subaffiliations(value: Subaffiliation[]) {
    const id = this.currentSubaffiliation?.Id;
    this.items = value;
    if (id) {
      const index = value.findIndex(item => item.Id === id);
      this.currentSubaffiliationIndex = index < 0 ? undefined : index;
    }
  }
  get subaffiliations(): Subaffiliation[] { return this.items; }
  /** The values the affiliation supplies to `{ Bind }` parameters. */
  @Input() bindings: Bindings = {};
  @Input() unavailableLanguages: readonly StatRef[] = [];
  @Input() parentPicks: readonly Award[] = [];
  @Output() subaffiliationChanged = new EventEmitter<Subaffiliation | undefined>();
  @Output() choice = new EventEmitter<AwardChange>();

  @ViewChild('exp') exp?: ExpComponent;

  currentSubaffiliationIndex?: number;

  get currentSubaffiliation(): Subaffiliation | undefined {
    return this.currentSubaffiliationIndex !== undefined ? this.subaffiliations[this.currentSubaffiliationIndex] : undefined;
  }

  get experience(): Award[] {
    return this.currentSubaffiliation ? this.exp?.experience ?? [] : [];
  }

  /** Complete once one is chosen and its experience is; an affiliation without any needs none. */
  get isComplete(): boolean {
    if (this.subaffiliations.length === 0) return true;
    return !!this.currentSubaffiliation && (this.exp?.isComplete ?? false);
  }

  get benefits(): AffiliationBenefits | undefined {
    return this.currentSubaffiliation && new AffiliationBenefits(this.currentSubaffiliation, this.bindings, this.unavailableLanguages, this.parentPicks);
  }

  currentSubaffiliationChanged(): void {
    this.subaffiliationChanged.emit(this.currentSubaffiliation);
  }
}
