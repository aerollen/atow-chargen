import { Subject } from 'rxjs';
import { Affiliation } from '../chargen/stages/affiliation';
import { comStarMilitaryAwards } from '../rules-engine/affiliation-benefits';
import { Award } from '../rules-engine/experience';
import { isOrder, Rules } from '../rules-engine/rules';
import { ArchetypeId, Vitals } from '../rules-engine/rules-data';
import { TagId } from '../rules-engine/tags/tags';
import { CharacterAge } from './character-age';
import { SavedCharacter } from './saved';

export interface StageZeroSummary {
  readonly title?: string;
  readonly currentAffiliation?: Affiliation;
  readonly affiliationExperience: readonly Award[];
  readonly experience: readonly Award[];
  readonly selectedPhenotype?: unknown;
  readonly phenotypeAward: readonly Award[];
}

export interface StageSummary {
  readonly stage: number;
  readonly title: string;
  readonly affiliation: Affiliation;
  readonly currentAffiliation: Affiliation;
  readonly affiliationExperience: readonly Award[];
  readonly experience: readonly Award[];
  readonly grantedTags: readonly TagId[];
}

export type SourcedCharacterAward = Award & { source: string };

export class Character {
  public Name = '';
  goldenCentury = false;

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

  /** The character's affiliation at the end of its latest stage. */
  currentAffiliation(stageZero: StageZeroSummary | undefined, stages: readonly StageSummary[]): Affiliation | undefined {
    return stages.length ? stages[stages.length - 1].currentAffiliation : stageZero?.currentAffiliation;
  }

  /** XP from the affiliations the character has held across stages. */
  affiliationExperience(
    rules: Rules,
    stageZero: StageZeroSummary | undefined,
    stages: readonly StageSummary[],
    hasServicePenalty: boolean,
  ): Award[] {
    if (!stageZero?.currentAffiliation) return [];
    const scale = (awards: readonly Award[], share: number) => share === 0 ? [] :
      awards.map(award => ({ ...award, Quantity: Math.floor(award.Quantity * share) }));
    let held: Award[] = [...stageZero.affiliationExperience];
    for (const stage of stages) {
      const share = rules.affiliationChangeXp(stage.stage);
      const changed = stage.currentAffiliation.primary.Id !== stage.affiliation.primary.Id;
      if (changed && isOrder(stage.currentAffiliation.primary)) held = [...held, ...stage.affiliationExperience];
      else if (share && changed) held = [...scale(held, share.Held), ...scale(stage.affiliationExperience, share.New)];
    }
    held = [...held, ...comStarMilitaryAwards(stages)];
    // Birth-origin penalties apply once, outside subsequent affiliation scaling.
    if (hasServicePenalty) return [...held, { Stat: 'trait:reputation', Quantity: -100 }];
    return held;
  }

  /** Sourced base awards from stage 0, affiliation experience, and later stages. */
  sourcedBaseAwards(
    rules: Rules,
    stageZero: StageZeroSummary | undefined,
    stages: readonly StageSummary[],
    hasServicePenalty: boolean,
  ): SourcedCharacterAward[] {
    const source = (awards: readonly Award[], provenance: string): SourcedCharacterAward[] =>
      awards.map(award => ({ ...award, source: provenance }));
    const awards = [
      ...source(stageZero?.experience ?? [], stageZero?.title ?? 'Character defaults'),
      ...source(this.affiliationExperience(rules, stageZero, stages, hasServicePenalty), stageZero?.title ?? 'Affiliation experience'),
      ...stages.flatMap(stage => source(stage.experience, stage.title)),
    ];
    const selection = rules.catalog.data.Phenotypes?.Selection;
    // An explicit step-0 choice supersedes the legacy zero-XP module picker.
    return selection && stageZero?.selectedPhenotype
      ? [...awards.filter(award => award.Stat !== selection.Stat), ...source(stageZero.phenotypeAward, stageZero.title ?? 'Character defaults')]
      : awards;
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
