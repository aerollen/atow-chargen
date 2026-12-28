import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges, inject } from '@angular/core';
import { StatDefinition, StatId, StatRef, isResolved, StatSummary } from '../../../rules-engine/catalog';
import { Award, resolveExperience, previewExperience, groupAwardsBySource, toAward } from '../../../rules-engine/experience';
import { EvaluationContext, decideConditions, evaluate } from '../../../rules-engine/evaluate';
import { BirthContext } from '../../../rules-engine/phenotypes';
import { Requirement } from '../../../rules-engine/rules-data';
import { RulesService } from '../../../rules-engine/rules.service';
import { TagId } from '../../../rules-engine/tags/tags';
import { XpLedger, matches } from '../../../rules-engine/xp';
import { disclosure } from '../../../utils/disclosure';
import { requirementsForDisplay } from '../../../utils/reqs/requirements';
import type { StatDirection, WrapUpStatRow } from './wrap-up-stat-row.component';

type ReqType = 'Stat' | 'Sum' | 'And' | 'Or' | 'Not' | 'If' | 'Tag';
type ReqByType<K extends ReqType> = Extract<Requirement, Record<K, unknown>>;
type Opt<R = boolean> = {
  [K in ReqType]?: (req: ReqByType<K>) => R;
};

const REQ_TYPES: readonly ReqType[] = ['Stat', 'Sum', 'Tag', 'And', 'Or', 'Not', 'If'];

function tryMatch<K extends ReqType, R>(
  req: Requirement,
  opt: Opt<R>,
  key: K
): { matched: true; value: R } | { matched: false } {
  const func = opt[key];
  if (func && key in req) {
    return { matched: true, value: func(req as ReqByType<K>) };
  }
  return { matched: false };
}

function matchReqs<R>(req: Requirement, opt: Opt<R>, fallback: R): R {
  for (const key of REQ_TYPES) {
    const result = tryMatch(req, opt, key);
    if (result.matched) {
      return result.value;
    }
  }
  return fallback;
}

function anyReqMatches(
  req: Requirement,
  leafOpt: Opt<boolean>,
  ifOpt?: (req: ReqByType<'If'>) => boolean
): boolean {
  const check = (node: Requirement): boolean =>
    matchReqs(
      node,
      {
        ...leafOpt,
        And: (r) => r.And.some(check),
        Or: (r) => r.Or.some(check),
        Not: (r) => check(r.Not),
        If: ifOpt ?? ((r) => r.Then.some(check) || (r.Else?.some(check) ?? false)),
      },
      false
    );

  return check(req);
}

function hasStatKind(req: Requirement, kind: string): boolean {
  return anyReqMatches(req, {
    Stat: (r) => ciEquals(r.Stat.split(':')[0], kind),
    Sum: (r) => r.Sum.some((s) => ciEquals(s.Stat.split(':')[0], kind)),
  });
}

function hasStat(req: Requirement, statId: StatId): boolean {
  return anyReqMatches(req, {
    Stat: (r) => r.Stat === statId,
    Sum: (r) => r.Sum.some((s) => s.Stat === statId),
  });
}

export interface SourcedRequirement {
  requirement: Requirement;
  source: string;
}

export interface SourcedAward extends Award {
  source: string;
}

interface Summary extends StatSummary, Pick<WrapUpStatRow, 'reqs'> {
  exps: SourcedAward[];
  decreaseXp: number;
  undoXp?: number;
}

interface AttributeSummary extends Summary {
  effectiveLevel: number;
  modifier: number;
  modifierSource: string;
  effectiveMax: number;
  problems: string[];
  attribute: StatDefinition;
  maxLevel: number;
}

interface ReversibleSummary extends Summary {
  undoXp: number;
}

interface TraitSummary extends ReversibleSummary {
  trait: StatDefinition;
}

type Row<T extends Summary> = Omit<T, `can${Capitalize<StatDirection>}`> & WrapUpStatRow;

const requirements: string = 'Requirements';
const optimization: string = 'Optimization';

