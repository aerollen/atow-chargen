/*
 * The stat catalog: every attribute, skill and trait the rules know about,
 * and the parameters each one takes (a skill's sub-skill and speciality, a
 * trait's trigger, which attribute an Exceptional Attribute raises, ...).
 *
 * All of it is rule data. The engine only knows the shapes below: a stat has
 * an id and a label, and each parameter has a domain that is a closed list of
 * options, free text, or a reference to another stat of some kind.
 */
import type { PhenotypeRules, AttributeEffect } from './phenotypes';

/** A namespaced stat id whose namespace is the stat's kind, such as `skill:craft`. */
export type StatId = `${string}:${string}`;

/** Whether a string has the shape of a stat id, `kind:name`. */
export function isStatId(value: string): value is StatId {
  return value.includes(':');
}

export type ParamOption = { Id: string, Label: string };

type ParamDomainBase = {
  Label?: string,
  /** Every use of the stat must give this parameter. */
  Required?: boolean,
  /** Text before the value in a stat's label. Defaults to '/'. */
  Prefix?: string,
  /** Text after the value in a stat's label. Defaults to ''. */
  Suffix?: string,
  /** Leave the value out of the stat's label. It still tells stats apart. */
  Hidden?: boolean
};

export type ParamDomain = ParamDomainBase & (
  | { Options: ParamOption[] }
  | { Open: true }
  | { Ref: string }
  | { Entities: 'phenotypes' }
);

/**
 * How XP turns into a level: a fixed amount per level (only fully paid levels
 * count), or a table of the total XP each level needs, starting at level 0.
 */
export type Progression = { PerLevel: number } | { Thresholds: number[] };

export type KindDefinition = {
  Id: string,
  Label: string,
  Progression?: Progression,
  /** Parameters every stat of this kind takes, after the stat's own. */
  Params?: Record<string, ParamDomain>
};

export type StatDefinition = {
  AttributeEffects?: AttributeEffect[],
  Id: StatId,
  Label: string,
  /** Valid signed TP levels; 0 also represents absence. Omit for unrestricted progression. */
  Levels?: number[],
  /** Master Skills List: the basic rating, with an optional level-4+ tier. */
  Skill?: SkillRating & { AdvancedTier?: SkillRating },
  /** TP costs selected by the skill named in Params.skill (e.g. Natural Aptitude). */
  LevelsBySkill?: Record<SkillType, number[]>,
  Params?: Record<string, ParamDomain>
};

export type SkillType = 'Basic' | 'Advanced' | 'Tiered';
export type SkillRating = {
  Attributes: StatId[],
  Complexity: {
    ActionType: 'Simple' | 'Complex',
    TrainingLevel: 'Basic' | 'Advanced'
  }
};

/** A value some choice of the character supplies, such as its affiliation's sub-skill. */
export type BindingDefinition = { Id: string, Label: string };

export type CatalogData = {
  Phenotypes?: PhenotypeRules,
  Kinds: KindDefinition[],
  Stats: StatDefinition[],
  Bindings?: BindingDefinition[]
};

/**
 * A parameter's value in rule data:
 * - a string: an option id, free text, or a stat id, by the parameter's domain;
 * - `{ Choose: true }`: the player picks the value;
 * - `{ Choose: 'History of {}' }`: the player picks the part where `{}` stands;
 * - `{ Bind: '<binding>' }`: filled from a binding, such as the affiliation's sub-skill.
 */
export type ParamChoice = { Choose: true | string | string[], Exclude?: string[] };
export type ParamValue = string | ParamChoice | { Bind: string };

export type StatRef = { Stat: StatId, Params?: Record<string, ParamValue> };
export type StatInstance = { ref: StatRef, key: string, label: string };

export type StatSummary = StatInstance & {
  increaseTarget: number;
  increaseXp: number;
  increaseCost: number;
  excessXp: number;
  canIncrease: boolean;
  canDecrease: boolean;
  level: number;
  minLevel: number;
  totalXp: number;
}

