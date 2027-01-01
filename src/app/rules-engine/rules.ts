import { elstarOrigin, enclaveWarriorOrigin } from './era-effects';
import { Catalog, StatId, StatRef } from './catalog';
import {
  AffiliationChangeXp, AffiliationInfo, AffiliationOverlay, ArchetypeId, Citation, FieldInfo, LifeEventModifierRule, ModuleEntity, ModuleFieldAward, ModuleInfo, ModuleOptionInfo, Requirement,
  Experience, RulesFiles, SchoolInfo, SchoolLevelDefinition, StageText, SubaffiliationInfo, TimelineEntity, Vitals
} from './rules-data';
import { TagId, TagRegistry } from './tags/tags';
import { at, eventInfo } from './timeline';
import { Year, YearRange, clampYear, toYear } from './year';
import { expandExperience, fieldExperience } from './experience';

/* What the rest of the app sees: an entity as it stands in one year, with its id. */

export type Subaffiliation = SubaffiliationInfo & { Id: TagId, Parent: TagId };
export type PrimaryAffiliation = AffiliationInfo & { Id: TagId, Subaffiliations: Subaffiliation[] };
export type CampaignTheater = 'inner-sphere' | 'outside-inner-sphere';

export type AffiliationContext = {
  birthYear: number,
  campaignYear: number,
  goldenCentury?: boolean,
  campaignTheater?: CampaignTheater,
};

/** Era Digest: Golden Century, Creating Characters in the Golden Century. */
export function goldenCenturyYear(year: number): boolean {
  return year >= 2800 && year <= 2950;
}

/** ER:3052 and ER:3062 p. 154 select Clan packages by creation year, not birth. */
function clanPackageYear(id: TagId, campaign: number): number | undefined {
  // FM:3085, post-Jihad period. Later age profiles have their own date limits.
  if (campaign < 3048 || campaign > 3100) return undefined;
  if (id === 'affiliation:invading-clan' || id === 'affiliation:homeworld-clan') return campaign;
  // FM:3085, Inner Sphere Clans: creation after 3080 redirects Ghost Bear and Snow Raven.
  if (campaign > 3080 && (id === 'affiliation:ghost-bear-dominion' || id === 'affiliation:raven-alliance'))
    return campaign;
  return undefined;
}

// Golden Century p. 19: Life Modules, including Clan-born characters now in the Dark Caste.
const goldenCenturyExclusions = new Set<TagId>([
  'module-1:born-mercenary-brat', 'module-1:nobility', 'module-2:mercenary-brat',
  'module-4:agitator', 'module-4:combat-correspondent', 'module-4:comstar-word-of-blake-service',
  'module-4:covert-operations', 'module-4:neer-do-well', 'module-4:protomech-pilot-training',
  'module-4:solaris-insider', 'module-4:solaris-vii-games', 'module-4:travel'
]);

/** ER:3145 p. 189 gates birth; Dark Age p. 25 adds a separate early-campaign penalty. */
function casteAtCreation(overlay: AffiliationOverlay, birth: number, campaign: number): AffiliationOverlay[] {
  if (overlay.Id !== 'caste:tankwarrior') return [overlay];
  if (birth <= 3106) return [];
  if (campaign >= 3135) return [overlay];
  return [{
    ...overlay, Tags: [...(overlay.Tags ?? []), 'rule:early-tankwarrior'],
    Experience: [...overlay.Experience, { Stat: 'trait:reputation', Quantity: -50 }],
    Citation: { Book: 'book:era-digest-dark-age', Page: 25, Notes: [
      'Era Report: 3145 p. 189. Before 3135: additional Reputation -50 XP and no Clan Cavalry aptitude TN modifier.'
    ] }
  }];
}

/** Core p. 64 and FM:3085 p. 238: additional memberships retain birth awards. */
export function isOrder(affiliation: AffiliationInfo): boolean {
  return affiliation.Tags?.some(tag => tag === 'rule:additional-order' || tag === 'rule:additional-at-birth') ?? false;
}

