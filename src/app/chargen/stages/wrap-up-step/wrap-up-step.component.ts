import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges, inject } from '@angular/core';
import { StatRef, isResolved } from '../../../rules-engine/catalog';
import { Award } from '../../../rules-engine/experience';
import { EvaluationContext, decideConditions, evaluate } from '../../../rules-engine/evaluate';
import { Requirement } from '../../../rules-engine/rules-data';
import { RulesService } from '../../../rules-engine/rules.service';
import { TagId } from '../../../rules-engine/tags/tags';
import { XpLedger, matches } from '../../../rules-engine/xp';
import { requirementsForDisplay } from '../../../utils/reqs/requirements';

type StatKind = 'attribute' | 'skill' | 'trait';

function referencesStat(req: Requirement, ref: StatRef, skill: boolean): boolean {
  if ('Stat' in req) return matches(req, ref);
  if ('And' in req) return req.And.some(child => referencesStat(child, ref, skill));
  if ('Or' in req) return req.Or.some(child => referencesStat(child, ref, skill));
  if (!skill) {
    if ('Sum' in req) return req.Sum.some(child => matches(child, ref));
    if ('Not' in req) return referencesStat(req.Not, ref, skill);
    if ('If' in req) return [...req.Then, ...(req.Else ?? [])].some(child => referencesStat(child, ref, skill));
  }
  return false;
}

export interface RequirementStatus {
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

export interface Summary {
  ref: StatRef;
  key: string;
  label: string;
  kind: StatKind;
  reqs: RequirementStatus[];
  exps: SourcedAward[];
  totalXp: number;
  level: number;
  minLevel: number;
  maxLevel: number;
  excessXp: number;
  increaseTarget: number;
  increaseCost: number;
  decreaseRefund: number;
  canIncrease: boolean;
  canDecrease: boolean;
}

@Component({
  selector: 'app-wrap-up-step',
  styleUrl: './wrap-up-step.component.scss',
  templateUrl: './wrap-up-step.component.html',
  standalone: false
})
export class WrapUpStepComponent implements OnChanges {
  readonly sections: readonly { kind: StatKind; label: string; key: string }[] = [
    { kind: 'attribute', label: 'Attribute', key: 'attributes' },
    { kind: 'skill', label: 'Skill', key: 'skills' },
    { kind: 'trait', label: 'Trait', key: 'traits' },
  ];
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

