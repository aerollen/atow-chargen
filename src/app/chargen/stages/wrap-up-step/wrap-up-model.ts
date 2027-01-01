import { Award } from '../../../rules-engine/experience';
import { Snapshotable } from '../../../utils/model';

/** Domain model for wrap-up XP adjustments and snapshot/restore. */
export class WrapUp implements Snapshotable<Award[]> {
  adjustments: Award[] = [];

  addAdjustment(award: Award): void {
    this.adjustments = [...this.adjustments, award];
  }

  snapshot(): Award[] {
    return this.adjustments.map(award => ({ ...award }));
  }

  restore(saved: readonly Award[]): void {
    this.adjustments = saved.map(award => ({ ...award }));
  }
}
