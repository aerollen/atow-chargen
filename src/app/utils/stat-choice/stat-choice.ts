import { KeyedSetter } from '../model';

/** Domain model for stat parameter selections and completion. */
export class StatChoice implements KeyedSetter<string, string | undefined> {
  private readonly values = new Map<string, string>();

  constructor(readonly requiredParams: readonly string[]) {}

  set(param: string, value: string | undefined): void {
    if (value) this.values.set(param, value);
    else this.values.delete(param);
  }

  get(param: string): string | undefined {
    return this.values.get(param);
  }

  isComplete(): boolean {
    return this.requiredParams.every(param => this.values.has(param));
  }
}
