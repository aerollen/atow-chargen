import { ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, Input, Output, ViewChild, inject } from '@angular/core';
import { StatRef } from '../../rules-engine/catalog';
import { Award, AwardChange, negate, openParams, toAward } from '../../rules-engine/experience';
import { RulesService } from '../../rules-engine/rules.service';
import { Report, SavedPick } from '../../character/saved';
import { StatChoiceComponent } from '../stat-choice/stat-choice.component';
import { OrAwardOption } from '../../rules-engine/rules-data';

/** One stat out of a list. A stat with parameters left to choose asks for them once picked. */
@Component({
  selector: 'app-or-exp',
  templateUrl: './or-exp.component.html',
  styleUrls: ['./or-exp.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class OrExpComponent {
  private optionValues: readonly OrAwardOption[] = [];
  @Input({ required: true }) set options(value: readonly OrAwardOption[]) {
    const selected = this.selectedValue;
    const key = selected && this.rules.catalog.key(selected);
    this.optionValues = value;
    if (key) {
      const index = value.findIndex(option => this.rules.catalog.key(option) === key);
      this.selectedIndex = index + 1;
      if (index < 0) this.update();
    }
  }
  get options(): readonly OrAwardOption[] { return this.optionValues; }
  @Input({ required: true }) quantity!: number;
  @Input() autoSelect = true;
  @Input() showQuantity = true;
  /** Show each option's full label; otherwise only what follows the stat's name. */
  @Input() showLabel = true;
  @Input() assignedIndex?: number;
  @Input() disabledOptionIndexes: readonly number[] = [];

  /** Any change to the XP this gives. */
  @Output() choice = new EventEmitter<AwardChange>();
  /** The index of the option picked, or -1. */
  @Output() picked = new EventEmitter<number>();

  @ViewChild(StatChoiceComponent) detail?: StatChoiceComponent;

  /** 0 while nothing is picked; otherwise one more than the option's index. */
  selectedIndex = 0;
  private needsReselection = false;
  private last?: Award;

  private readonly rules = inject(RulesService);
  private readonly ref = inject(ChangeDetectorRef);

  ngOnChanges(): void {
    if (this.autoSelect && !this.needsReselection && this.options.length === 1 && !this.isDisabled(0) && this.selectedIndex === 0) {
      this.selectedIndex = 1;
      this.picked.emit(0);
      this.update();
    }
  }

  get selectedValue(): OrAwardOption | undefined {
    return this.selectedIndex === 0 ? undefined : this.options[this.selectedIndex - 1];
  }

  get selectedQuantity(): number { return this.selectedValue?.Quantity ?? this.quantity; }
  get variableQuantities(): boolean { return this.options.some(option => option.Quantity !== undefined && option.Quantity !== this.quantity); }

  get sharedParent(): StatRef | undefined {
    const first = this.options[0];
    return first && this.options.every(option => option.Stat === first.Stat && Object.keys(option.Params ?? {}).length > 0)
      ? first : undefined;
  }

  /** Whether the picked option still has parameters to choose. */
  get needsDetail(): boolean {
    const selected = this.selectedValue;
    return !!selected && openParams(this.rules.catalog, selected).length > 0;
  }

  get experience(): Award | undefined {
    const selected = this.selectedValue;
    if (!selected) return undefined;
    return this.needsDetail ? this.detail?.experience : toAward(this.rules.catalog, selected, this.selectedQuantity);
  }

  get isComplete(): boolean {
    return !!this.experience;
  }

  isDisabled(index: number): boolean {
    return this.disabledOptionIndexes.includes(index);
  }

  /** The option picked, by its catalog key, and the parameters filled in after. */
  snapshot(): SavedPick {
    const selected = this.selectedValue;
    if (!selected) return {};
    return { option: this.rules.catalog.key(selected), ...(this.needsDetail && this.detail ? { params: this.detail.snapshot() } : {}) };
  }

  /** Picks a saved option again; one this list no longer offers is reported and left unpicked. */
  restore(saved: SavedPick, report: Report): void {
    if (saved.option === undefined) return;
    let index = this.options.findIndex(option => this.rules.catalog.key(option) === saved.option);
    // Legacy Covert choices predate implant subtypes. Never infer EI from a generic pick.
    if (index < 0 && saved.option === 'trait:implant') {
      index = this.options.findIndex(option => option.Stat === 'trait:implant' && option.Params?.['subtype'] === 'prosthetic');
    }
    let needsSubtype = false;
    let unresolvedLanguage = false;
    if (index < 0 && saved.option === this.rules.catalog.key({ Stat: 'skill:language', Params: { subskill: 'TODO' } })) {
      index = this.options.findIndex(option => option.Stat === 'skill:language' && typeof option.Params?.['subskill'] === 'object' && option.Params['subskill'] !== null && 'Choose' in option.Params['subskill']);
      unresolvedLanguage = index >= 0;
    }
    if (index < 0) {
      index = this.options.findIndex(option => {
        if (option.Stat !== 'trait:natural-aptitude' || typeof option.Params?.['subskill'] !== 'object') return false;
        const { subskill: _, ...params } = option.Params;
        return this.rules.catalog.key({ ...option, Params: params }) === saved.option;
      });
      needsSubtype = index >= 0;
    }
    if (index < 0 || this.isDisabled(index)) {
      this.needsReselection = true;
      this.selectedIndex = 0;
      this.picked.emit(-1);
      this.update();
      report(`'${saved.option}' is no longer offered`);
      return;
    }
    this.needsReselection = false;
    this.selectedIndex = index + 1;
    this.ref.detectChanges();
    if (saved.params) this.detail?.restore(saved.params, report);
    if (needsSubtype && !saved.params?.['subskill']) report('Natural Aptitude needs a sub-skill selection');
    if (unresolvedLanguage) report('The saved TODO language was unresolved; choose a source-appropriate language.');
    this.picked.emit(index);
    this.update();
  }

  onOrChanged(select: HTMLSelectElement): void {
    this.needsReselection = false;
    this.selectedIndex = select.selectedIndex;
    this.picked.emit(this.selectedIndex - 1);
    this.update();
  }

  /** Tells listeners what changed since the last update. */
  update(): void {
    const current = this.experience;
    if (JSON.stringify(current) === JSON.stringify(this.last)) return;
    this.choice.emit({ add: current ? [current] : [], remove: this.last ? [negate(this.last)] : [] });
    this.last = current;
  }
}