export function kindOf(id: StatId): string {
  return id.slice(0, id.indexOf(':'));
}

export function isChoice(value: ParamValue | undefined): value is ParamChoice {
  return typeof value === 'object' && 'Choose' in value;
}

export function isBinding(value: ParamValue | undefined): value is { Bind: string } {
  return typeof value === 'object' && 'Bind' in value;
}

/** Whether every parameter of the reference has a concrete value: nothing left to choose or bind. */
export function isResolved(ref: StatRef): boolean {
  return Object.values(ref.Params ?? {}).every(value => typeof value === 'string');
}

/** Parameter identities come from entities, including withdrawn historical choices. */
export function phenotypeOptions(data: CatalogData): ParamOption[] {
  return (data.Phenotypes?.Entities ?? []).map(entity => ({ Id: entity.Id.replace(/^phenotype:/, ''),
    Label: entity.Timeline.flatMap(event => 'Add' in event ? [event.Add.Label] : []).find(Boolean) ?? entity.Id }));
}

export class Catalog {
  private readonly kinds = new Map<string, KindDefinition>();
  private readonly stats = new Map<StatId, StatDefinition>();
  private readonly bindings = new Map<string, BindingDefinition>();

  constructor(readonly data: CatalogData) {
    data.Kinds.forEach(kind => this.kinds.set(kind.Id, kind));
    data.Stats.forEach(stat => {
      const selection = data.Phenotypes?.Selection;
      const domain = selection && stat.Id === selection.Stat ? stat.Params?.[selection.Param] : undefined;
      this.stats.set(stat.Id, domain && selection ? { ...stat, Params: { ...stat.Params, [selection.Param]: { ...domain, Options: phenotypeOptions(data) } } } : stat);
    });
    (data.Bindings ?? []).forEach(binding => this.bindings.set(binding.Id, binding));
  }

  get allStats(): readonly StatDefinition[] {
    return [...this.stats.values()];
  }

  get allKinds(): readonly KindDefinition[] {
    return [...this.kinds.values()];
  }

  stat(id: StatId): StatDefinition | undefined {
    return this.stats.get(id);
  }

  binding(id: string): BindingDefinition | undefined {
    return this.bindings.get(id);
  }

  statsOfKind(kind: string): StatDefinition[] {
    return this.allStats.filter(stat => kindOf(stat.Id) === kind);
  }

  /**
   * The level a stat has with this much XP. Below a table's first entry the
   * level is -1 (not yet trained). Undefined when its kind has no progression.
   */
  level(stat: StatId | StatRef, xp: number): number | undefined {
    const ref = typeof stat === 'string' ? { Stat: stat } : stat;
    const id = ref.Stat;
    const valid = this.validLevels(ref);
    if (valid) {
      return valid.filter(level => Math.sign(level) === Math.sign(xp) && Math.abs(level * 100) <= Math.abs(xp))
        .reduce((best, level) => Math.abs(level) > Math.abs(best) ? level : best, 0);
    }
    const progression = this.progression(id);
    if (!progression) return undefined;
    if ('PerLevel' in progression) return Math.trunc(xp / progression.PerLevel);
    return progression.Thresholds.filter(threshold => xp >= threshold).length - 1;
  }

  validLevels(ref: StatRef): readonly number[] | undefined {
    const stat = this.stat(ref.Stat);
    if (!stat?.LevelsBySkill) return stat?.Levels;
    const skill = ref.Params?.['skill'];
    const type = typeof skill === 'string' && isStatId(skill) ? this.skillType(skill) : undefined;
    return type ? stat.LevelsBySkill[type] : [];
  }

  instance(ref: StatRef): StatInstance {
    return { ref, key: this.key(ref), label: this.label(ref) };
  }

  /** Lowest legal level meeting a requirement; undefined if no level can meet it. */
  levelAtLeast(ref: StatRef, minimum: number): number | undefined {
    const valid = this.validLevels(ref);
    if (!valid) return Math.ceil(minimum);
    return [0, ...valid].filter(level => level >= minimum).sort((a, b) => a - b)[0];
  }

