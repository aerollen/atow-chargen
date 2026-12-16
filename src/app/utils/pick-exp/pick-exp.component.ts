import { ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, Input, Output, QueryList, ViewChildren, inject } from '@angular/core';
import { Award, AwardChange, StatOption, openParams } from '../../rules-engine/experience';
import { RulesService } from '../../rules-engine/rules.service';
import { Report, SavedPick } from '../../character/saved';
import { OrExpComponent } from '../or-exp/or-exp.component';
import { StatChoiceComponent } from '../stat-choice/stat-choice.component';

/**
 * `count` stats out of a list, each worth `quantity` XP. An option can be
 * picked as many times as the list holds it.
 */
@Component({
  selector: 'app-pick-exp',
  templateUrl: './pick-exp.component.html',
  styleUrls: ['./pick-exp.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class PickExpComponent {
  @Input({ required: true }) count!: number;
  @Input({ required: true }) quantity!: number;
  @Input() fieldGroups?: readonly (readonly StatOption[])[];
  @Input() enlist = true;
  @Input() showQuantity = true;
  @Input() disabledOptionIndexes: readonly number[] = [];

  @Output() choice = new EventEmitter<AwardChange>();
  @Output() completed = new EventEmitter<void>();
  /** The option picked for each pick, or -1. */
  @Output() picked = new EventEmitter<number[]>();

  @ViewChildren(OrExpComponent) pickers!: QueryList<OrExpComponent>;
  @ViewChildren(StatChoiceComponent) freeform!: QueryList<StatChoiceComponent>;

  /** The option picked for each pick, or -1. */
  selections: number[] = [];
  /**
   * Every option is the same stat with free text left to fill in, so each pick
   * is just that text.
   */
  isDirectFreeformOption = false;
  private _options: readonly StatOption[] = [];
  private keys: string[] = [];

  private readonly rules = inject(RulesService);
  private readonly ref = inject(ChangeDetectorRef);

  @Input({ required: true })
  set options(value: readonly StatOption[]) {
    const keys = value.map(option => this.rules.catalog.key(option));
    if (JSON.stringify(keys) === JSON.stringify(this.keys)) return;
    this._options = value;
    this.keys = keys;
    const first = value[0];
    this.isDirectFreeformOption = !!first &&
      value.length >= this.count &&
      keys.every(key => key === keys[0]) &&
      openParams(this.rules.catalog, first).some(param => 'Open' in param.domain);
  }
  get options(): readonly StatOption[] {
    return this._options;
  }

  /** One pooled group for Tour/Covert; separate groups for Civilian Job. */
  optionsFor(index: number): readonly StatOption[] {
    if (!this.fieldGroups) return this.options;
    const key = (stat: StatOption) => this.rules.catalog.key(stat);
    const used = new Set(this.pickers?.toArray().slice(0, index).flatMap(picker =>
      picker.experience ? [key(picker.experience)] : []));
    const options = new Map<string, StatOption>();
    for (const group of this.fieldGroups) {
      const keys = new Set(group.map(key));
      if (![...used].every(id => keys.has(id))) continue;
      for (const { Stat, Params } of group) {
        const ref = Params ? { Stat, Params } : { Stat };
        if (!used.has(key(ref))) options.set(key(ref), ref);
      }
    }
    return [...options.values()];
  }

  get indexes(): number[] {
    return [...Array(this.count).keys()];
  }

  get experience(): Award[] {
    const parts = this.isDirectFreeformOption ? this.freeform : this.pickers;
    return (parts?.toArray() ?? []).flatMap(part => part.experience ? [part.experience] : []);
  }

  get isComplete(): boolean {
    return this.experience.length === this.count;
  }

  /** Each pick: the option and its parameters, or for free text, just the text. */
  snapshot(): SavedPick[] {
    if (this.isDirectFreeformOption) return (this.freeform?.toArray() ?? []).map(part => ({ params: part.snapshot() }));
    return (this.pickers?.toArray() ?? []).map(part => {
      const ref = part.experience;
      // Keep the original AnyOf save format, including separate subskill details.
      if (!this.fieldGroups || !ref?.Params) return part.snapshot();
      return { option: ref.Stat, params: ref.Params };
    });
  }

  /** Makes the saved picks again, one at a time, since each limits what the next may take. */
  restore(saved: readonly SavedPick[], report: Report): void {
    this.ref.detectChanges();
    saved.slice(0, this.count).forEach((pick, index) => {
      if (this.isDirectFreeformOption) this.freeform?.toArray()[index]?.restore(pick.params ?? {}, report);
      else {
        const picker = this.pickers.get(index);
        const stat = this.fieldGroups && pick.params && this.options.find(option => option.Stat === pick.option);
        picker?.restore(stat ? { option: this.rules.catalog.key({ Stat: stat.Stat, Params: pick.params }) } : pick, report);
      }
      this.ref.detectChanges();
    });
  }

  /** The options another pick has used up, so this pick can't take them. */
  disabledFor(index: number): number[] {
    const used = new Map<string, number>();
    // Field filtering can reorder or remove options without a user pick event.
    this.pickers?.forEach((picker, pick) => {
      if (pick === index || !picker.selectedValue) return;
      const key = this.rules.catalog.key(picker.selectedValue);
      used.set(key, (used.get(key) ?? 0) + 1);
    });
    const available = (key: string) => this.keys.filter(other => other === key).length - (used.get(key) ?? 0);
    const exhausted = this.keys.flatMap((key, option) => available(key) <= 0 ? [option] : []);
    return [...new Set([...this.disabledOptionIndexes, ...exhausted])];
  }

  /** Whether a pick is complete, for marking it as still to do. */
  isIndexComplete(index: number): boolean {
    if (this.fieldGroups) {
      const selected = this.pickers?.get(index)?.selectedValue;
      return !!selected && this.optionsFor(index).some(option => this.rules.catalog.key(option) === this.rules.catalog.key(selected));
    }
    const parts = this.isDirectFreeformOption ? this.freeform : this.pickers;
    return parts?.toArray()[index]?.isComplete ?? false;
  }

  onPicked(index: number, option: number): void {
    this.selections = this.indexes.map(pick => pick === index ? option : this.selections[pick] ?? -1);
    this.picked.emit(this.selections);
  }

  onChoice(change: AwardChange): void {
    this.choice.emit(change);
    if (this.isComplete) this.completed.emit();
  }
}