/** Core FRR and Dominion notes: later service is not a Mercenary birth affiliation (core p. 63). */
export function externalService(primary: PrimaryAffiliation, sub?: Subaffiliation) {
  if (primary.Id === 'affiliation:free-rasalhague') return { label: 'a mercenary command', comStar: false };
  if (primary.Id !== 'affiliation:ghost-bear-dominion') return undefined;
  // FM:3085 p. 236 limits this to Rasalhague-born characters; ER:3145 p. 189 covers all Dominion births.
  if (primary.Citation?.Book === 'book:era-report-3145' || sub?.Id === 'subaffiliation:rasalhague-native' || sub?.Id === 'subaffiliation:rasalhague-expatriate')
    return { label: 'a mercenary force or ComStar', comStar: true };
  return undefined;
}

/** Core pp. 59–61. Service entry is not the birth, training or campaign date. */
export function protoMechCaste(parent: TagId, clan: TagId, campaign: number, registry: TagRegistry) {
  if (campaign < 3062) return undefined;
  if (parent === 'affiliation:raven-alliance' && clan === 'subaffiliation:snow-raven-clansman') return { label: 'ProtoMech' };
  const invading = parent === 'affiliation:invading-clan';
  if (!invading && parent !== 'affiliation:homeworld-clan') return undefined;
  if (registry.inYear('era:dark-age', campaign)) {
    if (!['subaffiliation:clan-hells-horses', 'subaffiliation:clan-snow-raven',
      'subaffiliation:clan-hells-horses-homeworld', 'subaffiliation:clan-snow-raven-homeworld'].includes(clan)) return undefined;
    return { label: 'ProtoMech' };
  }
  if (clan === 'subaffiliation:clan-steel-viper' && campaign <= 3075) return undefined;
  if (!invading) return { label: 'ProtoMech' };
  if (['subaffiliation:clan-diamond-shark', 'subaffiliation:clan-ghost-bear', 'subaffiliation:clan-steel-viper-invading'].includes(clan)) return undefined;
  return {
    label: clan === 'subaffiliation:clan-wolf' ? 'ProtoMech (Wolf-in-Exile only)' : 'ProtoMech',
    serviceFrom: clan === 'subaffiliation:clan-jade-falcon' ? 3062 : undefined,
    serviceThrough: Math.min(campaign, clan === 'subaffiliation:clan-jade-falcon' ? 3068 : 3075)
  };
}
export type ModuleOption = ModuleOptionInfo & { Id: string, navalField?: TagId };
export type Module = Omit<ModuleInfo, 'Experience'> & {
  Experience: Experience[],
  Id: TagId,
  Stage: number,
  Options: ModuleOption[],
  /** Set when the module is offered here from another stage: it is only available when this holds. */
  OfferedWhen?: Requirement,
  /** Set when the stage lasts until this age instead of the module's duration. */
  UntilAge?: number
};
export type Field = FieldInfo & { Id: TagId };

/** FM:3085, Additional Clan Character Notes. Use the training year, not the Field's source year. */
const protoMechClans: Requirement = { Or: [
  { Tag: 'affiliation:clan-hells-horses' },
  { Tag: 'subaffiliation:clan-nova-cat' },
  { Tag: 'subaffiliation:nova-cat-district' },
  { Tag: 'affiliation:clan-snow-raven' }
] };

/** Golden Century p. 19: only the ProtoMech specialties are exclusive to this training. */
export function isProtoMechTraining(ref: StatRef): boolean {
  return (ref.Stat === 'skill:gunnery' || ref.Stat === 'skill:piloting') && ref.Params?.['subskill'] === 'protomech';
}

export function protoMechTrainingRequirement(year: number | undefined): Requirement | undefined {
  return year !== undefined && year > 3080 ? protoMechClans : undefined;
}

function withPrereq<T extends { Prereq?: Requirement }>(item: T, restriction: Requirement | undefined): T {
  if (!restriction) return item;
  return { ...item, Prereq: item.Prereq ? { And: [item.Prereq, restriction] } : restriction };
}
export type SchoolLevelView = { Id: string, Label: string, Duration: number, Fields: Field[] };
export type School = Omit<SchoolInfo, 'Levels' | 'Experience'> & {
  Id: TagId, Levels: SchoolLevelView[], Experience: Experience[], trainingNote?: string
};

