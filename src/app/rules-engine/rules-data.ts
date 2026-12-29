/*
 * The shapes of the rule files in src/rules. Everything the setting knows
 * lives in those files; these types only describe their structure.
 */
import { CatalogData, StatRef } from './catalog';
import { ExclusiveTagGroup, TagDefinition, TagId } from './tags/tags';

/* ---------- requirements ---------- */

export type Comparison = '>' | '>=' | '<' | '<=' | '=';

/** A stat at some level or with some amount of XP. */
export type StatRequirement = StatRef & { Op: Comparison } & ({ Level: number } | { Exp: number });

/** Compare the sum of levels or the combined XP of several stats. */
export type SumRequirement = { Sum: StatRef[], Op: Comparison } & ({ Level: number } | { Exp: number });

/** The character holds a tag, at least `Count` times (default 1). */
export type TagRequirement = { Tag: TagId, Count?: number, Year?: 'birth' | 'module' | 'campaign' };

type RequirementNode =
  | (StatRef & { Present: boolean })
  | StatRequirement
  | SumRequirement
  | TagRequirement
  | { And: Requirement[] }
  | { Or: Requirement[], Count?: number }
  | { Not: Requirement }
  | { If: Requirement[], Then: Requirement[], Else?: Requirement[] };

/** `Strict` marks a requirement that must hold at the end of character creation, not only when chosen. */
export type Requirement = RequirementNode & { Strict?: boolean };

/* ---------- experience ---------- */

/** One entry of a list to pick from: a stat, or every stat of a kind. */
export type OptionEntry = (StatRef | { AnyOf: string, Exclude?: import('./catalog').StatId[] }) & { Limit?: number };
export type GroupLimit = { Kind: string, Limit: number };
export type OrAwardOption = StatRef & { Quantity?: number };

export type Experience = (
  | StatRef
  | { Or: OrAwardOption[] }
  | { Pick: { Count: number, Options: OptionEntry[] } }
  | { Set: { Options: OptionEntry[], GroupLimits?: GroupLimit[] } }
) & { Quantity: number, If?: Requirement };

/** One condition shared by consecutive module or school XP awards. */
export type ExperienceEntry = Experience | { If: Requirement, Experience: Experience[] };

export type FieldSkill =
  | StatRef
  | { Or: StatRef[] }
  | { Pick: { Count: number, Options: OptionEntry[] } };

export type Citation = { Book: string, Page: number, Notes?: string[] };

/* ---------- timelines ---------- */

/** The keys of T that may be left out. */
export type OptionalKeys<T> = { [K in keyof T]-?: {} extends Pick<T, K> ? K : never }[keyof T];

/** An entity becomes available from a year, complete. */
export type TimelineAdd<T> = { From: number, Add: T };
/** From a year, `Set` keys replace the entity's keys and `Unset` keys (optional ones only) are dropped. */
export type TimelineChange<T> = { From: number, Set?: Partial<T>, Unset?: OptionalKeys<T>[] };
/** The entity is unavailable until a later Add or Restore. */
export type TimelineRemove = { From: number, Remove: true };

/** Bring back the state effective in the specified earlier year. */
export type TimelineRestore = { From: number, Restore: number };

/** A timeline opens with Add; only Add or Restore can follow Remove. */
export type TimelineEvent<T> = TimelineAdd<T> | TimelineChange<T> | TimelineRemove | TimelineRestore;

export type TimelineEntity<T> = { Id: TagId, Timeline: TimelineEvent<T>[] };
export type AffiliationEntity = TimelineEntity<AffiliationInfo> & {
  CampaignProfiles?: { From: number, Through: number, MinAge: number, MaxAge?: number, RulesYear: number, ExcludeBefore?: { Id: TagId, Year: number }[], SubaffiliationCampaignYears?: TagId[] }[]
};

/* ---------- entities ---------- */

export type Labelled = { Id: string, Label: string };

/** An archetype's id. Archetypes are defined in archetypes.json, so the type guards the namespace. */
export type ArchetypeId = `archetype:${string}`;
export type Archetype = { Id: ArchetypeId, Label: string };

type Choice = {
  Label: string,
  /** Tags a character gets from this choice, besides the choice's own id. */
  Tags?: TagId[],
  Prereq?: Requirement,
  Citation?: Citation,
  ArchetypeScore?: Partial<Record<ArchetypeId, number>>
};

export type AffiliationInfo = Choice & {
  Cost: number,
  /** Values this choice supplies to `{ Bind }` parameters, by binding id. */
  Bindings?: Record<string, string>,
  Experience: Experience[],
  FlexibleExperience?: { Quantity: number, Options: StatRef[] },
  PrimaryLanguage?: StatRef,
  AdditionalPrimaryLanguages?: StatRef[],
  SecondaryLanguages?: StatRef[],
  Protocol?: StatRef
};

export type SubaffiliationInfo = Omit<AffiliationInfo, 'Cost' | 'PrimaryLanguage' | 'AdditionalPrimaryLanguages' | 'SecondaryLanguages' | 'Protocol'>
  & { Cost?: number, SecondaryLanguages?: { Language: StatRef, Prereq?: Requirement }[], Overlays?: AffiliationOverlay[], OverlaySet?: string,
    AdditionalOverlaySets?: (string | { Id: string, From: number, Through: number, Prereq: Requirement, Citation: Citation })[] };