@Component({
  selector: 'app-wrap-up-step',
  styleUrl: './wrap-up-step.component.scss',
  templateUrl: './wrap-up-step.component.html',
  standalone: false
})
/* So this isn't exactly a life stage its more wraping up details about the character to be ready to commit to a game */
export class WrapUpStepComponent implements OnChanges {
  readonly naturalAptitude = {
    ...disclosure(false),
    choice: { Stat: 'trait:natural-aptitude', Params: { skill: { Choose: true } } } satisfies StatRef,

    purchase: (ref: StatRef) => {
      const skill = ref.Params?.['skill'];
      if (ref.Stat !== 'trait:natural-aptitude' || typeof skill !== 'string' || !skill.startsWith('skill:')) return;
      const domain = this.rules.catalog.param(skill as StatId, 'subskill');
      const subskill = ref.Params?.['subskill'];
      if (domain?.Required && (typeof subskill !== 'string' || !subskill.trim())) return;
      if (typeof subskill === 'string' && this.rules.catalog.validate({ Stat: skill as StatId, Params: { subskill } }, 'Skill').length) return;
      if (this.rules.catalog.validate(ref, 'Natural Aptitude').length || this.effectiveLedger.xp(ref) > 0) return;
      const count = this.effectiveLedger.all.filter(({ Ref }) => Ref.Stat === 'trait:natural-aptitude' && (this.effectiveLedger.level(Ref) ?? 0) > 0).length;
      if (count >= this.effectiveLedger.attributeState('attribute:intelligence').effective) return;
      const level = this.rules.catalog.validLevels(ref)?.filter(value => value > 0).sort((a, b) => a - b)[0];
      if (!level) return;
      this.adjustments.apply(ref, level * 100, 'Wrap-up adjustment');
    },
  };

  readonly sections = [
    this.section('Attribute', () => this.AttributeSummaries),
    this.section('Skill', () => this.SkillSummaries),
    this.section('Trait', () => this.TraitSummaries),
  ];

  private section(
    kind: 'Attribute' | 'Skill' | 'Trait',
    summaries: () => readonly Row<Summary>[],
  ) {
    return {
      ...disclosure(true),
      kind,
      id: `wrapup-${kind.toLowerCase()}s`,

      get items() { return summaries(); },
    };
  }

  @Input({ required: true }) Reqs!: SourcedRequirement[];
  @Input({ required: true }) BaseAwards!: SourcedAward[];
  @Input() Adjustments: SourcedAward[] = [];
  @Input({ required: true }) XpPool!: number;
  @Input() Birth?: BirthContext;
  @Input() Tags: readonly TagId[] = [];

  @Output() xpPoolChange = new EventEmitter<number>();
  @Output() adjustmentsChange = new EventEmitter<SourcedAward[]>();

  private readonly adjustments = this.createAdjustments();

