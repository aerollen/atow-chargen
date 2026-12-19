import { signal } from '@angular/core';

/** Keep a panel open while toggling is unavailable, preserving the player's preference. */
export function disclosure(initial: boolean, canToggle = () => true) {
  const preferred = signal(initial);
  const expanded = () => preferred() || !canToggle();

  return {
    canToggle,
    expanded,

    indicator: () => expanded() ? '▾' : '▸',

    toggle() {
      if (canToggle()) preferred.update(value => !value);
    },
  };
}
