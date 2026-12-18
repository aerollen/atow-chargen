import { Catalog } from './catalog';
import {
  AffiliationChangeXp, AffiliationInfo, ArchetypeId, Citation, FieldInfo, LifeEventModifierRule, ModuleEntity, ModuleFieldAward, ModuleInfo, ModuleOptionInfo, Requirement,
  RulesFiles, SchoolInfo, SchoolLevelDefinition, StageText, SubaffiliationInfo, TimelineEntity, Vitals
} from './rules-data';
import { TagId, TagRegistry } from './tags/tags';
import { at, eventInfo } from './timeline';
import { Year, YearRange, clampYear, toYear } from './year';
import { fieldExperience } from './experience';

/* What the rest of the app sees: an entity as it stands in one year, with its id. */

export type Subaffiliation = SubaffiliationInfo & { Id: TagId, Parent: TagId };
export type PrimaryAffiliation = AffiliationInfo & { Id: TagId, Subaffiliations: Subaffiliation[] };
export type AffiliationContext = { birthYear: number, campaignYear: number };

/** Core FRR and Dominion notes: later service is not a Mercenary birth affiliation (core p. 63). */
export function externalService(primary: PrimaryAffiliation, sub?: Subaffiliation) {
  if (primary.Id === 'affiliation:free-rasalhague') return { label: 'a mercenary command', comStar: false };
  if (primary.Id !== 'affiliation:ghost-bear-dominion') return undefined;
  if (primary.Citation?.Book === 'book:era-report-3145') return { label: 'a mercenary force or another military power', comStar: false };
  if (sub?.Id === 'subaffiliation:rasalhague-native' || sub?.Id === 'subaffiliation:rasalhague-expatriate')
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
export type Module = ModuleInfo & {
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

export function protoMechTrainingRequirement(year: number | undefined): Requirement | undefined {
  return year !== undefined && year > 3080 ? protoMechClans : undefined;
}

function trainingPrereq<T extends { Prereq?: Requirement }>(item: T, year: Year): T {
  const restriction = protoMechTrainingRequirement(year);
  if (!restriction) return item;
  return { ...item, Prereq: item.Prereq ? { And: [item.Prereq, restriction] } : restriction };
}
export type SchoolLevelView = { Id: string, Label: string, Duration: number, Fields: Field[] };
export type School = Omit<SchoolInfo, 'Levels'> & { Id: TagId, Levels: SchoolLevelView[] };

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
    return this.files.affiliations.Affiliations.flatMap(entity => {
      const age = context && context.campaignYear - context.birthYear;
      const profile = context && age !== undefined && age >= 0 ? entity.CampaignProfiles?.find(p =>
        context.campaignYear >= p.From && context.campaignYear <= p.Through && age >= p.MinAge && (p.MaxAge === undefined || age <= p.MaxAge)) : undefined;
      const rulesYear = profile ? this.year(profile.RulesYear) ?? year : year;
      const affiliation = present(entity, rulesYear);
      if (!affiliation || excluded.includes(affiliation.Id)) return [];
      const subaffiliations = this.files.affiliations.Subaffiliations
        .filter(sub => sub.Parent === entity.Id)
        .flatMap(sub => {
          if (profile?.ExcludeBefore?.some(exclusion => exclusion.Id === sub.Id && context!.campaignYear < exclusion.Year)) return [];
          const subYear = profile?.SubaffiliationCampaignYears?.includes(sub.Id) && context ? this.year(context.campaignYear) ?? rulesYear : rulesYear;
          // Core p. 63: late recruits choose another affiliation.
          if (excluded.length && sub.Id === 'subaffiliation:independent-mercenary') return [];
          const info = present(sub, subYear);
          const shared = [info?.OverlaySet, ...(info?.AdditionalOverlaySets ?? [])].flatMap(ref => {
            if (!ref) return [];
            const id = typeof ref === 'string' ? ref : ref.Id;
            const overlays = this.files.affiliations.OverlaySets?.find(set => set.Id === id)?.Overlays ?? [];
            if (typeof ref === 'string') return overlays;
            const campaign = context?.campaignYear ?? year;
            if (campaign < ref.From || campaign > ref.Through) return [];
            return overlays.map(overlay => ({
              ...overlay, Citation: ref.Citation,
              Prereq: overlay.Prereq ? { And: [overlay.Prereq, ref.Prereq] } : ref.Prereq
            }));
          });
          const aerospace = shared.find(item => item.Id === 'caste:aerospace');
          const proto = aerospace && protoMechCaste(sub.Parent, sub.Id, context?.campaignYear ?? year, this.tags);
          if (aerospace && proto && (proto.serviceThrough === undefined || !context || context.birthYear <= proto.serviceThrough))
            shared.push({ ...aerospace, Id: 'caste:protomech', Label: proto.label });
          return info ? [{ ...info, ...(shared.length ? { Overlays: [...shared, ...(info.Overlays ?? [])] } : {}), Parent: sub.Parent }] : [];
        });
      return [{ ...affiliation, Subaffiliations: subaffiliations }];
    });
  }

  /** The modules of a stage in a year, including those another stage offers here under a condition. */
  modules(year: Year, stage: number, campaignYear?: number): Module[] {
    return this.files.modules.Modules.flatMap(entity => {
      const own = entity.Stage === stage ? [undefined] : [];
      const offered = (entity.AlsoOffered ?? []).filter(offer => offer.Stage === stage);
      return [...own, ...offered].flatMap(offer => {
        const module = this.module(entity, year);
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

  private module(entity: ModuleEntity, year: Year): Module | undefined {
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
      ...(choice.FieldAwards?.some(g => g.Field === 'field:clan-protomech-warrior') ? trainingPrereq(choice, year) : choice),
      Experience: this.moduleExperience(choice)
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

  private moduleExperience(info: ModuleInfo | ModuleOptionInfo) {
    const entries = [...info.Experience];
    for (const grant of [...(info.FieldAwards ?? [])].sort((a, b) => b.InsertAt - a.InsertAt)) {
      const field = this.grantedField(grant);
      entries.splice(grant.InsertAt, 0, ...fieldExperience(field.Skills, grant.Quantity));
    }
    return entries;
  }

  fields(year: Year): Field[] {
    return this.files.fields.Fields.flatMap(entity => {
      const field = present(entity, year);
      return field?.Id === 'field:clan-protomech-warrior' ? trainingPrereq(field, year) : field ?? [];
    });
  }

  /** Schools in a year, each level listing the fields as they stand that year. */
  schools(year: Year): School[] {
    const fields = new Map(this.fields(year).map(field => [field.Id, field]));
    return this.files.schools.Schools.flatMap(entity => {
      const school = present(entity, year);
      if (!school) return [];
      const levels = this.levels.flatMap(level => {
        const entry = school.Levels[level.Id];
        if (!entry) return [];
        return [{
          Id: level.Id,
          Label: level.Label,
          Duration: entry.Duration,
          Fields: entry.Fields.flatMap(id => fields.get(id) ?? [])
        }];
      });
      return [{ ...school, Levels: levels }];
    });
  }

  /** The life-event modifier rules in force in a year. */
  lifeEventModifiers(year: Year): LifeEventModifierRule[] {
    return this.files.lifeEvents.Modifiers.filter(entry => entry.From <= year).pop()?.Rules ?? [];
  }
}
