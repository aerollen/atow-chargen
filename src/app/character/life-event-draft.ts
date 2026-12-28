import { LifeEventModifiers } from './life-event-modifiers';
import { SavedLifeEvent, SavedShare } from './saved';
import { LifeEventRoll, SuggestedModifier } from '../rules-engine/life-events';
import { LifeEventOutcome } from '../rules-engine/rules-data';

/** A life-event roll, rerolls and modifier selection. */
export class LifeEventDraft {
  readonly modifiers = new LifeEventModifiers();
  roll = 0;
  rerolls = 0;

  constructor(private readonly dice: number, private readonly rollDie: () => number) {}

  rollInitial(): void {
    this.roll = this.rollDice();
  }

  reroll(): void {
    if (this.modifiers.accepted || this.modifiers.incomplete) return;
    this.roll = this.rollDice();
    this.rerolls++;
  }

  /** Whether the roll's modifiers and share allocation are complete. */
  isComplete(sharesComplete: boolean): boolean {
    return this.roll > 0 && !this.modifiers.incomplete && sharesComplete;
  }

  /** The outcome and XP for this stage, including its applied modifiers. */
  result(outcomes: readonly LifeEventOutcome[], stage: number, suggested: readonly SuggestedModifier[]): LifeEventRoll {
    return new LifeEventRoll(outcomes, stage, this.roll, this.modifiers.applied(suggested));
  }

  /** Save the roll and selected XP shares. */
  snapshot(suggested: readonly SuggestedModifier[], shares: SavedShare[]): SavedLifeEvent {
    return { roll: this.roll, rerolls: this.rerolls, ...this.modifiers.snapshot(suggested), shares };
  }

  /** Restore the roll and modifiers without rolling. */
  restore(saved: SavedLifeEvent): void {
    this.restoreRoll(saved);
    this.modifiers.restore(saved);
  }

  restoreRoll(saved: Pick<SavedLifeEvent, 'roll' | 'rerolls'>): void {
    this.roll = saved.roll;
    this.rerolls = saved.rerolls;
  }

  private rollDice(): number {
    let total = 0;
    for (let die = 0; die < this.dice; die++) total += this.rollDie();
    return total;
  }
}
