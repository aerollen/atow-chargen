import { ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, Input, Output, inject} from '@angular/core';
import { ParamOption, StatRef } from '../../rules-engine/catalog';
import { Award, AwardChange, OpenParam, fillTemplate, negate, openParams, paramOptions, toAward, withParam } from '../../rules-engine/experience';
import { isProtoMechTraining } from '../../rules-engine/rules';
import { GOLDEN_CENTURY, RulesService } from '../../rules-engine/rules.service';
import { Report, SavedParams } from '../../character/saved';

/**
 * Fills in the parameters of a stat that are left to the player: a list to
 * pick from, or free text, by each parameter's domain in the catalog.
 */
@Component({
  selector: 'app-stat-choice',
  templateUrl: './stat-choice.component.html',
  styleUrls: ['./stat-choice.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class StatChoiceComponent {
  @Input({ required: true }) quantity!: number;
  @Input() showLabel = true;
  @Input() showQuantity = true;
  @Input() assignedIndex?: number;

  @Output() choice = new EventEmitter<AwardChange>();

  get params(): OpenParam[] {
    if (!this._ref) return [];
    const base = openParams(this.rules.catalog, this._ref);
    if (this._ref.Stat !== 'trait:natural-aptitude' || !base.some(param => param.name === 'skill')) return base;
    const skill = this.values['skill'];
    const subskill = skill ? this.rules.catalog.param(skill as import('../../rules-engine/catalog').StatId, 'subskill') : undefined;
    return subskill?.Required && !base.some(param => param.name === 'subskill') ? [...base, { name: 'subskill', domain: subskill }] : base;
  }
  private _ref!: StatRef;
  private values: Record<string, string> = {};
  private last?: Award;

  private readonly rules = inject(RulesService);
  private readonly goldenCentury = inject(GOLDEN_CENTURY, { optional: true });
  private readonly changeDetector = inject(ChangeDetectorRef);

  @Input({ required: true })
  set ref(value: StatRef) {
    if (this._ref && this.rules.catalog.key(this._ref) === this.rules.catalog.key(value)) return;
    this._ref = value;
    this.values = {};
  }
  get ref(): StatRef {
    return this._ref;
  }

  get quantityLabel(): string {
    return this.quantity > 0 ? `+${this.quantity}` : `${this.quantity}`;
  }

  /** The stat with every value filled in so far. */
  get filled(): StatRef {
    const base = this.params.some(param => param.name === 'subskill') && this.ref.Params?.['subskill'] === undefined
      ? withParam(this.ref, 'subskill', '') : this.ref;
    return this.params.reduce((ref, param) => {
      const value = this.values[param.name];
      return value === undefined ? ref : withParam(ref, param.name, value);
    }, base);
  }

  get experience(): Award | undefined {
    // A parent's bindings can ask before this component's inputs are set.
    if (!this._ref) return undefined;
    if (this.params.some(param => !this.values[param.name])) return undefined;
    return toAward(this.rules.catalog, this.filled, this.quantity);
  }

  get isComplete(): boolean {
    return !!this.experience;
  }

  options(param: OpenParam): ParamOption[] | undefined {
    const options = paramOptions(this.rules.catalog, param.domain);
    if (param.name !== 'subskill' || !this.goldenCentury?.()) return options;
    return options?.filter(option => !isProtoMechTraining(withParam(this.ref, param.name, option.Id)));
  }

  inputId(param: OpenParam): string {
    return this.assignedIndex === undefined ? param.name : `${param.name}-${this.assignedIndex}`;
  }

  placeholder(param: OpenParam): string {
    return param.template
      ? param.template.replace('{}', '…')
      : `fill in ${param.domain.Label?.toLowerCase() ?? param.name}...`;
  }

  value(param: OpenParam): string {
    return this.values[param.name] ?? '';
  }

  onText(param: OpenParam, input: HTMLInputElement): void {
    const text = input.value.trim();
    const filled = text ? fillTemplate(param, text) : undefined;
    this.set(param, filled && !this.isExcluded(param, text, filled) ? filled : undefined);
  }

  private isExcluded(param: OpenParam, raw: string, filled: string): boolean {
    if (!param.exclude?.length) return false;
    const lowerRaw = raw.toLowerCase();
    const lowerFilled = filled.toLowerCase();
    return param.exclude.some(ex => {
      const lowerEx = ex.toLowerCase();
      return lowerEx === lowerRaw || lowerEx === lowerFilled;
    });
  }

  onSelect(param: OpenParam, select: HTMLSelectElement): void {
    const value = select.value;
    this.set(param, value || undefined);
  }

  /** The values filled in, by parameter name. */
  snapshot(): SavedParams {
    return { ...this.values };
  }

  /** Fills in saved values; one a list no longer offers is reported and left empty. */
  restore(saved: SavedParams, report: Report): void {
    for (const param of [...this.params]) {
      const value = saved[param.name];
      if (value === undefined) continue;
      const list = this.options(param);
      const [prefix, suffix] = param.template?.split('{}') ?? [];
      const invalidTemplate = param.template && (!value.startsWith(prefix) || !value.endsWith(suffix) || !value.slice(prefix.length, value.length - suffix.length).trim());
      const excluded = this.isExcluded(param, value, value);
      if (invalidTemplate || excluded || list && !list.some(option => option.Id === value)) report(`'${value}' is no longer offered for ${param.domain.Label ?? param.name}`);
      else this.values[param.name] = value;
    }
    const subtype = this._ref.Stat === 'trait:natural-aptitude' && this.params.find(param => param.name === 'subskill');
    if (subtype && saved['subskill'] !== undefined && this.values['subskill'] === undefined) {
      const value = saved['subskill'];
      const list = this.options(subtype);
      if (list && !list.some(option => option.Id === value)) report(`'${value}' is no longer offered for ${subtype.domain.Label ?? subtype.name}`);
      else this.values['subskill'] = value;
    }
    if (subtype && saved['skill'] && saved['subskill'] === undefined) report('Natural Aptitude needs a sub-skill selection');
    this.changeDetector.detectChanges();
    this.notify();
  }

  private set(param: OpenParam, value: string | undefined): void {
    if (param.name === 'skill' && this._ref.Stat === 'trait:natural-aptitude' && this.values['skill'] !== value) delete this.values['subskill'];
    if (value === undefined) delete this.values[param.name];
    else this.values[param.name] = value;
    this.notify();
  }

  /** Tells listeners what changed since the last time. */
  private notify(): void {
    const current = this.experience;
    if (JSON.stringify(current) === JSON.stringify(this.last)) return;
    this.choice.emit({ add: current ? [current] : [], remove: this.last ? [negate(this.last)] : [] });
    this.last = current;
  }
}
