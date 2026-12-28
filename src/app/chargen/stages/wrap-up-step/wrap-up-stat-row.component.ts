import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { disclosure } from '../../../utils/disclosure';
import type { Requirement } from '../../../rules-engine/rules-data';

const directions = [
  { key: 'decrease', label: 'Decrease', symbol: '-' },
  { key: 'increase', label: 'Increase', symbol: '+' },
] as const;

/** Controls available on every wrap-up stat. */
export type StatDirection = typeof directions[number]['key'];

interface StatAction {
  readonly enabled: boolean;
  readonly title: string;
  run(): void;
}

/** Display values and guarded XP actions for one wrap-up stat. */
export class WrapUpStatRow implements Record<StatDirection, StatAction> {
  constructor(
    readonly label: string,
    readonly levelText: string,
    readonly reqs: readonly { req: Requirement; source: string; met: boolean }[],
    readonly exps: readonly { source: string; Quantity: number }[],
    readonly increase: StatAction,
    readonly decrease: StatAction,
  ) {}
}

@Component({
  selector: 'app-wrap-up-stat-row',
  templateUrl: './wrap-up-stat-row.component.html',
  styleUrl: './wrap-up-stat-row.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class WrapUpStatRowComponent {
  @Input({ required: true }) row!: WrapUpStatRow;

  protected readonly directions = directions;

  protected readonly details = disclosure(true);

  protected labelParts(label: string): string[] {
    return label.match(/[^/]+\/?|\//g) ?? [label];
  }
}