  /** All local changes use the same representation as committed awards. */
  private pendingAdjustments: SourcedAward[] = [];

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['BaseAwards'] || changes['Adjustments']) this.pendingAdjustments = [];
  }

  private get sourcedAwards(): SourcedAward[] {
    return [...this.BaseAwards, ...this.Adjustments, ...this.pendingAdjustments].sort(compareSources);
  }

  private get effectiveLedger(): XpLedger {
    const ledger = new XpLedger(this.rules.catalog);
    for (const award of this.sourcedAwards) ledger.add(award, award.Quantity);
    return ledger;
  }

  private awardsBySource(
    awards: SourcedAward[],
    relevant: (award: SourcedAward) => boolean
  ): SourcedAward[] {
    const bySource = new Map<string, SourcedAward>();
    for (const award of awards.filter(relevant)) {
      const previous = bySource.get(award.source);
      bySource.set(award.source, previous
        ? { ...previous, Quantity: previous.Quantity + award.Quantity }
        : { ...award });
    }
    return [...bySource.values()].filter(award => award.Quantity !== 0);
  }

  get remainingXpPool(): number {
    return this.XpPool - this.pendingAdjustments.reduce((sum, award) => sum + award.Quantity, 0);
  }

  private readonly rules = inject(RulesService);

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

  get AttributeSummaries(): Summary[] {
    return this.summarize('attribute');
  }

  get SkillSummaries(): Summary[] {
    return this.summarize('skill');
  }

  get TraitSummaries(): Summary[] {
    return this.summarize('trait');
  }

  /** Select rows, then apply the same summary process to each stat reference. */
  summarize(kind: StatKind): Summary[] {
    const catalog = this.rules.catalog;
    const ledger = this.effectiveLedger;
    const awards = this.sourcedAwards;
    const context: EvaluationContext = {
      registry: this.rules.tags, tags: this.Tags, known: 'all',
      stats: { catalog, totals: ledger.totals },
    };
    const requirements = this.ReqsForDisplay.map(entry => ({
      ...entry,
      active: decideConditions(entry.requirement, context),
      met: evaluate(entry.requirement, context) === true,
    }));
    const skill = kind === 'skill';
    const refs = new Map<string, StatRef>();
    const add = (ref: StatRef): void => { refs.set(catalog.key(ref), ref); };
    if (skill) {
      ledger.all.filter(entry => entry.Ref.Stat.startsWith('skill:')).forEach(entry => add(entry.Ref));
      // Alternatives alone do not force an otherwise absent skill into the list.
      const collect = (req: Requirement): void => {
        if ('Stat' in req && req.Stat.startsWith('skill:') && isResolved(req)) add(req);
        if ('And' in req) req.And.forEach(collect);
      };
      requirements.forEach(entry => collect(entry.active));
    } else {
      catalog.statsOfKind(kind).forEach(stat => add({ Stat: stat.Id }));
    }

    const summaries = [...refs].map(([key, ref]): Summary => {
      const relevant = requirements.filter(entry =>
        referencesStat(skill ? entry.active : entry.requirement, ref, skill));
      const totalXp = ledger.xp(ref);
      const level = ledger.level(ref) ?? (skill ? -1 : 0);
      const excessXp = ledger.excessXp(ref);
      const baseXp = this.BaseAwards.filter(award => catalog.key(award) === key)
        .reduce((sum, award) => sum + award.Quantity, 0);
      const baseMin = kind === 'attribute' ? Math.max(1, catalog.level(ref.Stat, baseXp) ?? 0) : skill ? -1 : 0;
      // Traits retain their existing unconditional requirement-floor behavior.
      const minLevel = Math.max(baseMin, ...relevant.map(entry =>
        requiredMinLevel(kind === 'trait' ? entry.requirement : entry.active, ref, skill ? -1 : 0)));
      const maxLevel = kind === 'attribute' ? ledger.maxAttributeLevel(ref.Stat) : skill ? 10 : minLevel;
      const increaseTarget = Math.max(minLevel, level + 1);
      const threshold = skill ? ledger.skillThresholds(ref.Stat)[increaseTarget] ?? Infinity : increaseTarget * 100;
      const increaseCost = threshold - totalXp;
      const decreaseRefund = excessXp > 0 ? excessXp : kind === 'attribute' && level > minLevel ? 100 : 0;
      return {
        ref, key, label: catalog.label(ref), kind,
        reqs: relevant.map(entry => ({ req: entry.requirement, source: entry.source, met: entry.met })),
        exps: this.awardsBySource(awards, award => catalog.key(award) === key),
        totalXp, level, minLevel, maxLevel, excessXp, increaseTarget, increaseCost, decreaseRefund,
        canIncrease: level < maxLevel && increaseCost > 0 && increaseCost <= this.remainingXpPool,
        canDecrease: level >= minLevel && decreaseRefund > 0,
      };
    }).filter(item => kind === 'attribute' || item.totalXp !== 0 || (skill && item.reqs.length > 0));
    return skill ? summaries.sort((a, b) => a.label.localeCompare(b.label)) : summaries;
  }

  increase(item: Summary): void {
    const current = this.summarize(item.kind).find(row => row.key === item.key);
    if (!current?.canIncrease) return;
    this.addAdjustment(current.ref, current.increaseCost,
      current.level < current.minLevel ? 'requirements' : 'Wrap-up adjustment');
    this.emitChanges();
  }

  decrease(item: Summary): void {
    const current = this.summarize(item.kind).find(row => row.key === item.key);
    if (!current?.canDecrease) return;
    this.addAdjustment(current.ref, -current.decreaseRefund, 'optimization');
    this.emitChanges();
  }

  private addAdjustment(ref: StatRef, Quantity: number, source: string): void {
    if (!isResolved(ref)) return;
    this.pendingAdjustments.push({
      Stat: ref.Stat,
      ...(ref.Params ? { Params: ref.Params as Record<string, string> } : {}),
      Quantity, source,
    });
  }

  private emitChanges(): void {
    this.xpPoolChange.emit(this.remainingXpPool);
    this.adjustmentsChange.emit([...this.Adjustments, ...this.pendingAdjustments]);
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
        this.addAdjustment(item.ref, affordableXp, 'requirements');
        pool -= affordableXp;
        changed = true;
      }
    }

    if (changed) {
      this.emitChanges();
    }
  }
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

function requiredMinLevel(req: Requirement, ref: StatRef, fallback: number): number {
  if ('Stat' in req && matches(req, ref) && 'Level' in req) {
    if (req.Op === '>=' || req.Op === '=') return req.Level;
    if (req.Op === '>') return req.Level + 1;
    return 0;
  }
  if ('And' in req) return Math.max(fallback, ...req.And.map(child => requiredMinLevel(child, ref, fallback)));
  if ('Or' in req && (req.Count ?? 1) === 1 && req.Or.length > 0) {
    return Math.min(...req.Or.map(child => requiredMinLevel(child, ref, fallback)));
  }
  return fallback;
}
