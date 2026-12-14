import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges, ViewChild, inject } from '@angular/core';
import { StatDefinition, StatId, StatRef, isResolved, StatSummary } from '../../../rules-engine/catalog';
import { Award, resolveExperience, previewExperience, groupAwardsBySource, toAward } from '../../../rules-engine/experience';
import { EvaluationContext, decideConditions, evaluate } from '../../../rules-engine/evaluate';
import { BirthContext } from '../../../rules-engine/phenotypes';
import { Requirement } from '../../../rules-engine/rules-data';
import { RulesService } from '../../../rules-engine/rules.service';
import { TagId } from '../../../rules-engine/tags/tags';
import { XpLedger, matches } from '../../../rules-engine/xp';
import { requirementsForDisplay } from '../../../utils/reqs/requirements';
import { StatChoiceComponent } from '../../../utils/stat-choice/stat-choice.component';
import type { WrapUpStatRow, WrapUpStatRowChange } from './wrap-up-stat-row.component';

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

export interface AttributeSummary extends StatSummary {
  effectiveLevel: number;
  modifier: number;
  modifierSource: string;
  effectiveMax: number;
  problems: string[];
  attribute: StatDefinition;
  reqs: AttributeReqStatus[];
  exps: SourcedAward[];
  maxLevel: number;
}

export interface TraitSummary extends StatSummary {
  undoXp: number;
  increaseDisabledReason?: string;
  trait: StatDefinition;
  reqs: AttributeReqStatus[];
  exps: SourcedAward[];
}