  xpAtLevel(ref: StatRef, level: number): number | undefined {
    const progression = this.progression(ref.Stat);
    if (!progression) return undefined;
    return 'PerLevel' in progression ? level * progression.PerLevel : progression.Thresholds[level];
  }

  /** Clamp only out-of-range XP; partial purchases remain assigned. */
  boundedXp(ref: StatRef, xp: number): number {
    const valid = this.validLevels(ref);
    if (!valid?.length) return xp;
    const lower = this.xpAtLevel(ref, Math.min(0, ...valid));
    const upper = this.xpAtLevel(ref, Math.max(0, ...valid));
    return lower === undefined || upper === undefined ? xp : Math.max(lower, Math.min(upper, xp));
  }

  optimizationTargetXp(ref: StatRef, xp: number): number {
    const bounded = this.boundedXp(ref, xp);
    const valid = this.validLevels(ref);
    const step = this.xpAtLevel(ref, 1);
    let level = this.level(ref, bounded);
    if (bounded < 0) {
      level = valid?.length
        ? Math.max(...valid.filter(value => (this.xpAtLevel(ref, value) ?? Infinity) <= bounded))
        : step ? Math.floor(bounded / step) : undefined;
    }
    return level === undefined ? xp : this.xpAtLevel(ref, level) ?? xp;
  }

  skillType(id: StatId): SkillType | undefined {
    const skill = this.stat(id)?.Skill;
    if (!skill) return undefined;
    if (skill.AdvancedTier) return 'Tiered';
    return skill.Complexity.TrainingLevel;
  }

  skillRating(id: StatId, level: number): SkillRating | undefined {
    const skill = this.stat(id)?.Skill;
    return level >= 4 && skill?.AdvancedTier ? skill.AdvancedTier : skill;
  }

  /** Unmodified trained TN, Master Skills List (core p. 142). */
  skillTargetNumber(id: StatId, level: number): number | undefined {
    const complexity = this.skillRating(id, level)?.Complexity;
    if (!complexity) return undefined;
    return 7 + Number(complexity.ActionType === 'Complex') + Number(complexity.TrainingLevel === 'Advanced');
  }

  progression(id: StatId): Progression | undefined {
    return this.kinds.get(kindOf(id))?.Progression;
  }

  isNegativeTrait(id: StatId): boolean {
    const levels = this.stat(id)?.Levels;
    return kindOf(id) === 'trait' && !!levels?.length && levels.every(level => level < 0);
  }

  /** A stat's parameters in display order: its own, then those of its kind. */
  params(id: StatId): [string, ParamDomain][] {
    return [
      ...Object.entries(this.stats.get(id)?.Params ?? {}),
      ...Object.entries(this.kinds.get(kindOf(id))?.Params ?? {})
    ];
  }

  param(id: StatId, name: string): ParamDomain | undefined {
    return this.params(id).find(([param]) => param === name)?.[1];
  }

  /**
   * A key that is the same for two references exactly when they name the same
   * stat with the same parameter values: `skill:craft{subskill=wood}`.
   */
  key(ref: StatRef): string {
    const params = this.params(ref.Stat)
      .flatMap(([name]) => {
        const value = ref.Params?.[name];
        return value === undefined ? [] : [`${name}=${typeof value === 'string' ? value : JSON.stringify(value)}`];
      });
    return params.length ? `${ref.Stat}{${params.join(',')}}` : ref.Stat;
  }

  /** The label shown to the player, such as `Craft/Wood (Carving)` or `Vow/`. */
  label(ref: StatRef): string {
    const stat = this.stats.get(ref.Stat);
    if (!stat) return ref.Stat;
    const parts = this.params(ref.Stat).map(([name, domain]) => {
      if (domain.Hidden) return '';
      const value = ref.Params?.[name];
      const prefix = domain.Prefix ?? '/';
      const suffix = domain.Suffix ?? '';
      if (value === undefined) return domain.Required ? prefix : '';
      return `${prefix}${this.valueLabel(domain, value)}${suffix}`;
    });
    return `${stat.Label}${parts.join('')}`.trim();
  }