  private createAdjustments() {
    const pending: SourcedAward[] = [];

    const normalized = () => {
      const awards = [...this.Adjustments, ...pending];
      const isOpposing = (award: SourcedAward) => award.source === 'Wrap-up adjustment' || ciEquals(award.source, optimization);
      const opposing = awards.filter(isOpposing);
      const net = groupAwardsBySource(this.rules.catalog, opposing.map(award => ({ ...award, source: 'Wrap-up adjustment' })))
        .filter(award => award.Quantity !== 0)
        .map(award => ({ ...award, source: award.Quantity < 0 ? optimization : 'Wrap-up adjustment' }));
      return groupAwardsBySource(this.rules.catalog, [
        ...awards.filter(award => !isOpposing(award)),
        ...net
      ]);
    };

    const add = (...awards: SourcedAward[]) => {
      if (!awards.length) return;
      pending.push(...awards);
      this.xpPoolChange.emit(this.remainingXpPool);
      this.adjustmentsChange.emit(normalized());
    };

    return {
      get awards() { return normalized(); },

      reset() { pending.length = 0; },

      purchasedXp: (key: string) => normalized()
        .filter(award => this.rules.catalog.key(award) === key && award.source === 'Wrap-up adjustment')
        .reduce((sum, award) => sum + award.Quantity, 0),

      apply: (ref: StatRef, quantity: number, source: string) => {
        const { award, cost } = this.previewChange(ref, quantity);
        if (!award || !quantity || cost > this.remainingXpPool) return;
        add({ ...award, source });
      },

      add,
    };
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['BaseAwards'] || changes['Adjustments'] || changes['Birth']) this.adjustments.reset();
  }

  private get effectiveState() {
    return resolveExperience(this.rules.catalog, this.rawSourcedAwards, this.Birth);
  }

  private get effectiveLedger(): XpLedger { return this.effectiveState.ledger; }
  private get effectiveAwards(): Award[] { return this.effectiveState.awards; }
  private get sourcedAwards(): SourcedAward[] { return groupAwardsBySource(this.rules.catalog, this.effectiveState.awards).sort(compareSources); }
  private get rawSourcedAwards(): SourcedAward[] {
    return [...this.BaseAwards, ...this.adjustments.awards];
  }

  /** Price and validate a proposed XP change against the same resulting ledger. */
  private previewChange(ref: StatRef, quantity: number) {
    const catalog = this.rules.catalog;
    const award = Number.isFinite(quantity) ? toAward(catalog, ref, quantity) : undefined;
    const preview = award && previewExperience(catalog, this.rawSourcedAwards, award, this.Birth);
    const after = preview?.state.ledger;

    const preservesRequirements = () => {
      if (!after) return false;
      const before = this.evalContext;
      const context = { ...before, stats: { catalog, totals: after.totals, level: (stat: StatRef) => after.level(stat) } };
      return this.Reqs.every(({ requirement }) => evaluate(requirement, before) !== true || evaluate(requirement, context) === true);
    };

    return {
      award,
      cost: preview?.poolCost ?? Infinity,
      preservesRequirements,

      canOptimize(before: XpLedger) {
        return !!after && preservesRequirements() && before.all.every(({ Ref }) => {
          const level = before.level(Ref);
          return level === undefined || level <= 0 && Ref.Stat.startsWith('trait:') || (after.level(Ref) ?? -1) >= level;
        });
      },

      canUndoTrait(before: XpLedger) {
        const key = catalog.key(ref);
        return !!after && before.all.every(({ Ref }) => catalog.key(Ref) === key ||
          (after.level(Ref) ?? -Infinity) >= (before.level(Ref) ?? -Infinity)) && preservesRequirements();
      },
    };
  }

  get remainingXpPool(): number {
    const committed = resolveExperience(this.rules.catalog, [...this.BaseAwards, ...this.Adjustments], this.Birth);
    return this.XpPool - (this.effectiveLedger.total - committed.ledger.total);
  }

  private readonly rules = inject(RulesService);

  private get evalContext(): EvaluationContext {
    return {
      registry: this.rules.tags,
      tags: this.Tags,
      known: 'all',
      stats: {
        catalog: this.rules.catalog,
        totals: this.effectiveLedger.totals,
        level: ref => this.effectiveLedger.level(ref),
      },
    };
  }

  private get Attributes(): StatDefinition[] {
    return this.rules.catalog.statsOfKind('attribute');
  }

  private get ReqsForDisplay(): SourcedRequirement[] {
    const flatten = (entry: SourcedRequirement): SourcedRequirement[] =>
      'And' in entry.requirement
        ? entry.requirement.And.flatMap(requirement => flatten({ requirement, source: entry.source }))
        : [entry];
    const sourced = this.Reqs.flatMap(entry =>
      flatten('requirement' in entry ? entry : { requirement: entry, source: '' })
    );
    const displayed = requirementsForDisplay(this.rules.catalog, sourced.map(entry => entry.requirement));
    return displayed.map(requirement => ({
      requirement,
      source: sourced.find(entry => JSON.stringify(entry.requirement) === JSON.stringify(requirement))?.source ?? ''
    })).sort(compareSources);
  }

  private requirementsFor(kind: 'Attribute' | 'Skill' | 'Trait') {
    const context = this.evalContext;
    return this.ReqsForDisplay
      .filter(({ requirement }) => hasStatKind(requirement, kind))
      .map(({ requirement: req, source }) => {
        const active = decideConditions(req, context);
        return {
          active,
          status: { req, source, met: evaluate(req, context) === true },

          appliesTo(ref: StatRef) {
            return kind === 'Attribute' ? hasStat(req, ref.Stat) : requirementMatches(active, ref);
          },
        };
      });
  }

  get AttExps(): Award[] {
    return this.effectiveAwards.filter((exp): exp is Award => ciEquals(exp.Stat.split(':')[0], 'Attribute'));
  }

  get TraitExps(): SourcedAward[] {
    return this.sourcedAwards.filter((exp): exp is SourcedAward => ciEquals(exp.Stat.split(':')[0], 'Trait'));
  }

  /** Undo a purchase first; otherwise refund only excess XP that preserves levels and requirements. */
  private refundableXp(ledger: XpLedger, ref: StatRef, undoXp: number, minimumMet: boolean) {
    const excessXp = ledger.excessXp(ref);
    return {
      excessXp,
      undoXp,
      decreaseXp: undoXp > 0 ? undoXp : excessXp,
      canDecrease: undoXp > 0 || minimumMet && excessXp > 0 && this.previewChange(ref, -excessXp).canOptimize(ledger),
    };
  }

  get TraitSummaries(): Row<TraitSummary>[] {
    const catalog = this.rules.catalog;
    const ledger = this.effectiveLedger;
    const requirements = this.requirementsFor('Trait');
    const refs = new Map(ledger.all.filter(({ Ref }) => Ref.Stat.startsWith('trait:')).map(({ Ref }) => [catalog.key(Ref), Ref]));
    for (const ref of [...ledger.phenotype.bonusTraits, ...this.adjustments.awards.filter(award => award.Stat.startsWith('trait:'))]) refs.set(catalog.key(ref), ref);
    for (const { active } of requirements) {
      collectRefs(active, 'trait:', refs, catalog);
    }
    return [...refs.values()].flatMap(ref => {
      const trait = catalog.stat(ref.Stat);
      if (!trait) return [];
      const relevant = requirements.filter(entry => entry.appliesTo(ref));
      const totalXp = ledger.xp(ref);
      const phenotypeGrant = ledger.phenotype.bonusTraits.some(bonus => catalog.key(bonus) === catalog.key(ref));
      const adjusted = this.adjustments.awards.some(award => catalog.key(award) === catalog.key(ref));
      if (!totalXp && !relevant.length && !phenotypeGrant && !adjusted && (!catalog.validLevels(ref)?.includes(0) ||
        !this.rawSourcedAwards.some(award => catalog.key(award) === catalog.key(ref)))) return [];
      const baseline = Math.min(0, ...(catalog.validLevels(ref) ?? []));
      const requested = Math.max(baseline, ...requirements.map(({ active }) => minimumLevel(active, ref, baseline)));
      const minLevel = catalog.levelAtLeast(ref, requested) ?? Infinity;
      const level = ledger.level(ref) ?? 0;
      const increaseTarget = catalog.levelAtLeast(ref, Math.max(minLevel, level + 1)) ?? Infinity;
      const increaseXp = (catalog.xpAtLevel(ref, increaseTarget) ?? Infinity) - totalXp;
      const increase = this.previewChange(ref, increaseXp);
      const increaseCost = increase.cost;
      let increaseDisabledReason: string | undefined;
      if (!Number.isFinite(increaseTarget)) {
        increaseDisabledReason = Number.isFinite(minLevel) ? 'Maximum level' : 'Required level is unavailable';
      } else if (!Number.isFinite(increaseCost) || increaseXp <= 0) {
        increaseDisabledReason = 'No available increase';
      } else if (!increase.preservesRequirements()) {
        increaseDisabledReason = 'Would break a satisfied requirement';
      } else if (increaseCost > this.remainingXpPool) {
        increaseDisabledReason = `Insufficient EXP: requires ${increaseCost} EXP`;
      }
      const key = catalog.key(ref);
      const purchasedXp = this.adjustments.purchasedXp(key);
      const previousLevels = (catalog.validLevels(ref) ?? []).filter(value => value < level);
      if (level > 0) previousLevels.push(0);
      const previousLevel = previousLevels.length ? Math.max(...previousLevels) : 0;
      const undoTarget = totalXp === 0 && level === 0 && purchasedXp > 0
        ? -purchasedXp : Math.max(totalXp - purchasedXp, catalog.xpAtLevel(ref, previousLevel) ?? 0);
      const undoXp = purchasedXp > 0 && this.previewChange(ref, undoTarget - totalXp).canUndoTrait(ledger)
        ? totalXp - undoTarget : 0;
      return [this.statRow(() => this.TraitSummaries, {
        ...catalog.instance(ref), trait,
        ...this.refundableXp(ledger, ref, undoXp, level >= minLevel || totalXp < 0 && minLevel === 0),
        reqs: relevant.map(entry => entry.status),
        exps: this.sourcedAwards.filter(award => catalog.key(award) === catalog.key(ref)),
        totalXp, level, minLevel, increaseXp, increaseCost, increaseTarget,
        canIncrease: increaseDisabledReason === undefined,
      }, {
        increaseReason: increaseDisabledReason,
        unit: 'EXP',
      })];
    });
  }

  get AttributeSummaries(): Row<AttributeSummary>[] {
    const ledger = this.effectiveLedger;
    const attReqs = this.requirementsFor('Attribute');
    const attExps = this.sourcedAwards.filter((exp): exp is SourcedAward => ciEquals(exp.Stat.split(':')[0], 'Attribute'));
    const pool = this.remainingXpPool;

    return this.Attributes.map((attribute) => {
      const ref: StatRef = { Stat: attribute.Id };
      const reqs = attReqs.filter(entry => entry.appliesTo(ref)).map(entry => entry.status);
      const exps = attExps.filter(exp => exp.Stat === attribute.Id);
      const totalXp = ledger.xp(ref);
      const state = ledger.attributeState(attribute.Id);
      const level = state.purchased;
      const maxLevel = state.purchasedMax;
      const excessXp = ledger.excessXp(ref);

      const reqMin = attReqs.reduce(
        (max, { active }) => Math.max(max, requiredMinLevel(active, attribute.Id)),
        0
      );
      const baseXp = this.BaseAwards
        .filter((award) => award.Stat === attribute.Id)
        .reduce((total, award) => total + award.Quantity, 0);
      const baseLevel = this.rules.catalog.level(attribute.Id, baseXp) ?? 0;
      const minLevel = Math.max(state.purchasedMin, Math.min(baseLevel, maxLevel), reqMin - state.modifier);

      const increaseTarget = Math.max(minLevel, level + 1);
      const increaseXp = increaseTarget * 100 - totalXp;
      const increaseCost = this.previewChange(ref, increaseXp).cost;
      const canIncrease = increaseTarget <= maxLevel && increaseXp > 0 && pool >= increaseCost;

      // Only optimize excess XP once the minimum is met, or lower full levels above it.
      const decreaseXp = excessXp > 0 ? excessXp : 100;
      const correction = level > maxLevel;
      const canDecrease = correction || level >= minLevel && (excessXp > 0 || level > minLevel) && this.previewChange(ref, -decreaseXp).preservesRequirements();

      return this.statRow(() => this.AttributeSummaries, {
        ...this.rules.catalog.instance(ref), label: attribute.Label, increaseTarget, increaseXp, increaseCost, decreaseXp,
        effectiveLevel: state.effective, modifier: state.modifier, modifierSource: state.source, effectiveMax: state.effectiveMax, problems: state.problems,
        attribute,
        reqs,
        exps,
        totalXp,
        level,
        minLevel,
        maxLevel,
        excessXp,
        canIncrease,
        canDecrease,
      }, {
        level: `Level ${state.effective} / ${state.effectiveMax}`,
        increaseReason: level >= maxLevel ? 'Maximum level' : undefined,
        minimumAction: 'Raise to Minimum',
      });
    });
  }

  /** Bind both actions to the live stat instance, never the displayed XP snapshot. */
  private statRow<T extends Summary>(
    rows: () => readonly Row<T>[],
    item: T,
    display: {
      level?: string;
      increaseReason?: string;
      minimumAction?: 'Raise to Minimum' | 'Match Requirements';
      unit?: 'XP' | 'EXP';
    },
  ): Row<T> {
    const { canIncrease, canDecrease, ...summary } = item;
    const action = (key: StatDirection, enabled: boolean, title: string, apply: (row: Row<T>) => void) => ({
      enabled,
      title,
      run: () => {
        const current = rows().find(row => row.key === item.key);
        if (current?.[key].enabled) apply(current);
      },
    });
    const increaseAction = item.level < item.minLevel
      ? display.minimumAction ?? 'Match Requirements' : 'Increase Level';
    const increaseTitle = display.increaseReason ?? (Number.isFinite(item.increaseCost)
      ? `${increaseAction} (+${item.increaseCost} ${display.unit ?? 'XP'})` : 'No available increase');
    const decreaseTitle = (item.undoXp ?? 0) > 0 ? `Undo increase (+${item.undoXp} EXP refund)`
      : item.excessXp > 0 ? `Optimize +${item.excessXp} XP`
      : item.decreaseXp > 0 ? `Decrease Level (-${item.decreaseXp} XP)` : 'No excess XP';
    return {
      ...summary,
      levelText: `${display.level ?? 'Level ' + item.level} (${item.totalXp} EXP)`,
      increase: action('increase', canIncrease, increaseTitle, current => {
        const source = current.level < current.minLevel ? requirements : 'Wrap-up adjustment';
        this.adjustments.apply(current.ref, current.increaseXp, source);
      }),

      decrease: action('decrease', canDecrease, decreaseTitle, current => {
        const source = (current.undoXp ?? 0) > 0 ? 'Wrap-up adjustment' : optimization;
        this.adjustments.apply(current.ref, -current.decreaseXp, source);
      }),
    };
  }

  get SkillSummaries(): Row<ReversibleSummary>[] {
    const ledger = this.effectiveLedger;
    const catalog = this.rules.catalog;
    const requirements = this.requirementsFor('Skill');
    const refs = new Map(ledger.all.filter(entry => entry.Ref.Stat.startsWith('skill:'))
      .map(entry => [catalog.key(entry.Ref), entry.Ref]));
    for (const entry of requirements) {
      const collect = (req: Requirement): void => {
        if ('Stat' in req && req.Stat.startsWith('skill:') && isResolved(req)) refs.set(catalog.key(req), req);
        if ('And' in req) req.And.forEach(collect);
      };
      collect(entry.active);
    }
    return [...refs].flatMap(([key, ref]) => {
      const floor = (req: Requirement): number => {
        if ('Stat' in req) return matches(req, ref) ? requiredMinLevel(req, ref.Stat) : -1;
        if ('And' in req) return Math.max(-1, ...req.And.map(floor));
        if ('Or' in req && (req.Count ?? 1) === 1) return Math.min(...req.Or.map(floor));
        return -1;
      };
      const reqs = requirements.filter(entry => entry.appliesTo(ref)).map(entry => entry.status);
      const totalXp = ledger.xp(ref);
      if (totalXp === 0 && reqs.length === 0) return [];
      const level = ledger.level(ref) ?? -1;
      const minLevel = Math.max(-1, ...requirements.map(entry => floor(entry.active)));
      const thresholds = ledger.skillThresholds(ref.Stat);
      const target = level < minLevel ? minLevel : level + 1;
      const increaseXp = (thresholds[target] ?? Infinity) - totalXp;
      const increaseCost = this.previewChange(ref, increaseXp).cost;
      const exps = this.sourcedAwards.filter(award => catalog.key(award) === key);
      const purchasedXp = this.adjustments.purchasedXp(key);
      // Reconstruct one increase, retaining any partial progress that preceded wrap-up.
      const undoTarget = Math.max(totalXp - purchasedXp, thresholds[level - 1] ?? 0);
      const undoXp = purchasedXp > 0 && this.previewChange(ref, undoTarget - totalXp).preservesRequirements()
        ? totalXp - undoTarget : 0;
      const atMaximum = level >= thresholds.length - 1;
      return [this.statRow(() => this.SkillSummaries, {
        ...catalog.instance(ref), reqs,
        ...this.refundableXp(ledger, ref, undoXp, level >= minLevel),
        exps, totalXp, level, minLevel, increaseCost, increaseXp, increaseTarget: target,
        canIncrease: !atMaximum && increaseCost > 0 && increaseCost <= this.remainingXpPool,
      }, {
        level: level === -1 ? 'Untrained' : undefined,
        increaseReason: atMaximum ? 'Maximum level' : undefined,
      })];
    }).sort((a, b) => a.label.localeCompare(b.label));
  }

  readonly attributeMinimums = this.createAttributeMinimums();

  private createAttributeMinimums() {
    const unmet = () => this.AttributeSummaries.filter(item => item.level < item.minLevel);
    const available = () => this.remainingXpPool;

    return {
      /** XP needed to meet all Attribute requirements. */
      get cost() {
        return unmet().reduce((total, item) => total + Math.max(0, item.minLevel * 100 - item.totalXp), 0);
      },

      get canFix() {
        const pool = available();
        return unmet().some(item => pool >= (item.level < 1 ? 100 - item.totalXp : 100 - item.excessXp));
      },

      /** Raise Attributes by as many full levels as the XP pool allows. */
      fix: () => {
        let pool = available();
        const awards: SourcedAward[] = [];
        for (const item of unmet()) {
          if (pool <= 0) break;
          const needed = Math.min(item.minLevel, item.maxLevel) * 100 - item.totalXp;
          const quantity = pool >= needed
            ? needed
            : Math.floor((pool + item.excessXp) / 100) * 100 - item.excessXp;
          if (quantity <= 0) continue;

          const award = toAward(this.rules.catalog, { Stat: item.attribute.Id }, quantity)!;
          awards.push({ ...award, source: requirements });
          pool -= quantity;
        }

        this.adjustments.add(...awards);
      },
    };
  }
}

