import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges, inject } from '@angular/core';
import { StatDefinition, StatId, StatRef, isResolved } from '../../../rules-engine/catalog';
import { Award } from '../../../rules-engine/experience';
import { EvaluationContext, decideConditions, evaluate } from '../../../rules-engine/evaluate';
import { Requirement } from '../../../rules-engine/rules-data';
import { RulesService } from '../../../rules-engine/rules.service';
import { TagId } from '../../../rules-engine/tags/tags';
import { XpLedger, matches } from '../../../rules-engine/xp';
import { requirementsForDisplay } from '../../../utils/reqs/requirements';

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

export interface AttributeReqStatus {
  req: Requirement;
  source: string;
  met: boolean;
}

export interface SourcedRequirement {
  requirement: Requirement;
  source: string;
}

export interface SourcedAward extends Award {
  source: string;
}

export interface AttributeSummary {
  attribute: StatDefinition;
  reqs: AttributeReqStatus[];
  exps: SourcedAward[];
  totalXp: number;
  level: number;
  minLevel: number;
  maxLevel: number;
  excessXp: number;
  canIncrease: boolean;
  canDecrease: boolean;
}

export interface TraitSummary {
  trait: StatDefinition;
  reqs: AttributeReqStatus[];
  exps: SourcedAward[];
  totalXp: number;
  level: number;
  minLevel: number;
  excessXp: number;
  canIncrease: boolean;
  canDecrease: boolean;
}

export interface SkillSummary {
  ref: StatRef;
  key: string;
  label: string;
  reqs: AttributeReqStatus[];
  exps: SourcedAward[];
  totalXp: number;
  level: number;
  minLevel: number;
  excessXp: number;
  increaseCost: number;
  canIncrease: boolean;
  canDecrease: boolean;
}

@Component({
  selector: 'app-wrap-up-step',
  styleUrl: './wrap-up-step.component.scss',
  templateUrl: './wrap-up-step.component.html',
  standalone: false
})
/* So this isn't exactly a life stage its more wraping up details about the character to be ready to commit to a game */
export class WrapUpStepComponent {
  readonly collapsedSections = new Set<string>();
  readonly collapsedRows = new Set<string>();

  toggleSection(key: string): void {
    this.toggleCollapsed(this.collapsedSections, key);
  }

  toggleRow(key: string): void {
    this.toggleCollapsed(this.collapsedRows, key);
  }

  private toggleCollapsed(set: Set<string>, key: string): void {
    if (set.has(key)) set.delete(key);
    else set.add(key);
  }