  valueLabel(domain: ParamDomain, value: ParamValue): string {
    if (isChoice(value)) return typeof value.Choose === 'string' ? value.Choose.replace('{}', '*') : '*';
    if (isBinding(value)) return '!';
    if ('Options' in domain) return domain.Options.find(option => option.Id === value)?.Label ?? value;
    if ('Ref' in domain) return (isStatId(value) ? this.stats.get(value) : undefined)?.Label ?? value;
    return value;
  }

  /** Problems with one stat reference, each prefixed with `where`. */
  validate(ref: StatRef, where: string): string[] {
    const problems: string[] = [];
    const stat = this.stats.get(ref.Stat);
    if (!stat) return [`${where}: unknown stat '${ref.Stat}'`];

    const params = new Map(this.params(ref.Stat));
    for (const [name, value] of Object.entries(ref.Params ?? {})) {
      const domain = params.get(name);
      if (!domain) {
        problems.push(`${where}: ${ref.Stat} has no parameter '${name}'`);
        continue;
      }
      problems.push(...this.validateValue(domain, value).map(problem => `${where}: ${ref.Stat} ${name} ${problem}`));
    }
    for (const [name, domain] of params) {
      if (domain.Required && ref.Params?.[name] === undefined) {
        problems.push(`${where}: ${ref.Stat} needs '${name}'`);
      }
    }
    return problems;
  }

  private validateValue(domain: ParamDomain, value: ParamValue): string[] {
    if (isBinding(value)) {
      return this.bindings.has(value.Bind) ? [] : [`binds unknown binding '${value.Bind}'`];
    }
    if (isChoice(value)) {
      if (Array.isArray(value.Choose)) {
        if (!('Open' in domain)) return ['can only restrict choices on a free-text parameter'];
        if (!value.Choose.length || value.Choose.some(item => !item.trim()) || new Set(value.Choose).size !== value.Choose.length) return ['needs distinct nonempty restricted choices'];
      }
      if (typeof value.Choose === 'string') {
        if (!('Open' in domain)) return ['can only use a choice template when it takes free text'];
        if (value.Choose.split('{}').length !== 2) return [`template '${value.Choose}' needs exactly one {}`];
      }
      if (value.Exclude !== undefined) {
        if (!('Open' in domain)) return ['can only exclude choices on a free-text parameter'];
        if (!value.Exclude.length || value.Exclude.some(item => !item.trim()) || new Set(value.Exclude).size !== value.Exclude.length) {
          return ['needs distinct nonempty excluded choices'];
        }
      }
      return [];
    }
    if ('Options' in domain) {
      return domain.Options.some(option => option.Id === value) ? [] : [`has no option '${value}'`];
    }
    if ('Ref' in domain) {
      const target = isStatId(value) ? this.stats.get(value) : undefined;
      if (!target) return [`refers to unknown stat '${value}'`];
      return kindOf(target.Id) === domain.Ref ? [] : [`must refer to a ${domain.Ref}, not '${value}'`];
    }
    return value.trim() ? [] : ['is empty'];
  }

  /** Problems in the catalog itself. */
  check(): string[] {
    const problems: string[] = [];
    for (const stat of this.stats.values()) {
      if (!this.kinds.has(kindOf(stat.Id))) problems.push(`${stat.Id}: unknown kind '${kindOf(stat.Id)}'`);
      for (const [name, domain] of Object.entries(stat.Params ?? {})) {
        if ('Ref' in domain && !this.kinds.has(domain.Ref)) {
          problems.push(`${stat.Id}: parameter '${name}' refers to unknown kind '${domain.Ref}'`);
        }
        if ('Options' in domain) {
          const ids = domain.Options.map(option => option.Id);
          if (new Set(ids).size !== ids.length) problems.push(`${stat.Id}: parameter '${name}' repeats an option id`);
        }
      }
    }
    return problems;
  }
}
