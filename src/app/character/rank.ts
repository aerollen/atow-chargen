import { SavedCharacter } from './saved';

/** A character's Rank TP and available general grade. */
export class Rank {
  constructor(readonly track: SavedCharacter['rankTrack'], readonly tp: number, readonly officerTraining: boolean) {}

  get visible(): boolean {
    return this.officerTraining || !!this.track || this.tp > 0;
  }

  get needsOfficerRank(): boolean {
    return this.track === 'officer' && !this.problem && !this.grade;
  }

  get grade(): string | undefined {
    if (this.track === 'officer' && this.officerTraining && this.tp >= 4 && this.tp <= 15) return `O${this.tp - 3}`;
    if (this.track === 'enlisted' && this.tp >= 1 && this.tp <= 12) return `E${this.tp}`;
    return undefined;
  }

  get problem(): string | undefined {
    if (this.officerTraining && this.track !== 'officer') return 'Officer Training requires an officer grade. Select Officer to continue.';
    if (!this.officerTraining && this.track === 'officer') return 'Officer rank requires Officer Training.';
    if (this.track === 'enlisted' && this.tp > 12) return 'Enlisted grades end at E12.';
    return undefined;
  }
}