  labelParts(label: string): string[] {
    return label.match(/[^/]+\/?|\//g) ?? [label];
  }
  @Input({ required: true }) Reqs!: SourcedRequirement[];
  @Input({ required: true }) BaseAwards!: SourcedAward[];
  @Input() Adjustments: SourcedAward[] = [];
  @Input({ required: true }) XpPool!: number;
  @Input() Tags: readonly TagId[] = [];

  @Output() xpPoolChange = new EventEmitter<number>();
  @Output() adjustmentsChange = new EventEmitter<SourcedAward[]>();

  /** Net XP added or reclaimed during wrap-up per attribute. */
  private pendingAdjustments = new Map<StatId, number>();
  private optimizationAdjustments = new Map<StatId, number>();
  private requirementAdjustments = new Map<StatId, number>();
  private skillAdjustments: SourcedAward[] = [];

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['BaseAwards'] || changes['Adjustments']) {
      this.pendingAdjustments.clear();
      this.skillAdjustments = [];
      this.optimizationAdjustments.clear();
      this.requirementAdjustments.clear();
    }
  }

  /** Effective ledger combining committed awards with pending click changes. */
  private get effectiveLedger(): XpLedger {
    const ledger = new XpLedger(this.rules.catalog);
    for (const award of this.effectiveAwards) {
      ledger.add(award, award.Quantity);
    }
    return ledger;
  }

  private get effectiveAwards(): Award[] {
    const awards = this.BaseAwards.map(award => {
      const { source: _source, ...base } = award as SourcedAward;
      return base;
    });
    awards.push(...this.Adjustments);
    awards.push(...this.skillAdjustments);
    for (const [statId, delta] of this.pendingAdjustments) {
      if (delta !== 0) awards.push({ Stat: statId, Quantity: delta });
    }
    return awards;
  }

  private get sourcedAwards(): SourcedAward[] {
    const optimization = [...this.optimizationAdjustments.entries()]
      .filter(([, quantity]) => quantity !== 0)
      .map(([Stat, Quantity]) => ({ Stat, Quantity, source: 'optimization' }));
    const optimizationByStat = new Map(this.optimizationAdjustments);
    return [
      ...this.BaseAwards,
      ...this.Adjustments,
      ...this.skillAdjustments,
      ...[...this.pendingAdjustments.entries()]
        .map(([Stat, Quantity]) => ({
          Stat,
          Quantity: Quantity - (optimizationByStat.get(Stat) ?? 0) - (this.requirementAdjustments.get(Stat) ?? 0),
          source: 'Wrap-up adjustment'
        }))
        .filter(({ Quantity }) => Quantity !== 0),
      ...[...this.requirementAdjustments.entries()]
        .filter(([, Quantity]) => Quantity !== 0)
        .map(([Stat, Quantity]) => ({ Stat, Quantity, source: 'requirements' })),
      ...optimization
    ].sort(compareSources);
  }

  get remainingXpPool(): number {
    let spent = 0;
    for (const delta of this.pendingAdjustments.values()) {
      spent += delta;
    }
    return this.XpPool - spent - this.skillAdjustments.reduce((sum, award) => sum + award.Quantity, 0);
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
      },
    };
  }

  private get Attributes(): StatDefinition[] {
    return this.rules.catalog.statsOfKind('attribute');
  }

  /*private get Skills(): StatDefinition[] {
    return this.rules.catalog.statsOfKind('skill');
  }*/

  private get Traits(): StatDefinition[] {
    return this.rules.catalog.statsOfKind('trait');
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

  readonly isAttReq = (req: Requirement): boolean => hasStatKind(req, 'Attribute');
  readonly isSkillReq = (req: Requirement): boolean => hasStatKind(req, 'Skill');
  readonly isTraitReq = (req: Requirement): boolean => hasStatKind(req, 'Trait');

  get AttReqs(): SourcedRequirement[] {
    return this.ReqsForDisplay.filter(entry => this.isAttReq(entry.requirement));
  }

  /*get SkillReqs(): Requirement[] {
    return this.ReqsForDisplay.filter(this.isSkillReq);
  }*/

  get TraitReqs(): SourcedRequirement[] {
    return this.ReqsForDisplay.filter(entry => this.isTraitReq(entry.requirement));
  }

  get AttExps(): Award[] {
    return this.effectiveAwards.filter((exp): exp is Award => ciEquals(exp.Stat.split(':')[0], 'Attribute'));
  }

  /*get SkillExps(): Award[] {
    return this.effectiveAwards.filter((exp): exp is Award => ciEquals(exp.Stat.split(':')[0], 'Skill'));
  }*/

  get TraitExps(): SourcedAward[] {
    return this.sourcedAwards.filter((exp): exp is SourcedAward => ciEquals(exp.Stat.split(':')[0], 'Trait'));
  }

  get TraitSummaries(): TraitSummary[] {
    const ledger = this.effectiveLedger;
    const traitReqs = this.TraitReqs;
    const traitExps = this.TraitExps;
    return this.Traits.filter(trait => ledger.xp({ Stat: trait.Id }) !== 0).map(trait => {
      const ref: StatRef = { Stat: trait.Id };
      const reqs = traitReqs
        .filter(entry => hasStat(entry.requirement, trait.Id))
        .map(entry => ({
          req: entry.requirement,
          source: entry.source,
          met: evaluate(entry.requirement, this.evalContext) === true,
        }));
      const expsBySource = new Map<string, SourcedAward>();
      for (const exp of traitExps) {
        if (exp.Stat !== trait.Id) continue;
        const existing = expsBySource.get(exp.source);
        expsBySource.set(exp.source, existing
          ? { ...existing, Quantity: existing.Quantity + exp.Quantity }
          : { ...exp });
      }
      return {
        trait,
        reqs,
        exps: [...expsBySource.values()].filter(exp => exp.Quantity !== 0),
        totalXp: ledger.xp(ref),
        level: ledger.level(ref) ?? 0,
        minLevel: traitReqs
          .filter(entry => hasStat(entry.requirement, trait.Id))
          .reduce((max, entry) => Math.max(max, requiredMinLevel(entry.requirement, trait.Id)), 0),
        excessXp: ledger.excessXp(ref),
        canIncrease: false,
        canDecrease: false,
      };
    }).map(item => ({
      ...item,
      canIncrease: item.level < item.minLevel && this.remainingXpPool >= item.minLevel * 100 - item.totalXp,
      canDecrease: item.level >= item.minLevel && item.excessXp > 0,
    }));
  }

  get AttributeSummaries(): AttributeSummary[] {
    const ledger = this.effectiveLedger;
    const context = this.evalContext;
    const attReqs = this.AttReqs;
    const attExps = this.sourcedAwards.filter((exp): exp is SourcedAward => ciEquals(exp.Stat.split(':')[0], 'Attribute'));
    const pool = this.remainingXpPool;

    // Resolve If branches once so only active requirements set minimum floors
    const activeReqs = attReqs.map((entry) => decideConditions(entry.requirement, context));

    return this.Attributes.map((attribute) => {
      const ref: StatRef = { Stat: attribute.Id };
      const reqs = attReqs
        .filter((entry) => hasStat(entry.requirement, attribute.Id))
        .map((entry) => ({
          req: entry.requirement,
          source: entry.source,
          met: evaluate(entry.requirement, context) === true,
        }));

      const expsBySource = new Map<string, SourcedAward>();
      for (const exp of attExps) {
        if (exp.Stat !== attribute.Id) continue;
        const existing = expsBySource.get(exp.source);
        expsBySource.set(exp.source, existing
          ? { ...existing, Quantity: existing.Quantity + exp.Quantity }
          : { ...exp });
      }
      const exps = [...expsBySource.values()].filter(exp => exp.Quantity !== 0);
      const totalXp = ledger.xp(ref);
      const level = ledger.level(ref) ?? 0;
      const maxLevel = ledger.maxAttributeLevel(attribute.Id);
      const excessXp = ledger.excessXp(ref);

      const reqMin = activeReqs.reduce(
        (max, req) => Math.max(max, requiredMinLevel(req, attribute.Id)),
        0
      );
      const baseXp = this.BaseAwards
        .filter((award) => award.Stat === attribute.Id)
        .reduce((total, award) => total + award.Quantity, 0);
      const baseLevel = this.rules.catalog.level(attribute.Id, baseXp) ?? 0;
      const minLevel = Math.max(1, baseLevel, reqMin);

      const costToNextLevel = level < 1 ? 100 - totalXp : 100 - excessXp;
      const costToMinimum = level < minLevel ? minLevel * 100 - totalXp : costToNextLevel;
      const canIncrease = level < maxLevel && pool >= costToMinimum;

      // Only optimize excess XP once the minimum is met, or lower full levels above it.
      const canDecrease = level >= minLevel && (excessXp > 0 || level > minLevel);

      return {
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
      };
    });
  }

  increaseAttribute(item: AttributeSummary): void {
    if (!item.canIncrease) return;
    const cost = item.level < item.minLevel
      ? item.minLevel * 100 - item.totalXp
      : item.level < 1 ? 100 - item.totalXp : 100 - item.excessXp;
    const currentDelta = this.pendingAdjustments.get(item.attribute.Id) ?? 0;
    this.pendingAdjustments.set(item.attribute.Id, currentDelta + cost);
    if (item.level < item.minLevel) {
      const currentRequirement = this.requirementAdjustments.get(item.attribute.Id) ?? 0;
      this.requirementAdjustments.set(item.attribute.Id, currentRequirement + cost);
    }
    this.emitChanges();
  }

  decreaseAttribute(item: AttributeSummary): void {
    if (!item.canDecrease) return;
    // First reclaim partial excess XP (optimization); otherwise remove 100 XP (1 level)
    const refund = item.excessXp > 0 ? item.excessXp : 100;
    const currentDelta = this.pendingAdjustments.get(item.attribute.Id) ?? 0;
    this.pendingAdjustments.set(item.attribute.Id, currentDelta - refund);
    const currentOptimization = this.optimizationAdjustments.get(item.attribute.Id) ?? 0;
    this.optimizationAdjustments.set(item.attribute.Id, currentOptimization - refund);
    this.emitChanges();
  }

  increaseTrait(item: TraitSummary): void {
    if (!item.canIncrease) return;
    this.applyIncrease(item.trait.Id, item.minLevel * 100 - item.totalXp, true);
  }

  get SkillSummaries(): SkillSummary[] {
    const ledger = this.effectiveLedger;
    const catalog = this.rules.catalog;
    const context = this.evalContext;
    const requirements = this.ReqsForDisplay.filter(entry => this.isSkillReq(entry.requirement));
    const refs = new Map(ledger.all.filter(entry => entry.Ref.Stat.startsWith('skill:'))
      .map(entry => [catalog.key(entry.Ref), entry.Ref]));
    for (const entry of requirements) {
      const collect = (req: Requirement): void => {
        if ('Stat' in req && req.Stat.startsWith('skill:') && isResolved(req)) refs.set(catalog.key(req), req);
        if ('And' in req) req.And.forEach(collect);
      };
      collect(decideConditions(entry.requirement, context));
    }
    return [...refs].flatMap(([key, ref]) => {
      const relevant = (req: Requirement): boolean => {
        if ('Stat' in req) return matches(req, ref);
        if ('And' in req) return req.And.some(relevant);
        if ('Or' in req) return req.Or.some(relevant);
        return false;
      };
      const floor = (req: Requirement): number => {
        if ('Stat' in req) return matches(req, ref) ? requiredMinLevel(req, ref.Stat) : -1;
        if ('And' in req) return Math.max(-1, ...req.And.map(floor));
        if ('Or' in req && (req.Count ?? 1) === 1) return Math.min(...req.Or.map(floor));
        return -1;
      };
      const reqs = requirements.filter(entry => relevant(decideConditions(entry.requirement, context)))
        .map(entry => ({ req: entry.requirement, source: entry.source, met: evaluate(entry.requirement, context) === true }));
      const totalXp = ledger.xp(ref);
      if (totalXp === 0 && reqs.length === 0) return [];
      const level = ledger.level(ref) ?? -1;
      const minLevel = Math.max(-1, ...requirements.map(entry => floor(decideConditions(entry.requirement, context))));
      const thresholds = ledger.skillThresholds(ref.Stat);
      const target = level < minLevel ? minLevel : level + 1;
      const increaseCost = (thresholds[target] ?? Infinity) - totalXp;
      const excessXp = ledger.excessXp(ref);
      const bySource = new Map<string, SourcedAward>();
      for (const award of this.sourcedAwards.filter(award => catalog.key(award) === key)) {
        const previous = bySource.get(award.source);
        bySource.set(award.source, { ...award, Quantity: (previous?.Quantity ?? 0) + award.Quantity });
      }
      return [{ ref, key, label: catalog.label(ref), reqs,
        exps: [...bySource.values()].filter(award => award.Quantity !== 0), totalXp, level, minLevel, excessXp, increaseCost,
        canIncrease: level < 10 && increaseCost > 0 && increaseCost <= this.remainingXpPool,
        canDecrease: level >= minLevel && excessXp > 0 }];
    }).sort((a, b) => a.label.localeCompare(b.label));
  }

  increaseSkill(item: SkillSummary): void {
    if (!item.canIncrease) return;
    if (!isResolved(item.ref)) return;
    this.skillAdjustments.push({ Stat: item.ref.Stat, Params: item.ref.Params as Record<string, string> | undefined, Quantity: item.increaseCost,
      source: item.level < item.minLevel ? 'requirements' : 'Wrap-up adjustment' });
    this.emitChanges();
  }

  decreaseSkill(item: SkillSummary): void {
    if (!item.canDecrease) return;
    if (!isResolved(item.ref)) return;
    this.skillAdjustments.push({ Stat: item.ref.Stat, Params: item.ref.Params as Record<string, string> | undefined, Quantity: -item.excessXp, source: 'optimization' });
    this.emitChanges();
  }

  decreaseTrait(item: TraitSummary): void {
    const current = this.TraitSummaries.find(summary => summary.trait.Id === item.trait.Id);
    if (!current?.canDecrease) return;
    this.applyDecrease(current.trait.Id, current.excessXp);
  }

  private applyIncrease(statId: StatId, cost: number, isRequirement: boolean): void {
    const currentDelta = this.pendingAdjustments.get(statId) ?? 0;
    this.pendingAdjustments.set(statId, currentDelta + cost);
    if (isRequirement) {
      const currentRequirement = this.requirementAdjustments.get(statId) ?? 0;
      this.requirementAdjustments.set(statId, currentRequirement + cost);
    }
    this.emitChanges();
  }

  private applyDecrease(statId: StatId, refund: number): void {
    const currentDelta = this.pendingAdjustments.get(statId) ?? 0;
    this.pendingAdjustments.set(statId, currentDelta - refund);
    const currentOptimization = this.optimizationAdjustments.get(statId) ?? 0;
    this.optimizationAdjustments.set(statId, currentOptimization - refund);
    this.emitChanges();
  }

  private emitChanges(): void {
    this.xpPoolChange.emit(this.remainingXpPool);
    const changes = new Map<StatId, number>();
    const awards: SourcedAward[] = [...this.Adjustments, ...this.skillAdjustments];
    for (const [statId, delta] of this.pendingAdjustments) {
      const optimization = this.optimizationAdjustments.get(statId) ?? 0;
      const requirements = this.requirementAdjustments.get(statId) ?? 0;
      const adjustment = delta - optimization - requirements;
      if (adjustment !== 0) awards.push({ Stat: statId, Quantity: adjustment, source: 'Wrap-up adjustment' });
      if (requirements !== 0) awards.push({ Stat: statId, Quantity: requirements, source: 'requirements' });
      if (optimization !== 0) awards.push({ Stat: statId, Quantity: optimization, source: 'optimization' });
    }
    this.adjustmentsChange.emit(awards);
  }
  
  /** True when at least one attribute is below its minLevel and enough XP exists to raise at least one level. */
  get canFixMinimums(): boolean {
    const pool = this.remainingXpPool;
    return this.AttributeSummaries.some(
      (item) => item.level < item.minLevel && pool >= (item.level < 1 ? 100 - item.totalXp : 100 - item.excessXp)
    );
  }

  /** Total XP needed to raise all attributes currently below their minLevel. */
  get minimumFixCost(): number {
    return this.AttributeSummaries.reduce((total, item) => {
      if (item.level >= item.minLevel) return total;
      const targetXp = item.minLevel * 100;
      return total + Math.max(0, targetXp - item.totalXp);
    }, 0);
  }

  /** Spends available XpPool to raise attributes up to their required minLevel. */
  fixAttributeMinimums(): void {
    let pool = this.remainingXpPool;
    let changed = false;

    for (const item of this.AttributeSummaries) {
      if (item.level >= item.minLevel) continue;

      const targetXp = Math.min(item.minLevel, item.maxLevel) * 100;
      const neededXp = Math.max(0, targetXp - item.totalXp);
      if (neededXp === 0 || pool <= 0) continue;

      // Spend as much as needed, or as many full levels as the remaining pool allows
      const affordableXp =
        pool >= neededXp
          ? neededXp
          : Math.floor((pool + item.excessXp) / 100) * 100 - item.excessXp;

      if (affordableXp > 0) {
        const currentDelta = this.pendingAdjustments.get(item.attribute.Id) ?? 0;
        this.pendingAdjustments.set(item.attribute.Id, currentDelta + affordableXp);
        const currentRequirement = this.requirementAdjustments.get(item.attribute.Id) ?? 0;
        this.requirementAdjustments.set(item.attribute.Id, currentRequirement + affordableXp);
        pool -= affordableXp;
        changed = true;
      }
    }

    if (changed) {
      this.emitChanges();
    }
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
