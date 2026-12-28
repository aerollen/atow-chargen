import { ChangeDetectionStrategy, ChangeDetectorRef, Component, ElementRef, EventEmitter, Input, OnChanges, Output, SimpleChanges, ViewChild, inject } from '@angular/core';
import { Award, AwardChange, StatOption, negate } from '../../rules-engine/experience';
import { Report, SavedShare } from '../../character/saved';
import { XpAllocation, XpAllocationRow } from '../../rules-engine/xp-allocation';
import { PickExpComponent } from '../pick-exp/pick-exp.component';
import { GroupLimit } from '../../rules-engine/rules-data';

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
  readonly allocation = new XpAllocation();

  @Input({ required: true }) set limit(value: number) { this.allocation.limit = value; }
  get limit(): number { return this.allocation.limit; }

  @Input({ required: true }) set options(value: readonly StatOption[]) { this.allocation.options = value; }
  get options(): readonly StatOption[] { return this.allocation.options; }

  @Input() enlist = true;
  @Input() showProgress = true;
  /** The whole pool's signed budget, shared by all rows. */
  @Input() set poolLimit(value: number | undefined) { this.allocation.poolLimit = value; }
  get poolLimit(): number | undefined { return this.allocation.poolLimit; }

  @Input() set disabledOptionIndexes(value: readonly number[]) { this.allocation.disabledOptionIndexes = value; }
  get disabledOptionIndexes(): readonly number[] { return this.allocation.disabledOptionIndexes; }

  @Input() groupLimits: readonly GroupLimit[] = [];

  @Output() choice = new EventEmitter<AwardChange>();

  @ViewChild('picker') picker?: PickExpComponent;
  @ViewChild('counter') counter?: ElementRef<HTMLInputElement>;
  @ViewChild('recSetExp') recSetExp?: SetExpComponent;

  private reported: Award[] = [];
  private restoringNext = false;

  private readonly ref = inject(ChangeDetectorRef);

  private syncAllocation(): XpAllocation {
    this.allocation.setPick(this.picker?.isComplete ?? false, this.picker?.experience ?? [],
      this.picker?.snapshot()[0] ?? {}, this.picker?.isDirectFreeformOption ?? false);
    this.allocation.next = this.recSetExp?.syncAllocation();
    this.allocation.groupLimits = this.groupLimits;
    this.allocation.restoringNext = this.restoringNext;
    return this.allocation;
  }

  private get assessment(): ReturnType<XpAllocationRow['evaluate']> {
    return this.syncAllocation().assessment;
  }

  get budget(): number {
    return this.allocation.budget;
  }

  /** Each row is capped by the pool and the chosen option, not by other rows. */
  get properLimit(): number {
    return this.allocation.properLimit;
  }

  get min(): number {
    return this.allocation.min;
  }

  get max(): number {
    return this.allocation.max;
  }

  get quantity(): number {
    return this.allocation.quantity;
  }
  set quantity(value: number) {
    this.allocation.quantity = value;
  }

  get remaining(): number {
    return this.allocation.remaining;
  }

  get assigned(): number {
    return this.assessment.assigned;
  }

  get assignmentSummary(): string {
    return `${this.assigned} of ${this.limit} XP assigned`;
  }

  get exceedsBudget(): boolean {
    return this.assessment.exceedsBudget;
  }

  get canSplit(): boolean {
    return this.assessment.canSplit;
  }

  /** Options the next entry can't take: those already disabled and the one picked here. */
  get nextDisabledOptions(): readonly number[] {
    return this.allocation.nextDisabledOptions(this.picker?.isDirectFreeformOption ?? false);
  }

  get hasRemainingOptions(): boolean {
    const disabled = this.nextDisabledOptions;
    return this.options.some((_, index) => !disabled.includes(index));
  }

  get selfComplete(): boolean {
    return this.assessment.selfComplete;
  }

  get isComplete(): boolean {
    return this.syncAllocation().isComplete();
  }

  get groupLimitsExceeded(): boolean { return this.assessment.groupLimitsExceeded; }

  get experience(): Award[] {
    return this.syncAllocation().experience;
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (!changes['limit'] && !changes['poolLimit']) return;
    this.quantity = this.picker?.isComplete ? this.quantity : this.limit;
  }

  /** The stat and amount here, and the shares of what is left after. */
  snapshot(): SavedShare {
    return this.syncAllocation().snapshot();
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
    this.allocation.select(selections[0] ?? -1);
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
