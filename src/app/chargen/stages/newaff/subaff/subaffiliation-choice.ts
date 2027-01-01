import { Subaffiliation } from '../../../../rules-engine/rules';
import { AffiliationOverlay } from '../../../../rules-engine/rules-data';
import { Completable } from '../../../../utils/model';

/** Domain model for subaffiliation and overlay selection. */
export class SubaffiliationChoice implements Completable {
  private selectedSub?: Subaffiliation;
  private selectedOverlay?: AffiliationOverlay;

  constructor(readonly subaffiliations: readonly Subaffiliation[]) {}

  selectSubaffiliation(sub: Subaffiliation | undefined): void {
    this.selectedSub = sub;
    this.selectedOverlay = undefined;
  }

  selectOverlay(overlay: AffiliationOverlay | undefined): void {
    this.selectedOverlay = overlay;
  }

  subaffiliation(): Subaffiliation | undefined {
    return this.selectedSub;
  }

  overlay(): AffiliationOverlay | undefined {
    return this.selectedOverlay;
  }

  isComplete(): boolean {
    if (!this.subaffiliations.length) return true;
    if (!this.selectedSub) return false;
    return !this.selectedSub.Overlays?.length || this.selectedOverlay !== undefined;
  }
}