// Core pp. 57–58: the Citizen requirement uses the +2 TP Citizenship trait.
const citizenship: Requirement = { Stat: 'trait:citizenship', Op: '>=', Level: 2 };

/** Core p. 58 and ER:3145 p. 188: cap Traits at the level of another Trait, including its absence. */
function traitLevelLimit(catalog: Catalog, base: StatId, ...limited: StatId[]): Requirement {
  const levels = catalog.validLevels({ Stat: base }) ?? [];
  return { Strict: true, And: [0, ...levels].map(Level => ({
    If: [{ Stat: base, Op: '=', Level }],
    Then: limited.map((Stat): Requirement => ({ Stat, Op: '<=', Level }))
  })) };
}

/** Affiliation restrictions on Life Modules and schools. */
export function affiliationPrereqs<T extends Module | School>(choices: T[], tags: readonly TagId[], stage: number): T[] {
  if (tags.includes('rule:no-military-training'))
    choices = choices.filter(c => stage === 3 ? !c.Tags?.includes('class:warrior')
      : c.Id !== 'module-2:military-school' && c.Id !== 'module-4:tour-of-duty');
  // ER:3145 p. 192: Chainelane military training goes through Freeborn Sibko.
  if (stage === 2 && tags.includes('rule:require-freeborn-sibko'))
    choices = choices.filter(c => c.Id === 'module-2:freeborn-sibko');
  // Core p. 58; ER:3145 p. 191: Marian noncitizens must take Slave and cannot attend the listed schools.
  if (!tags.includes('subaffiliation:marian-hegemony') || stage > 3) return choices;
  return choices.map(choice => {
    if (stage === 1 && choice.Id === 'module-1:slave') return choice;
    if (stage === 2 && choice.Id !== 'module-2:military-school' && choice.Id !== 'module-2:preparatory-school') return choice;
    return withPrereq(choice, citizenship);
  });
}

// XTRO: Primitives volumes and pages. Demonstrated development, not school opening dates.
const battleMechDevelopment: Partial<Record<TagId, number>> = {
  'affiliation:terran': 2439, // I p. 8, Mackie
  'affiliation:terran-hegemony': 2439,
  'affiliation:lyran-commonwealth': 2459, // I p. 8, Mackie
  'affiliation:lyran-alliance': 2459,
  'affiliation:federated-suns': 2459, // II p. 7, BattleAxe
  'subaffiliation:rim-worlds-republic': 2465, // V p. 4, clones predate Age of War p. 7 acquisition
  'affiliation:draconis-combine': 2468, // II p. 5, Gladiator
  'affiliation:free-worlds-league': 2470, // II p. 4, Icarus
  'affiliation:capellan-confederation': 2472, // III p. 3, Firebee
  'subaffiliation:taurian-concordat': 2481 // IV p. 3, Toro
};

/** Age of War p. 19: check both military Fields at school entry; “page XX” gives no dates. */
function battleMechTraining(year: Year, tags: readonly TagId[]) {
  if (year < 2400 || year >= 2571) return undefined;
  const fields = 'MechWarrior and Infantry/Anti-’Mech';
  // Historical: Reunification War pp. 42, 59–60: organization begins in the early 2570s.
  if (tags.includes('subaffiliation:outworlds-alliance'))
    return { blocked: true, note: `${fields} unavailable to the Outworlds Alliance through 2570.` };
  const from = tags.map(tag => battleMechDevelopment[tag]).find(date => date !== undefined);
  if (from !== undefined)
    return { blocked: year < from, note: `${fields}: provisional development year ${from} (Age of War).` };
  if (year < 2439) return { blocked: true, note: `${fields} unavailable before the first BattleMech in 2439.` };
  return { blocked: false, note: `GM review: no confirmed BattleMech development year for this affiliation. Check ${fields} eligibility.` };
}

function present<T extends object>(entity: TimelineEntity<T>, year: Year): (T & { Id: TagId }) | undefined {
  const info = at(entity.Timeline, year);
  return info && { ...info, Id: entity.Id };
}

