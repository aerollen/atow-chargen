import { Award } from '../../rules-engine/experience';
import { AwardSource, Completable } from '../model';

export type { AwardSource, Completable } from '../model';

/** Domain model for an experience group combining fixed awards and completable child choices. */
export class ExpGroup implements Completable, AwardSource {
  constructor(
    private readonly fixedAwards: readonly Award[],
    private readonly children: readonly Completable[] = [],
  ) {}

  awards(): Award[] {
    return [...this.fixedAwards];
  }

  isComplete(): boolean {
    return this.children.every(child => child.isComplete());
  }
}