export interface SkillSummary extends StatSummary {
  undoXp: number;
  reqs: AttributeReqStatus[];
  exps: SourcedAward[];
}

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
  @ViewChild('newAptitude') newAptitude?: StatChoiceComponent;
  readonly aptitudeChoice: StatRef = { Stat: 'trait:natural-aptitude', Params: { skill: { Choose: true } } };
  showAptitudeChoice = false;

  purchaseNaturalAptitude(ref: StatRef): void {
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
    this.applyAdjustment(ref, level * 100, 'Wrap-up adjustment');
  }
  readonly collapsedSections = new Set<string>();
  toggleSection(key: string): void {
    if (this.collapsedSections.has(key)) this.collapsedSections.delete(key);
    else this.collapsedSections.add(key);
  }
  @Input({ required: true }) Reqs!: SourcedRequirement[];
  @Input({ required: true }) BaseAwards!: SourcedAward[];
  @Input() Adjustments: SourcedAward[] = [];
  @Input({ required: true }) XpPool!: number;
  @Input() Birth?: BirthContext;
  @Input() Tags: readonly TagId[] = [];

  @Output() xpPoolChange = new EventEmitter<number>();
  @Output() adjustmentsChange = new EventEmitter<SourcedAward[]>();

  /** One reference-aware stream for all pending changes, retaining their provenance. */
  private pendingAdjustments: SourcedAward[] = [];

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['BaseAwards'] || changes['Adjustments'] || changes['Birth']) this.pendingAdjustments = [];
  }

  private get effectiveState() {
    return resolveExperience(this.rules.catalog, this.rawSourcedAwards, this.Birth);
  }

  private get effectiveLedger(): XpLedger { return this.effectiveState.ledger; }
  private get effectiveAwards(): Award[] { return this.effectiveState.awards; }
  private get sourcedAwards(): SourcedAward[] { return groupAwardsBySource(this.rules.catalog, this.effectiveState.awards).sort(compareSources); }
  private get rawSourcedAwards(): SourcedAward[] {
    return [...this.BaseAwards, ...this.normalizedAdjustments];
  }

  private get normalizedAdjustments(): SourcedAward[] {
    const awards = [...this.Adjustments, ...this.pendingAdjustments];
    const isOpposing = (award: SourcedAward) => award.source === 'Wrap-up adjustment' || ciEquals(award.source, optimization);
    const opposing = awards.filter(isOpposing);
    const net = groupAwardsBySource(this.rules.catalog, opposing.map(award => ({ ...award, source: 'Wrap-up adjustment' })))
      .filter(award => award.Quantity !== 0)
      .map(award => ({ ...award, source: award.Quantity < 0 ? optimization : 'Wrap-up adjustment' }));
    return groupAwardsBySource(this.rules.catalog, [
      ...awards.filter(award => !isOpposing(award)),
      ...net
    ]);
  }

  private previewChange(ref: StatRef, quantity: number): XpLedger {
    const change = toAward(this.rules.catalog, ref, quantity);
    return change ? previewExperience(this.rules.catalog, this.rawSourcedAwards, change, this.Birth).state.ledger : this.effectiveLedger;
  }

  private changeCost(ref: StatRef, quantity: number): number {
    const change = Number.isFinite(quantity) && toAward(this.rules.catalog, ref, quantity);
    return change ? previewExperience(this.rules.catalog, this.rawSourcedAwards, change, this.Birth).poolCost : Infinity;
  }

  private preservesRequirements(after: XpLedger): boolean {
    const before = this.evalContext;
    const context = { ...before, stats: { catalog: this.rules.catalog, totals: after.totals, level: (ref: StatRef) => after.level(ref) } };
    return this.Reqs.every(({ requirement }) => evaluate(requirement, before) !== true || evaluate(requirement, context) === true);
  }

  private preservesLevels(after: XpLedger): boolean {
    return this.effectiveLedger.all.every(({ Ref }) => {
      const level = this.effectiveLedger.level(Ref);
      return level === undefined || level <= 0 && Ref.Stat.startsWith('trait:') || (after.level(Ref) ?? -1) >= level;
    });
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

  readonly isAttReq = (req: Requirement): boolean => hasStatKind(req, 'Attribute');
  readonly isSkillReq = (req: Requirement): boolean => hasStatKind(req, 'Skill');
  readonly isTraitReq = (req: Requirement): boolean => hasStatKind(req, 'Trait');

  get AttReqs(): SourcedRequirement[] {
    return this.ReqsForDisplay.filter(entry => this.isAttReq(entry.requirement));
  }

  get TraitReqs(): SourcedRequirement[] {
    return this.ReqsForDisplay.filter(entry => this.isTraitReq(entry.requirement));
  }

  get AttExps(): Award[] {
    return this.effectiveAwards.filter((exp): exp is Award => ciEquals(exp.Stat.split(':')[0], 'Attribute'));
  }

  get TraitExps(): SourcedAward[] {
    return this.sourcedAwards.filter((exp): exp is SourcedAward => ciEquals(exp.Stat.split(':')[0], 'Trait'));
  }

  get TraitSummaries(): TraitSummary[] {
    const catalog = this.rules.catalog;
    const ledger = this.effectiveLedger;
    const context = this.evalContext;
    const requirements = this.TraitReqs;
    const refs = new Map(ledger.all.filter(({ Ref }) => Ref.Stat.startsWith('trait:')).map(({ Ref }) => [catalog.key(Ref), Ref]));
    for (const ref of [...ledger.phenotype.bonusTraits, ...this.normalizedAdjustments.filter(award => award.Stat.startsWith('trait:'))]) refs.set(catalog.key(ref), ref);
    for (const { requirement } of requirements) {
      collectRefs(decideConditions(requirement, context), 'trait:', refs, catalog);
    }
    return [...refs.values()].flatMap(ref => {
      const trait = catalog.stat(ref.Stat);
      if (!trait) return [];
      const relevant = requirements.filter(({ requirement }) => requirementMatches(decideConditions(requirement, context), ref));
      const totalXp = ledger.xp(ref);
      const phenotypeGrant = ledger.phenotype.bonusTraits.some(bonus => catalog.key(bonus) === catalog.key(ref));
      const adjusted = this.normalizedAdjustments.some(award => catalog.key(award) === catalog.key(ref));
      if (!totalXp && !relevant.length && !phenotypeGrant && !adjusted && (!catalog.validLevels(ref)?.includes(0) ||
        !this.rawSourcedAwards.some(award => catalog.key(award) === catalog.key(ref)))) return [];
      const baseline = Math.min(0, ...(catalog.validLevels(ref) ?? []));
      const requested = Math.max(baseline, ...requirements.map(({ requirement }) => minimumLevel(decideConditions(requirement, context), ref, baseline)));
      const minLevel = catalog.levelAtLeast(ref, requested) ?? Infinity;
      const level = ledger.level(ref) ?? 0;
      const increaseTarget = catalog.levelAtLeast(ref, Math.max(minLevel, level + 1)) ?? Infinity;
      const increaseXp = (catalog.xpAtLevel(ref, increaseTarget) ?? Infinity) - totalXp;
      const increaseCost = this.changeCost(ref, increaseXp);
      let increaseDisabledReason: string | undefined;
      if (!Number.isFinite(increaseTarget)) {
        increaseDisabledReason = Number.isFinite(minLevel) ? 'Maximum level' : 'Required level is unavailable';
      } else if (!Number.isFinite(increaseCost) || increaseXp <= 0) {
        increaseDisabledReason = 'No available increase';
      } else if (!this.preservesRequirements(this.previewChange(ref, increaseXp))) {
        increaseDisabledReason = 'Would break a satisfied requirement';
      } else if (increaseCost > this.remainingXpPool) {
        increaseDisabledReason = `Insufficient EXP: requires ${increaseCost} EXP`;
      }
      const excessXp = ledger.excessXp(ref);
      const optimized = excessXp > 0 ? this.previewChange(ref, -excessXp) : ledger;
      const key = catalog.key(ref);
      const purchasedXp = this.normalizedAdjustments
        .filter(award => catalog.key(award) === key && award.source === 'Wrap-up adjustment')
        .reduce((sum, award) => sum + award.Quantity, 0);
      const previousLevels = (catalog.validLevels(ref) ?? []).filter(value => value < level);
      if (level > 0) previousLevels.push(0);
      const previousLevel = previousLevels.length ? Math.max(...previousLevels) : 0;
      const undoTarget = totalXp === 0 && level === 0 && purchasedXp > 0
        ? -purchasedXp : Math.max(totalXp - purchasedXp, catalog.xpAtLevel(ref, previousLevel) ?? 0);
      const afterUndo = this.previewChange(ref, undoTarget - totalXp);
      const preservesOtherLevels = ledger.all.every(({ Ref }) => catalog.key(Ref) === key ||
        (afterUndo.level(Ref) ?? -Infinity) >= (ledger.level(Ref) ?? -Infinity));
      const undoXp = purchasedXp > 0 && preservesOtherLevels && this.preservesRequirements(afterUndo)
        ? totalXp - undoTarget : 0;
      return [{ ...catalog.instance(ref), trait,
        reqs: relevant.map(({ requirement, source }) => ({ req: requirement, source, met: evaluate(requirement, context) === true })),
        exps: this.sourcedAwards.filter(award => catalog.key(award) === catalog.key(ref)),
        totalXp, level, minLevel, excessXp, undoXp, increaseXp, increaseCost, increaseTarget, increaseDisabledReason,
        canIncrease: increaseDisabledReason === undefined,
        canDecrease: undoXp > 0 || (level >= minLevel || totalXp < 0 && minLevel === 0) && excessXp > 0 &&
          this.preservesRequirements(optimized) && this.preservesLevels(optimized)
      }];
    });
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

      const exps = attExps.filter(exp => exp.Stat === attribute.Id);
      const totalXp = ledger.xp(ref);
      const state = ledger.attributeState(attribute.Id);
      const level = state.purchased;
      const maxLevel = state.purchasedMax;
      const excessXp = ledger.excessXp(ref);

      const reqMin = activeReqs.reduce(
        (max, req) => Math.max(max, requiredMinLevel(req, attribute.Id)),
        0
      );
      const baseXp = this.BaseAwards
        .filter((award) => award.Stat === attribute.Id)
        .reduce((total, award) => total + award.Quantity, 0);
      const baseLevel = this.rules.catalog.level(attribute.Id, baseXp) ?? 0;
      const minLevel = Math.max(state.purchasedMin, Math.min(baseLevel, maxLevel), reqMin - state.modifier);

      const increaseTarget = Math.max(minLevel, level + 1);
      const increaseXp = increaseTarget * 100 - totalXp;
      const increaseCost = this.changeCost(ref, increaseXp);
      const canIncrease = increaseTarget <= maxLevel && increaseXp > 0 && pool >= increaseCost;

      // Only optimize excess XP once the minimum is met, or lower full levels above it.
      const decreaseXp = excessXp > 0 ? excessXp : 100;
      const correction = level > maxLevel;
      const canDecrease = correction || level >= minLevel && (excessXp > 0 || level > minLevel) && this.preservesRequirements(this.previewChange(ref, -decreaseXp));

      return {
        ...this.rules.catalog.instance(ref), increaseTarget, increaseXp, increaseCost,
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
      };
    });
  }

  increase(item: AttributeSummary | TraitSummary | SkillSummary): void {
    this.adjustRow({ key: item.key, direction: 'increase' });
  }

  decrease(item: AttributeSummary | TraitSummary | SkillSummary): void {
    this.adjustRow({ key: item.key, direction: 'decrease' });
  }

  statRow(item: AttributeSummary | TraitSummary | SkillSummary): WrapUpStatRow {
    const attribute = 'attribute' in item ? item : undefined;
    const level = attribute
      ? `Level ${attribute.effectiveLevel} / ${attribute.effectiveMax}`
      : item.ref.Stat.startsWith('skill:') && item.level === -1 ? 'Untrained' : `Level ${item.level}`;
    const increaseAction = item.level < item.minLevel
      ? (attribute ? 'Raise to Minimum' : 'Match Requirements')
      : 'Increase Level';
    const atMaximum = attribute ? item.level >= attribute.maxLevel : !('trait' in item) && item.level >= 10;
    const decreaseTitle = 'undoXp' in item && item.undoXp > 0
      ? `Undo increase (+${item.undoXp} EXP refund)` : item.excessXp > 0
      ? `Optimize +${item.excessXp} XP`
      : attribute ? 'Decrease Level (-100 XP)' : 'No excess XP';
    return {
      key: item.key,
      label: attribute?.attribute.Label ?? item.label,
      reqs: item.reqs,
      exps: item.exps,
      levelText: `${level} (${item.totalXp} EXP)`,
      modifierSource: attribute?.modifier ? attribute.modifierSource : undefined,
      canIncrease: item.canIncrease,
      canDecrease: item.canDecrease,
      increaseTitle: 'trait' in item
        ? item.increaseDisabledReason ?? `${increaseAction} (+${item.increaseCost} EXP)`
        : atMaximum ? 'Maximum level' : Number.isFinite(item.increaseCost)
        ? `${increaseAction} (+${item.increaseCost} XP)` : 'No available increase',
      decreaseTitle,
    };
  }

  adjustRow({ key, direction }: WrapUpStatRowChange): void {
    const summaries = key.startsWith('attribute:') ? this.AttributeSummaries
      : key.startsWith('trait:') ? this.TraitSummaries : this.SkillSummaries;
    const current = summaries.find(item => item.key === key);
    if (!current) return;

    if (direction === 'increase' && current.canIncrease) {
      const source = current.level < current.minLevel ? requirements : 'Wrap-up adjustment';
      this.applyAdjustment(current.ref, current.increaseXp, source);
    } else if (direction === 'decrease' && current.canDecrease) {
      if ('undoXp' in current && current.undoXp > 0) {
        this.applyAdjustment(current.ref, -current.undoXp, 'Wrap-up adjustment');
        return;
      }
      const refund = 'attribute' in current && !current.excessXp ? 100 : current.excessXp;
      this.applyAdjustment(current.ref, -refund, optimization);
    }
  }

  increaseAttribute(item: AttributeSummary): void {
    this.increase(item);
  }

  decreaseAttribute(item: AttributeSummary): void {
    this.decrease(item);
  }

  increaseTrait(item: TraitSummary): void {
    this.increase(item);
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
      const increaseXp = (thresholds[target] ?? Infinity) - totalXp;
      const increaseCost = this.changeCost(ref, increaseXp);
      const excessXp = ledger.excessXp(ref);
      const optimized = excessXp > 0 ? this.previewChange(ref, -excessXp) : ledger;
      const exps = this.sourcedAwards.filter(award => catalog.key(award) === key);
      const purchasedXp = this.normalizedAdjustments
        .filter(award => catalog.key(award) === key && award.source === 'Wrap-up adjustment')
        .reduce((sum, award) => sum + award.Quantity, 0);
      // Reconstruct one increase, retaining any partial progress that preceded wrap-up.
      const undoTarget = Math.max(totalXp - purchasedXp, thresholds[level - 1] ?? 0);
      const undoXp = purchasedXp > 0 && this.preservesRequirements(this.previewChange(ref, undoTarget - totalXp))
        ? totalXp - undoTarget : 0;
      return [{ ...catalog.instance(ref), reqs,
        exps, totalXp, level, minLevel, excessXp, undoXp, increaseCost, increaseXp, increaseTarget: target,
        canIncrease: level < 10 && increaseCost > 0 && increaseCost <= this.remainingXpPool,
        canDecrease: undoXp > 0 || level >= minLevel && excessXp > 0 && this.preservesLevels(optimized) && this.preservesRequirements(optimized) }];
    }).sort((a, b) => a.label.localeCompare(b.label));
  }

  increaseSkill(item: SkillSummary): void {
    this.increase(item);
  }

  decreaseSkill(item: SkillSummary): void {
    this.decrease(item);
  }

  decreaseTrait(item: TraitSummary): void {
    this.decrease(item);
  }

  private applyAdjustment(ref: StatRef, quantity: number, source: string): void {
    const award = Number.isFinite(quantity) && toAward(this.rules.catalog, ref, quantity);
    if (!award || !quantity || this.changeCost(ref, quantity) > this.remainingXpPool) return;
    this.pendingAdjustments.push({ ...award, source });
    this.emitChanges();
  }

  private emitChanges(): void {
    this.xpPoolChange.emit(this.remainingXpPool);
    this.adjustmentsChange.emit(this.normalizedAdjustments);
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
        const award = toAward(this.rules.catalog, { Stat: item.attribute.Id }, affordableXp)!;
        this.pendingAdjustments.push({ ...award, source: requirements });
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

/** Match a requirement to a full instance rather than just its stat id. */
function requirementMatches(req: Requirement, ref: StatRef): boolean {
  if ('Stat' in req) return matches(req, ref);
  if ('Sum' in req) return req.Sum.some(value => matches(value, ref));
  if ('And' in req) return req.And.some(child => requirementMatches(child, ref));
  if ('Or' in req) return req.Or.some(child => requirementMatches(child, ref));
  if ('Not' in req) return requirementMatches(req.Not, ref);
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