function ciEquals(a: string, b: string): boolean {
  return typeof a === 'string' && typeof b === 'string'
    ? a.localeCompare(b, undefined, { sensitivity: 'accent' }) === 0
    : a === b;
}

/** Stable sort: defaults, numeric life stages, then later non-stage sources. */
function compareSources(a: { source: string }, b: { source: string }): number {
  const rank = (source: string): number => {
    if (/^character defaults$/i.test(source ?? '')) return -1;
    const stage = /\bstage\s+(\d+)\b/i.exec(source ?? '');
    return stage ? Number(stage[1]) : Infinity;
  };
  const left = rank(a.source);
  const right = rank(b.source);
  return left === right ? 0 : left < right ? -1 : 1;
}

function requiredMinLevel(req: Requirement, statId: StatId): number {
  if ('Stat' in req && req.Stat === statId && 'Level' in req) {
    if (req.Op === '>=' || req.Op === '=') return req.Level;
    if (req.Op === '>') return req.Level + 1;
    return 0;
  }

  if ('And' in req) {
    return req.And.reduce((max, child) => Math.max(max, requiredMinLevel(child, statId)), 0);
  }

  // Only enforce an Or floor if ALL branches (when Count = 1) require at least some level of this stat
  if ('Or' in req && (req.Count ?? 1) === 1 && req.Or.length > 0) {
    return req.Or.reduce((min, child) => Math.min(min, requiredMinLevel(child, statId)), Infinity);
  }

  return 0;
}