/** The first label an entity has, used to name its tag. */
function firstLabel<T extends { Label: string }>(entity: TimelineEntity<T>): string | undefined {
  return entity.Timeline.map(event => eventInfo(event)?.Label).find(label => label !== undefined);
}

/**
 * All rule data, queried by year. Holds the stat catalog and the tag registry;
 * every entity's id is registered as a tag, so holding it means having chosen it.
 */
export class Rules {
  readonly catalog: Catalog;
  readonly tags: TagRegistry;
  private readonly books: Map<string, string>;
  private readonly archetypes: Map<ArchetypeId, string>;

  constructor(readonly files: RulesFiles) {
    this.catalog = new Catalog(files.catalog);
    this.tags = new TagRegistry(files.tags.Tags, files.tags.Exclusive ?? []);
    this.books = new Map(files.books.Books.map(book => [book.Id, book.Label]));
    this.archetypes = new Map(files.archetypes.Archetypes.map(archetype => [archetype.Id, archetype.Label]));

    const define = <T extends { Label: string }>(entities: readonly TimelineEntity<T>[]) => {
      for (const entity of entities) this.tags.define({ Id: entity.Id, Label: firstLabel(entity) ?? entity.Id });
    };
    define(files.affiliations.Affiliations);
    define(files.affiliations.Subaffiliations);
    for (const sub of files.affiliations.Subaffiliations) for (const event of sub.Timeline) {
      for (const overlay of eventInfo(event)?.Overlays ?? []) this.tags.define({ Id: overlay.Id, Label: overlay.Label });
    }
    for (const set of files.affiliations.OverlaySets ?? []) for (const overlay of set.Overlays) this.tags.define({ Id: overlay.Id, Label: overlay.Label });
    define(files.modules.Modules);
    define(files.fields.Fields);
    define(files.schools.Schools);
    define(files.catalog.Phenotypes?.Entities ?? []);
  }

  get levels(): readonly SchoolLevelDefinition[] {
    return this.files.schools.Levels;
  }

  get vitals(): Vitals {
    return this.files.defaults.Vitals;
  }

  /** The years the setting covers. */
  get years(): YearRange {
    return { earliest: this.vitals.EarliestYear, latest: this.vitals.LatestYear };
  }

  /** The value as a Year, or undefined if it falls outside the setting's years. */
  year(value: number): Year | undefined {
    return toYear(value, this.years);
  }

  /** The nearest year the setting covers. */
  clampYear(value: number): Year {
    return clampYear(value, this.years);
  }

  /** Where the rules for changing affiliation are. */
  get affiliationChangeCitation(): Citation {
    return this.files.affiliations.Change.Citation;
  }

  /** What a character keeps of affiliation XP on changing affiliation in a stage; undefined when the change adds none. */
  affiliationChangeXp(stage: number): AffiliationChangeXp | undefined {
    return this.files.affiliations.Change.Experience?.[String(stage)];
  }

  /** How a stage is presented. */
  stageText(stage: number): StageText | undefined {
    return this.files.defaults.Stages.find(entry => entry.Stage === stage);
  }

  /** XP in one language the affiliation offers. */
  get affiliationLanguageXp(): number {
    return this.files.affiliations.Language.Quantity;
  }

  get schoolRules(): { Citation: Citation, FieldSkillXp: number, FieldSkillRebate: number, MaxFields: number } {
    const { Citation, FieldSkillXp, FieldSkillRebate, MaxFields } = this.files.schools;
    return { Citation, FieldSkillXp, FieldSkillRebate, MaxFields };
  }

  bookLabel(id: string): string {
    return this.books.get(id) ?? id;
  }

  archetypeLabel(id: ArchetypeId): string {
    return this.archetypes.get(id) ?? id;
  }

  get archetypeIds(): ArchetypeId[] {
    return [...this.archetypes.keys()];
  }

  /** The archetype with this id, if the rule files define one: how text from outside becomes an ArchetypeId. */
  archetype(id: string): ArchetypeId | undefined {
    return this.archetypeIds.find(known => known === id);
  }

