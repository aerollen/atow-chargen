import { SingleChoice } from '../model';

/** Domain model for an `Or` experience choice across one or more options. */
export class OrExpChoice<T> implements SingleChoice<T> {
  private choice?: T;

  constructor(readonly options: readonly T[]) {
    if (options.length === 1) this.choice = options[0];
  }

  select(option: T | undefined): void {
    this.choice = option !== undefined && this.options.includes(option) ? option : undefined;
  }

  selected(): T | undefined {
    return this.choice;
  }

  isComplete(): boolean {
    return this.choice !== undefined;
  }
}