/** Match a requirement to a full instance rather than just its stat id. */
function requirementMatches(req: Requirement, ref: StatRef): boolean {
  if ('Stat' in req) return matches(req, ref);
  if ('Sum' in req) return ref.Stat.startsWith('trait:') && req.Sum.some(value => matches(value, ref));
  if ('And' in req) return req.And.some(child => requirementMatches(child, ref));
  if ('Or' in req) return req.Or.some(child => requirementMatches(child, ref));
  if ('Not' in req) return ref.Stat.startsWith('trait:') && requirementMatches(req.Not, ref);
  return false;
}

function minimumLevel(req: Requirement, ref: StatRef, fallback = 0): number {
  if ('Stat' in req && matches(req, ref) && 'Level' in req) {
    if (req.Op === '>=' || req.Op === '=') return req.Level;
    if (req.Op === '>') return req.Level + 1;
  }
  if ('And' in req) return Math.max(fallback, ...req.And.map(child => minimumLevel(child, ref, fallback)));
  if ('Or' in req && (req.Count ?? 1) === 1 && req.Or.length) return Math.min(...req.Or.map(child => minimumLevel(child, ref, fallback)));
  return fallback;
}

function collectRefs(req: Requirement, kind: string, refs: Map<string, StatRef>, catalog: RulesService['catalog']): void {
  if ('Stat' in req && req.Stat.startsWith(kind) && isResolved(req)) refs.set(catalog.key(req), req);
  if ('And' in req) req.And.forEach(child => collectRefs(child, kind, refs, catalog));
  if ('Or' in req) req.Or.forEach(child => collectRefs(child, kind, refs, catalog));
}