  affiliations(year: Year, context?: AffiliationContext, excluded: readonly TagId[] = []): PrimaryAffiliation[] {
    const homeworlds = context?.goldenCentury && goldenCenturyYear(context.campaignYear);
    const campaign = context?.campaignYear ?? year;
    const innerSpherePost3085 = context?.campaignTheater === 'inner-sphere' && campaign > 3085;
    return this.files.affiliations.Affiliations.flatMap(entity => {
      // Affiliation Restrictions: the campaign selects the package, even for earlier births.
      if (homeworlds && entity.Id !== 'affiliation:homeworld-clan') return [];
      // FM:3085 p. 241: Homeworld Clans and Deep Periphery are unavailable for Inner Sphere campaigns after 3085.
      if (innerSpherePost3085 && (entity.Id === 'affiliation:homeworld-clan' || entity.Id === 'affiliation:deep-periphery')) return [];
      // Orders can be joined after birth. Resolve membership and its age limits at entry.
      const first = entity.Timeline[0];
      const profileYear = first && 'Add' in first && first.Add.Tags?.includes('rule:additional-order') ? year : campaign;
      const age = context && profileYear - context.birthYear;
      const profile = context && age !== undefined && age >= 0 ? entity.CampaignProfiles?.find(p =>
        profileYear >= p.From && profileYear <= p.Through && age >= p.MinAge && (p.MaxAge === undefined || age <= p.MaxAge)) : undefined;
      // A profile starting at its own rules year supplies a floor for earlier births.
      // Later entries still see dated changes; older-age profiles can pin a historical snapshot.
      const profileYearAtEntry = profile && profile.From === profile.RulesYear ? Math.max(year, profile.From) : profile?.RulesYear;
      const packageYear = homeworlds ? campaign : profileYearAtEntry ?? clanPackageYear(entity.Id, campaign);
      const rulesYear = packageYear === undefined ? year : this.year(packageYear) ?? year;
      if (!homeworlds && entity.Id === 'affiliation:homeworld-clan' && goldenCenturyYear(rulesYear)) return [];
      const affiliation = present(entity, rulesYear);
      if (!affiliation || excluded.includes(affiliation.Id)) return [];
      const subaffiliations = this.files.affiliations.Subaffiliations
        .filter(sub => sub.Parent === entity.Id)
        .flatMap(sub => {
          if (profile?.ExcludeBefore?.some(exclusion => exclusion.Id === sub.Id && context!.campaignYear < exclusion.Year)) return [];
          const subYear = profile?.SubaffiliationCampaignYears?.includes(sub.Id) && context ? this.year(context.campaignYear) ?? rulesYear : rulesYear;
          // Core p. 63: late recruits choose another affiliation.
          if (excluded.length && sub.Id === 'subaffiliation:independent-mercenary') return [];
          // Core p. 62 uses birth even on a later affiliation change. FM:3085 separately limits creation.
          const venusian = sub.Id === 'subaffiliation:terran-venusian-citizen';
          if (venusian && campaign > 3075) return [];
          const info = present(sub, venusian && context ? this.year(context.birthYear) ?? subYear : subYear);
          const shared = [info?.OverlaySet, ...(info?.AdditionalOverlaySets ?? [])].flatMap(ref => {
            if (!ref) return [];
            const id = typeof ref === 'string' ? ref : ref.Id;
            const overlays = this.files.affiliations.OverlaySets?.find(set => set.Id === id)?.Overlays ?? [];
            if (typeof ref === 'string') return overlays;
            if (campaign < ref.From || campaign > ref.Through) return [];
            return overlays.map(overlay => ({
              ...overlay, Citation: ref.Citation,
              Prereq: overlay.Prereq ? { And: [overlay.Prereq, ref.Prereq] } : ref.Prereq
            }));
          });
          // Era Digest: Dark Age p. 24: apply the warrior adjustment on top of each core sub-caste.
          if (info?.Tags?.includes('origin:republic-splinter')) {
            const outer = this.files.affiliations.Subaffiliations.find(item => item.Id === 'subaffiliation:outer-prefecture-republican');
            const base = outer && present(outer, rulesYear);
            if (!base) return [];
            info.Experience = [...base.Experience, ...info.Experience];
            const warrior = shared.find(item => item.Id === 'caste:warrior');
            if (warrior) {
              const castes = this.files.affiliations.OverlaySets?.find(set => set.Id === 'core-clan-warrior')?.Overlays ?? [];
              shared.splice(shared.indexOf(warrior), 1, ...castes.map(caste => ({
                ...caste, Tags: [...(caste.Tags ?? []), ...(warrior.Tags ?? [])],
                Experience: [...caste.Experience, ...warrior.Experience]
              })));
            }
          }
          // ER:3145 p. 184: enclave birth modifies the origin, not the caste selection.
          const bonusIndex = shared.findIndex(item => item.Id === 'origin:republic-enclave');
          const enclave = bonusIndex < 0 ? undefined : shared.splice(bonusIndex, 1)[0];
          const aerospace = shared.find(item => item.Id === 'caste:aerospace');
          const proto = aerospace && protoMechCaste(sub.Parent, sub.Id, campaign, this.tags);
          if (aerospace && proto && (proto.serviceThrough === undefined || !context || context.birthYear <= proto.serviceThrough))
            shared.push({ ...aerospace, Id: 'caste:protomech', Label: proto.label });
          if (!info) return [];
          const limit = sub.Id === 'subaffiliation:clan-sea-fox'
            ? traitLevelLimit(this.catalog, 'trait:rank', 'trait:property', 'trait:extra-income')
            : sub.Id === 'subaffiliation:castilian-principalities'
              ? traitLevelLimit(this.catalog, 'trait:title', 'trait:rank') : undefined;
          const overlays = [...shared, ...(info.Overlays ?? [])].flatMap((overlay): AffiliationOverlay[] => {
            // ER:3145 p. 185: Mystic adds to a chosen Warrior caste, never replaces it.
            if (overlay.Id === 'caste:mystic') return shared.filter(caste => this.tags.closure(caste.Id).has('caste:warrior'))
              .map(caste => ({
                ...overlay, Id: `caste:mystic-${caste.Id.slice('caste:'.length)}`, Label: `Mystic — ${caste.Label}`,
                Tags: [overlay.Id, caste.Id, ...(overlay.Tags ?? [])], Experience: [...caste.Experience, ...overlay.Experience]
              }));
            return casteAtCreation(overlay, context?.birthYear ?? year, context?.campaignYear ?? year);
          });
          const origin = { ...withPrereq(info, limit), ...(overlays.length || info.Overlays ? { Overlays: overlays } : {}), Parent: sub.Parent };
          if (excluded.length || context?.birthYear !== year || rulesYear !== 3145) return [origin];
          return [origin, ...(enclave ? enclaveWarriorOrigin(origin, enclave, this.tags) : []),
            ...elstarOrigin(this, origin, affiliation.Cost, year)];
        });
      return [{ ...affiliation, Subaffiliations: subaffiliations }];
    });
  }

