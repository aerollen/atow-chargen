import { Vitals } from '../../../rules-engine/rules-data';
import { Snapshotable } from '../../../utils/model';

export interface SavedVitals {
  readonly name: string;
  readonly startingXp: number;
}

/** Domain model for character vitals, starting XP, and snapshot/restore. */
export class CharacterVitals implements Snapshotable<SavedVitals> {
  name = '';
  startingXp: number;

  constructor(private readonly defaults: Vitals) {
    this.startingXp = defaults.TargetExperience;
  }

  setStartingXp(value: number): void {
    if (Number.isFinite(value)) {
      this.startingXp = Math.max(value, this.defaults.TargetExperience);
    }
  }

  snapshot(): SavedVitals {
    return { name: this.name, startingXp: this.startingXp };
  }

  restore(saved: SavedVitals): void {
    this.name = saved.name;
    this.setStartingXp(saved.startingXp);
  }
}
