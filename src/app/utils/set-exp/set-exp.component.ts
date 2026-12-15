import { ChangeDetectionStrategy, ChangeDetectorRef, Component, ElementRef, EventEmitter, Input, OnChanges, Output, SimpleChanges, ViewChild, inject } from '@angular/core';
import { Award, AwardChange, StatOption, negate } from '../../rules-engine/experience';
import { Report, SavedShare } from '../../character/saved';
import { clamp } from '../numbers';
import { PickExpComponent } from '../pick-exp/pick-exp.component';
import { GroupLimit } from '../../rules-engine/rules-data';

export function withinGroupLimits(awards: readonly Award[], limits: readonly GroupLimit[]): boolean {
  return limits.every(({ Kind, Limit }) => awards.filter(award => award.Stat.startsWith(Kind + ':')).reduce((sum, award) => sum + Math.abs(award.Quantity), 0) <= Limit);
}

/**
 * Shares `limit` XP out among stats from a list: one stat and an amount, then
 * another for what is left, and so on. An option's `Limit` caps what it takes.
 */
@Component({
  selector: 'app-set-exp',
  templateUrl: './set-exp.component.html',
  styleUrls: ['./set-exp.component.scss'],
  host: { '[class.allocation-group]': 'showProgress && limit !== 0' },
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class SetExpComponent implements OnChanges {
  @Input({ required: true }) limit!: number;
  @Input({ required: true }) options!: readonly StatOption[];
  @Input() enlist = true;
  @Input() showProgress = true;
  /** The whole pool's signed budget, shared by all rows. */
  @Input() poolLimit?: number;
  @Input() disabledOptionIndexes: readonly number[] = [];
  @Input() groupLimits: readonly GroupLimit[] = [];

  @Output() choice = new EventEmitter<AwardChange>();

  @ViewChild('picker') picker?: PickExpComponent;
  @ViewChild('counter') counter?: ElementRef<HTMLInputElement>;
  @ViewChild('recSetExp') recSetExp?: SetExpComponent;

  /** The option picked here, or -1. */
  selectedOption = -1;
  private _quantity = 0;
  private reported: Award[] = [];
  private restoringNext = false;

  private readonly ref = inject(ChangeDetectorRef);

  get budget(): number {
    return this.poolLimit ?? this.limit;
  }

  /** Each row is capped by the pool and the chosen option, not by other rows. */
  get properLimit(): number {
    const budget = Math.abs(this.budget);
    const selected = this.options[this.selectedOption];
    if (selected) return Math.sign(this.budget) * Math.min(budget, selected.Limit ?? budget);

    // Before a pick, show the largest cap among the choices still offered.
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
    return this._quantity;
  }
  set quantity(value: number) {
    this._quantity = clamp(value, this.min, this.max);
  }

  get remaining(): number {
    return this.limit - this.quantity;
  }

  get assigned(): number {
    return this.selfComplete ? this.quantity + (this.recSetExp?.assigned ?? 0) : 0;
  }

  get assignmentSummary(): string {
    return `${this.assigned} of ${this.limit} XP assigned`;
  }

  get exceedsBudget(): boolean {
    return Math.abs(this.assigned) > Math.abs(this.limit);
  }

  get canSplit(): boolean {
    return this.selfComplete &&
      (this.remaining * Math.sign(this.budget) > 0 || !!this.recSetExp?.assigned || this.restoringNext);
  }

  /** Options the next entry can't take: those already disabled and the one picked here. */
  get nextDisabledOptions(): readonly number[] {
    const picked = this.picker?.isDirectFreeformOption
      ? this.options.findIndex((_, index) => !this.disabledOptionIndexes.includes(index))
      : this.selectedOption;
    if (picked < 0) return this.disabledOptionIndexes;
    return [...new Set([...this.disabledOptionIndexes, picked])];
  }

  get hasRemainingOptions(): boolean {
    const disabled = this.nextDisabledOptions;
    return this.options.some((_, index) => !disabled.includes(index));
  }

  get selfComplete(): boolean {
    return this.quantity >= this.min && this.quantity <= this.max && (this.picker?.isComplete ?? false);
  }

  get isComplete(): boolean {
    const rest = this.recSetExp ? this.recSetExp.isComplete : this.remaining === 0;
    return this.selfComplete && rest && withinGroupLimits(this.experience, this.groupLimits);
  }

  get groupLimitsExceeded(): boolean { return !withinGroupLimits(this.experience, this.groupLimits); }

  get experience(): Award[] {
    const own = (this.picker?.experience ?? []).map(award => ({ ...award, Quantity: this.quantity }));
    return [...own, ...(this.recSetExp?.experience ?? [])];
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (!changes['limit'] && !changes['poolLimit']) return;
    this.quantity = this.picker?.isComplete ? this.quantity : this.limit;
  }

  /** The stat and amount here, and the shares of what is left after. */
  snapshot(): SavedShare {
    const next = this.recSetExp?.snapshot();
    return { pick: this.picker?.snapshot()[0] ?? {}, quantity: this.quantity, ...(next ? { next } : {}) };
  }

  /** Shares the XP out as saved: this stat and amount, then the rest. */
  restore(saved: SavedShare, report: Report): void {
    // Older drafts could have several blank rows before the next chosen stat.
    while (saved.next && !saved.pick.option && !saved.pick.params) saved = saved.next;
    this.ref.detectChanges();
    this.picker?.restore([saved.pick], report);
    this.quantity = saved.pick.option || saved.pick.params ? saved.quantity : this.limit;
    let next = saved.next;
    while (next && !next.pick.option && !next.pick.params) next = next.next;
    this.restoringNext = next !== undefined;
    this.ref.detectChanges();
    try {
      if (next && this.recSetExp) this.recSetExp.restore(next, report);
      else if (next) report('A later XP share could not be restored.');
    } finally {
      this.restoringNext = false;
    }
    this.onChange();
  }

  onPicked(selections: number[]): void {
    this.selectedOption = selections[0] ?? -1;
    // Keep the amount, within what the picked option may take.
    this.quantity = this._quantity;
    this.onChange();
  }

  quantityChanged(): void {
    const input = this.counter?.nativeElement;
    if (!input || !this.selfComplete) return;
    if (isNaN(input.valueAsNumber)) {
      input.valueAsNumber = this.quantity;
      return;
    }
    this.quantity = input.valueAsNumber;
    input.valueAsNumber = this.quantity;
    this.onChange();
  }

  /** Tells listeners what changed since the last report: the XP while complete, or none. */
  onChange(): void {
    this.ref.detectChanges();
    const current = this.isComplete ? this.experience : [];
    if (JSON.stringify(current) === JSON.stringify(this.reported)) return;
    this.choice.emit({ add: current, remove: this.reported.map(negate) });
    this.reported = current;
  }
}
