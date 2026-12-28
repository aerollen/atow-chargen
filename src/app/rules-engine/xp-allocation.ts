import { clamp } from '../utils/numbers';
import { Award, StatOption } from './experience';
import { GroupLimit } from './rules-data';
import { SavedPick, SavedShare } from '../character/saved';

/** A signed XP pool with assigned and remaining shares. */
export interface XpPool {
  allocated(): number;
  remainingXp(): number;
  isComplete(): boolean;
}

/** Whether XP shares stay within each category's limit. */
export function withinGroupLimits(awards: readonly Award[], limits: readonly GroupLimit[]): boolean {
  return limits.every(({ Kind, Limit }) => awards.filter(award => award.Stat.startsWith(Kind + ':')).reduce((sum, award) => sum + Math.abs(award.Quantity), 0) <= Limit);
}

/** One XP share and its signed pool and option limits. */
export class XpAllocationRow {
  limit = 0;
  poolLimit?: number;
  options: readonly StatOption[] = [];
  disabledOptionIndexes: readonly number[] = [];
  selectedOption = -1;
  private amount = 0;

  get budget(): number {
    return this.poolLimit ?? this.limit;
  }

  get properLimit(): number {
    const budget = Math.abs(this.budget);
    const selected = this.options[this.selectedOption];
    if (selected) return Math.sign(this.budget) * Math.min(budget, selected.Limit ?? budget);
    const eligible = this.options.filter((_, index) => !this.disabledOptionIndexes.includes(index));
    const cap = eligible.length ? Math.max(...eligible.map(option => option.Limit ?? budget)) : budget;
    return Math.sign(this.budget) * Math.min(budget, cap);
  }

  get min(): number {
    return Math.min(this.properLimit, Math.sign(this.properLimit));
  }

  get max(): number {
    return Math.max(this.properLimit, Math.sign(this.properLimit));
  }

  get quantity(): number {
    return this.amount;
  }

  set quantity(value: number) {
    this.amount = clamp(value, this.min, this.max);
  }

  /** Select a stat option and keep the share within its XP cap. */
  select(index: number): void {
    this.selectedOption = index;
    this.quantity = this.quantity;
  }

  get remaining(): number {
    return this.limit - this.quantity;
  }

  /** Evaluate this share, its following shares and category limits. */
  evaluate(picked: boolean, next: { assigned: number, complete: boolean } | undefined,
    awards: readonly Award[], limits: readonly GroupLimit[], restoringNext: boolean) {
    const selfComplete = picked && this.quantity >= this.min && this.quantity <= this.max;
    const assigned = selfComplete ? this.quantity + (next?.assigned ?? 0) : 0;
    const groupLimitsExceeded = !withinGroupLimits(awards, limits);
    return {
      selfComplete,
      assigned,
      exceedsBudget: Math.abs(assigned) > Math.abs(this.limit),
      canSplit: selfComplete && (this.remaining * Math.sign(this.budget) > 0 || !!next?.assigned || restoringNext),
      groupLimitsExceeded,
      complete: selfComplete && (next ? next.complete : this.remaining === 0) && !groupLimitsExceeded
    };
  }

  /** Options unavailable to the next XP share. */
  nextDisabledOptions(directFreeform: boolean): readonly number[] {
    const picked = directFreeform
      ? this.options.findIndex((_, index) => !this.disabledOptionIndexes.includes(index))
      : this.selectedOption;
    return picked < 0 ? this.disabledOptionIndexes : [...new Set([...this.disabledOptionIndexes, picked])];
  }
}

/** A chain of XP shares, including selected stats and category limits. */
export class XpAllocation extends XpAllocationRow implements XpPool {
  next?: XpAllocation;
  groupLimits: readonly GroupLimit[] = [];
  restoringNext = false;
  directFreeform = false;
  private picked = false;
  private awards: readonly Award[] = [];
  private pick: SavedPick = {};

  setPick(complete: boolean, awards: readonly Award[], pick: SavedPick, directFreeform = false): void {
    this.picked = complete;
    this.awards = awards;
    this.pick = pick;
    this.directFreeform = directFreeform;
  }

  addShare(): XpAllocation {
    const next = new XpAllocation();
    next.limit = this.remaining;
    next.poolLimit = this.budget;
    next.options = this.options;
    next.disabledOptionIndexes = this.nextDisabledOptions(this.directFreeform);
    this.next = next;
    return next;
  }

  get experience(): Award[] {
    return [...this.awards.map(award => ({ ...award, Quantity: this.quantity })), ...(this.next?.experience ?? [])];
  }

  get assessment(): ReturnType<XpAllocationRow['evaluate']> {
    return this.evaluate(this.picked, this.next?.assessment, this.experience, this.groupLimits, this.restoringNext);
  }

  allocated(): number { return this.assessment.assigned; }

  remainingXp(): number { return this.limit - this.allocated(); }

  isComplete(): boolean { return this.assessment.complete && !this.assessment.exceedsBudget; }

  snapshot(): SavedShare {
    return { pick: this.pick, quantity: this.quantity, ...(this.next ? { next: this.next.snapshot() } : {}) };
  }
}
