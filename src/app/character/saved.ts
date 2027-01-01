import { ArchetypeId } from '../rules-engine/rules-data';
import { TagId } from '../rules-engine/tags/tags';

/*
 * A saved character: the choices the player made, by the IDs the rule files
 * give them, never by label or position in a list. Loading replays them in
 * order, so each stage offers its options from the stages before it again,
 * and a choice the rules no longer offer is reported instead of loaded.
 */

/** Values chosen for a stat's open parameters, by parameter name. */
export type SavedParams = Record<string, string>;

/** One stat from a list, by its catalog key, with any parameters filled in after picking it; or just parameters, for a stat with nothing to pick. */
export type SavedPick = { option?: string, params?: SavedParams };

/** A share of XP: the stat it goes to, the amount, and the next share of what is left. */
export type SavedShare = { pick: SavedPick, quantity: number, next?: SavedShare };

/** The choices in a list of experience, in the order the list asks them. */
export type SavedExperience = {
  or: SavedPick[],
  params: SavedParams[],
  picks: SavedPick[][],
  shares: SavedShare[]
};

export type SavedAffiliation = {
  affiliation?: TagId,
  subaffiliation?: TagId,
  overlay?: TagId,
  serviceYear?: number,
  overlayExperience?: SavedExperience,
  experience: SavedExperience,
  subaffiliationExperience: SavedExperience
};

export type SavedLifeEvent = {
  /** The unmodified roll, so loading doesn't roll again. */
  roll: number,
  rerolls: number,
  applyModifiers: boolean,
  accepted: boolean,
  /**
   * The modifiers fixed when the roll was accepted, or the manual selections
   * in a draft. Accepted modifiers survive changes to the suggestions.
   */
  modifiers: { label: string, value: number }[],
  customModifiers?: { label: string, value: number }[],
  shares: SavedShare[]
};

type SavedStageCommon = { lifeEvent: SavedLifeEvent, newAffiliation?: SavedAffiliation };

/** Stages 1, 2 and 4: a life module and one of its options. */
export type SavedModuleStage = SavedStageCommon & {
  stage: 1 | 2 | 4,
  separateFieldRebate?: boolean,
  tourSkillCount?: number,
  covertSkillCount?: number,
  covertIndependent?: boolean,
  clanServiceConfirmed?: boolean,
  syndicate?: { name: string, language: string, affiliation?: TagId, subaffiliation?: TagId },
  module?: TagId,
  option?: string,
  experience: SavedExperience,
  optionExperience?: SavedExperience
};

export type SavedField = { level: string, field?: TagId, experience: SavedExperience };

/** Stage 3: a school and its fields. */
export type SavedSchoolStage = SavedStageCommon & {
  stage: 3,
  school?: TagId,
  experience: SavedExperience,
  fields: SavedField[]
};

export type SavedStage = SavedModuleStage | SavedSchoolStage;

export type SavedVitals = {
  goldenCentury?: boolean,
  campaignTheater?: 'inner-sphere' | 'outside-inner-sphere',
  name: string,
  startingYear: number,
  startingAge: number,
  targetExperience: number,
  archetype?: ArchetypeId
};

export type SavedStage0 = { affiliation: SavedAffiliation, order?: SavedAffiliation, language: SavedPick, phenotype?: string };

export const SAVED_FORMAT = 'atow-chargen/character';
export const SAVED_VERSION = 1;

export type SavedCharacter = {
  format: typeof SAVED_FORMAT,
  version: typeof SAVED_VERSION,
  vitals: SavedVitals,
  stage0: SavedStage0,
  /** General Rank Table column, not a second XP balance. Optional for unranked characters and drafts. */
  ghostBearPilotSkill?: string,
  joinedExternalService?: boolean,
  rankTrack?: 'enlisted' | 'officer',
  /** Stages 1 and 2, then any real-life stages, oldest first. */
  adjustments?: { Stat: `${string}:${string}`, Params?: Record<string, string>, Quantity: number, source: string }[],
  stages: SavedStage[]
};

/** Receives what couldn't be loaded, in words for the player. */
export type Report = (problem: string) => void;

/** Reports with a prefix, such as the stage a problem is in. */
export function within(report: Report, where: string): Report {
  return problem => report(`${where}: ${problem}`);
}

export const EMPTY_EXPERIENCE: SavedExperience = { or: [], params: [], picks: [], shares: [] };