  /** The modules of a stage in a year, including those another stage offers here under a condition. */
  modules(year: Year, stage: number, campaignYear?: number, goldenCentury = false): Module[] {
    const homeworlds = goldenCentury && campaignYear !== undefined && goldenCenturyYear(campaignYear);
    return this.files.modules.Modules.flatMap(entity => {
      // Cloister uses entry year; the Seeker timeline already starts in 2851.
      if (homeworlds && (goldenCenturyExclusions.has(entity.Id) ||
          (entity.Id === 'module-4:cloister-training' && year <= 2830))) return [];
      const own = entity.Stage === stage ? [undefined] : [];
      const offered = (entity.AlsoOffered ?? []).filter(offer => offer.Stage === stage);
      return [...own, ...offered].flatMap(offer => {
        // ER:2750, Life Modules: use core Covert Operations despite its later catalog start.
        const rulesYear = campaignYear === 2750 && entity.Id === 'module-4:covert-operations'
          ? this.year(2788) ?? year : year;
        const module = this.module(entity, rulesYear, homeworlds);
        if (!module) return [];
        const duration = module.CampaignDuration;
        const adjustment = module.CampaignAdjustment;
        const durationYear = campaignYear ?? year;
        return [{
          ...module,
          ...(adjustment && campaignYear !== undefined && this.tags.inYear(adjustment.Tag, campaignYear) ? {
            Cost: adjustment.Cost, Citation: adjustment.Citation,
            Prereq: module.Prereq ? { And: [module.Prereq, adjustment.Prereq] } : adjustment.Prereq,
            Experience: [...module.Experience, ...adjustment.Experience]
          } : {}),
          ...(duration && duration.From <= durationYear && durationYear <= duration.Through
            ? { Duration: duration.Years, Citation: duration.Citation } : {}),
          ...(offer ? { Stage: stage } : {}),
          ...(offer?.When ? { OfferedWhen: offer.When } : {}),
          ...(offer?.Duration ? { UntilAge: offer.Duration.UntilAge } : {})
        }];
      });
    });
  }

