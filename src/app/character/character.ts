import { Subject } from 'rxjs';
import { Award } from '../rules-engine/experience';
import { ArchetypeId, Vitals } from '../rules-engine/rules-data';
import { CharacterAge } from './character-age';
import { SavedCharacter } from './saved';

export class Character {
  public Name = '';

  public Experience: Subject<Award> = new Subject();

  targetExperience?: number;

  rankTrack: SavedCharacter['rankTrack'];

  archetype?: ArchetypeId;

  joinedExternalService = false;

  private age?: CharacterAge;

  constructor(_args: Load | Create) {}

  /** The character's age, initialized once from the setting's vitals. */
  initializeAge(vitals: Vitals): CharacterAge {
    return this.age ??= new CharacterAge({ earliest: vitals.EarliestYear, latest: vitals.LatestYear },
      vitals.MinimumAge, vitals.StartingYear, vitals.StartingAge);
  }

  /** Set the starting XP from the rules when it has not been chosen. */
  initializeTargetExperience(value: number): void {
    this.targetExperience ??= value;
  }

  /** Set starting XP, respecting the minimum and ignoring non-finite input. */
  setTargetExperience(value: number, minimum: number): void {
    if (Number.isFinite(value)) this.targetExperience = Math.max(value, minimum);
  }
}

type Create = {
  Option: Option.Create,
  Rules?: {}
};

type Load = {
  Option: Option.Load,
  File: string
};

export enum Option {
  Create, Load
}
