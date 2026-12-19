import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { disclosure } from '../../../utils/disclosure';
import type { Requirement } from '../../../rules-engine/rules-data';

/** Display values and guarded XP actions for one wrap-up stat. */
export interface WrapUpStatRow {
  increase(): void;
  decrease(): void;
  label: string;
  reqs: readonly { req: Requirement; source: string; met: boolean }[];
  exps: readonly { source: string; Quantity: number }[];
  levelText: string;
  modifierSource?: string;
  canIncrease: boolean;
  canDecrease: boolean;
  increaseTitle: string;
  decreaseTitle: string;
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
  protected readonly details = disclosure(true);

  protected labelParts(label: string): string[] {
    return label.match(/[^/]+\/?|\//g) ?? [label];
  }
}