  private module(entity: ModuleEntity, year: Year, homeworlds: boolean): Module | undefined {
    const info = present(entity, year);
    if (!info) return undefined;
    const options: ModuleOption[] = (entity.Options ?? []).flatMap(option => {
      const optionInfo = at(option.Timeline, year);
      return optionInfo ? [{ ...optionInfo, Id: option.Id }] : [];
    });
    if (entity.Id === 'module-2:freeborn-sibko' || entity.Id === 'module-2:trueborn-sibko') {
      const aerospace = options.find(option => option.Id === 'aerospace');
      if (aerospace) options.push(...this.navalSchooling(aerospace));
    }
    const resolve = <T extends ModuleInfo | ModuleOption>(choice: T) => ({
      ...(choice.FieldAwards?.some(g => g.Field === 'field:clan-protomech-warrior') ? withPrereq(choice, protoMechTrainingRequirement(year)) : choice),
      Experience: this.moduleExperience(choice, homeworlds)
    });
    return { ...resolve(info), Stage: entity.Stage, Options: options.map(resolve) };
  }

  /** Core pp. 68, 70: reserve the minimum; extra XP stays discretionary. */
  private navalSchooling(base: ModuleOption): ModuleOption[] {
    const rulesYear = base.FieldAwards?.[0]?.RulesYear;
    const year = rulesYear === undefined ? undefined : this.year(rulesYear);
    if (year === undefined) return [];
    const fields = this.fields(year);
    return ['DropShip', 'JumpShip', 'WarShip'].flatMap(ship => {
      const id = ship.toLowerCase();
      const field = fields.find(f => f.Id === `field:pilot-${id}`);
      if (!field) return [];
      const minimum = 20 * field.Skills.length;
      const pool = base.Experience.find(entry => 'Set' in entry);
      if (!pool || pool.Quantity - (base.FieldRebate ?? 0) < minimum) return [];
      return [{
        ...base, Id: `aerospace-${id}`, Label: `Aerospace + Pilot/${ship} (+2 years)`,
        DurationModifier: (base.DurationModifier ?? 0) + 2,
        Tags: [...(base.Tags ?? []), field.Id], navalField: field.Id,
        Prereq: { And: [...(base.Prereq ? [base.Prereq] : []),
          { Stat: 'trait:rank', Op: '>=', Exp: 300, Strict: true }] },
        FieldAwards: [...(base.FieldAwards ?? []), {
          Field: field.Id, Quantity: 20, RulesYear: year,
          InsertAt: base.Experience.length
        }],
        Experience: base.Experience.map(entry => entry === pool ? { ...entry, Quantity: entry.Quantity - minimum } : entry)
      }];
    });
  }

  /** Rebate rates belong to grants; the number of purchased skills comes from the shared Field. */
  moduleFieldRebate(module: Module, option?: ModuleOption): number {
    const grants = [...(module.FieldAwards ?? []), ...(option?.FieldAwards ?? [])];
    if (!grants.some(grant => grant.RebatePerSkill !== undefined)) return option?.FieldRebate ?? 0;
    return grants.reduce((sum, grant) => sum + (grant.RebatePerSkill ?? 0) * this.grantedField(grant).Skills.length, 0);
  }