export type AffiliationOverlay = Choice & { Id: TagId, Experience: Experience[] };

export type ModuleFieldAward = { Field: TagId, Quantity: number, RebatePerSkill?: number, InsertAt: number, RulesYear: number };

export type ModuleInfo = Choice & {
  Cost: number,
  Duration: number,
  CampaignAdjustment?: { Tag: TagId, Cost: number, Prereq: Requirement, Experience: Experience[], Citation: Citation },
  CampaignDuration?: { From: number, Through: number, Years: number, Citation: Citation },
  /** The stage that must immediately follow this module, if specified. */
  NextStage?: 3 | 4,
  /** One of these tags must be granted by the immediately preceding stage. */
  PreviousStageTags?: TagId[],
  /** Field phenotype prerequisites waived by this module. */
  IgnoreFieldPhenotype?: boolean,
  FieldAwards?: ModuleFieldAward[],
  Experience: ExperienceEntry[]
};

export type ModuleOptionInfo = Choice & {
  Experience: Experience[],
  FieldAwards?: ModuleFieldAward[],
  /** Field rebate included in the legacy flexible XP amount. */
  FieldRebate?: number,
  Cost?: number,
  DurationModifier?: number
};

/** A module also offered in another stage, when a requirement holds. */
export type AlsoOffered = {
  Stage: number,
  When?: Requirement,
  /** Overrides the module's duration: the stage then lasts until this age. */
  Duration?: { UntilAge: number }
};

export type ModuleEntity = TimelineEntity<ModuleInfo> & {
  Stage: number,
  Options?: { Id: string, Timeline: TimelineEvent<ModuleOptionInfo>[] }[],
  AlsoOffered?: AlsoOffered[]
};

export type FieldInfo = Choice & { Skills: FieldSkill[] };

export type SchoolLevel = { Duration: number, Fields: TagId[] };

/** A level of field. `First`: the first field taken must be of this level. `Requires`: another level taken first. */
export type SchoolLevelDefinition = Labelled & { First?: boolean, Requires?: string };

export type SchoolInfo = Choice & {
  Cost: number,
  Experience: ExperienceEntry[],
  Levels: Record<string, SchoolLevel>
};

/* ---------- life events ---------- */

export type LifeEventOutcome = {
  Roll: number,
  Label: string,
  PointsOnlyPercent?: number,
  /** XP to share out, by stage ('1' to '4'). */
  Experience: Record<string, number>,
  /** At least 1/Fraction of the XP, rounded up, goes to stats of these kinds. */
  Restricted?: { Fraction: number, Kinds: string[] }
};

/** A modifier to the life-event roll: a fixed value when a requirement holds, or a value per step of XP. */
export type LifeEventModifierRule = { Label: string, Value: number } & (
  | { When: Requirement }
  /** Value × ⌈(XP − Over) / Step⌉, from Minimum XP on, not counting life-event XP. */
  | { PerXp: { Minimum: number, Over: number, Step: number } }
);

/* ---------- vitals ---------- */

export type Vitals = {
  EarliestYear: number,
  LatestYear: number,
  MinimumAge: number,
  StartingYear: number,
  StartingAge: number,
  TargetExperience: number,
  MinimumTargetExperience: number
};

/* ---------- files ---------- */

/**
 * The share of affiliation XP a character keeps on changing affiliation: of
 * the XP from the affiliation it held, and of the new one's. Each award is
 * multiplied and rounded down.
 */
export type AffiliationChangeXp = { Held: number, New: number };

/** How a stage is presented: "Stage N - Title", and what the player is asked to do. */
export type StageText = { Stage: number, Title: string, Prompt?: string };

export type RulesFiles = {
  catalog: CatalogData,
  books: { Books: Labelled[] },
  archetypes: { Archetypes: Archetype[] },
  tags: { Tags: TagDefinition[], Exclusive?: ExclusiveTagGroup[] },
  affiliations: {
    OverlaySets?: { Id: string, Overlays: AffiliationOverlay[] }[],
    Affiliations: AffiliationEntity[],
    Subaffiliations: (TimelineEntity<SubaffiliationInfo> & { Parent: TagId })[],
    /** XP in one language the affiliation offers. */
    Language: { Quantity: number },
    Change: {
      Citation: Citation,
      /** By stage number: what the character keeps of affiliation XP when changing affiliation in that stage. Not listed: the change adds no XP. */
      Experience?: { [stage: string]: AffiliationChangeXp }
    }
  },
  modules: { Modules: ModuleEntity[] },
  fields: { Fields: TimelineEntity<FieldInfo>[] },
  schools: {
    Citation: Citation,
    /** XP each skill of a field gives. */
    FieldSkillXp: number,
    /** XP returned to the pool for each purchased field skill. */
    FieldSkillRebate: number,
    /** The most fields one school can teach a character. */
    MaxFields: number,
    Levels: SchoolLevelDefinition[],
    Schools: TimelineEntity<SchoolInfo>[]
  },
  defaults: { Citation?: Citation, Experience: Experience[], Prereq?: Requirement, Vitals: Vitals, Stages: StageText[] },
  lifeEvents: {
    Citation: Citation,
    /** How many six-sided dice the roll adds up. */
    Dice: number,
    Outcomes: LifeEventOutcome[],
    Modifiers: { From: number, Rules: LifeEventModifierRule[] }[]
  }
};
