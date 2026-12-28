import { signal } from '@angular/core';

/** Keep a panel open while toggling is unavailable, preserving the player's preference. */
export class Disclosure {
  private readonly preferred;

  constructor(initial: boolean, readonly canToggle: () => boolean = () => true) {
    this.preferred = signal(initial);
  }

  readonly expanded = (): boolean => this.preferred() || !this.canToggle();

  readonly indicator = (): '▾' | '▸' => this.expanded() ? '▾' : '▸';

  readonly toggle = (): void => {
    if (this.canToggle()) this.preferred.update(value => !value);
  };
}

export function disclosure(initial: boolean, canToggle = () => true): Disclosure {
  return new Disclosure(initial, canToggle);
}