  grantedField(grant: ModuleFieldAward): Field {
    const year = this.year(grant.RulesYear);
    const field = year === undefined ? undefined : this.fields(year).find(item => item.Id === grant.Field);
    if (!field) throw new Error(`Missing field ${grant.Field} in ${grant.RulesYear}`);
    return field;
  }

  private moduleExperience(info: ModuleInfo | ModuleOptionInfo, homeworlds: boolean) {
    const entries = expandExperience(info.Experience);
    for (const grant of [...(info.FieldAwards ?? [])].sort((a, b) => b.InsertAt - a.InsertAt)) {
      const field = this.grantedField(grant);
      entries.splice(grant.InsertAt, 0, ...fieldExperience(field.Skills, grant.Quantity));
    }
    return homeworlds ? entries.map(entry => 'Or' in entry
      ? { ...entry, Or: entry.Or.filter(option => !isProtoMechTraining(option)) }
      : entry) : entries;
  }

  fields(year: Year): Field[] {
    return this.files.fields.Fields.flatMap(entity => {
      const field = present(entity, year);
      return field?.Id === 'field:clan-protomech-warrior' ? withPrereq(field, protoMechTrainingRequirement(year)) : field ?? [];
    });
  }

  /** Golden Century p. 19: Warrior caste characters cannot enter Stage 3. */
  canEnterStage3(tags: readonly TagId[], goldenCentury: boolean): boolean {
    return !goldenCentury || !tags.some(tag => this.tags.closure(tag).has('caste:warrior'));
  }

  /** Schools and Fields at entry, using only the current affiliation's tags. */
  schools(year: Year, tags: readonly TagId[] = [], goldenCentury = false): School[] {
    if (!this.canEnterStage3(tags, goldenCentury)) return [];
    const training = battleMechTraining(year, tags);
    // Core p. 58: leaving the JàrnFòlk restores ordinary school and Field access.
    const jarnfolk = tags.includes('subaffiliation:jarnfolk');
    const fields = new Map(this.fields(year).map(field => [field.Id, field]));
    return this.files.schools.Schools.flatMap(entity => {
      const school = present(entity, year);
      if (!school || (jarnfolk && school.Id !== 'school:family-training')) return [];
      // Golden Century p. 19: core Military Schools include Officer Candidate School.
      if (goldenCentury && school.Tags?.some(tag => tag === 'class:warrior' || tag === 'school-category:intelligence-police')) return [];
      let trainingNote: string | undefined;
      const levels = this.levels.flatMap(level => {
        const entry = school.Levels[level.Id];
        if (!entry) return [];
        return [{
          Id: level.Id,
          Label: level.Label,
          Duration: entry.Duration,
          Fields: entry.Fields.flatMap(id => {
            const field = fields.get(id);
            if (!field) return [];
            if (jarnfolk && (id === 'field:mechwarrior' || id === 'field:pilot-battle-armor')) return [];
            // Core p. 58: Umayyad Officer and MechWarrior Fields require a positive Title.
            if (tags.includes('subaffiliation:umayyad-caliphate') && (id === 'field:officer-training' || id === 'field:mechwarrior'))
              return [withPrereq(field, { Stat: 'trait:title', Op: '>', Level: 0 })];
            if (training && (id === 'field:mechwarrior' || id === 'field:infantry-anti-mech')) {
              trainingNote = training.note;
              if (training.blocked) return [];
            }
            // Core p. 57: Franklin gentry alone may take other military training.
            if (tags.includes('subaffiliation:franklin-fiefs') &&
                (school.Tags?.includes('class:warrior') || this.tags.closure(id).has('field:military-skill-field')) &&
                id !== 'field:basic-training' && id !== 'field:infantry' && id !== 'field:cavalry')
              return [withPrereq(field, citizenship)];
            return [field];
          })
        }];
      });
      return [{ ...school, Experience: expandExperience(school.Experience), Levels: levels, trainingNote }];
    });
  }

  /** The life-event modifier rules in force in a year. */
  lifeEventModifiers(year: Year): LifeEventModifierRule[] {
    return this.files.lifeEvents.Modifiers.filter(entry => entry.From <= year).pop()?.Rules ?? [];
  }
}
