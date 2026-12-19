import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output, signal } from '@angular/core';
import type { Requirement } from '../../../rules-engine/rules-data';

export interface WrapUpStatRow {
  key: string;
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

export interface WrapUpStatRowChange {
  key: string;
  direction: 'increase' | 'decrease';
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
  @Output() readonly adjustment = new EventEmitter<WrapUpStatRowChange>();
  protected readonly collapsed = signal(false);

  protected labelParts(label: string): string[] {
    return label.match(/[^/]+\/?|\//g) ?? [label];
  }
}
