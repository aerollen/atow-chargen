import type { TimelineChange, TimelineEvent } from './rules-data';
import type { Year } from './year';

/**
 * An entity as it stands in a given year: its events up to that year, applied
 * in order. Restore follows an earlier state without replaying the intervening gap.
 */
export function at<T extends object>(events: readonly TimelineEvent<T>[], year: Year): T | undefined {
  let target: number = year;
  const changes: TimelineChange<T>[] = [];
  for (let i = events.length - 1; i >= 0; i--) {
    const event = events[i];
    if (event.From > target) continue;
    if ('Remove' in event) return undefined;
    if ('Add' in event) return changes.reduceRight(changed<T>, event.Add);
    if ('Restore' in event) target = event.Restore;
    else changes.push(event);
  }
  return undefined;
}

/** Only Add and Set introduce definitions to validate or index. */
export function eventInfo<T extends object>(event: TimelineEvent<T>): Partial<T> | undefined {
  if ('Add' in event) return event.Add;
  if ('Remove' in event || 'Restore' in event) return undefined;
  return event.Set;
}

function changed<T extends object>(state: T, change: TimelineChange<T>): T {
  const next: T = { ...state, ...change.Set };
  for (const key of change.Unset ?? []) delete next[key];
  return next;
}

/** Problems with an event list's shape: order, and events that don't fit whether the entity is available. */
export function checkTimeline<T extends object>(
  events: readonly TimelineEvent<T>[],
  required: readonly (keyof T)[],
  where: string
): string[] {
  const problems: string[] = [];
  if (!events.length) return [`${where}: has no timeline events`];
  if (!('Add' in events[0])) problems.push(`${where}: the first event must be an Add`);
  let present = false;
  events.forEach((event, index) => {
    if (index > 0 && event.From <= events[index - 1].From) {
      problems.push(`${where}: event ${index} (${event.From}) is not after the one before it`);
    }
    if ('Remove' in event) {
      if (!present) problems.push(`${where}: removes in ${event.From} while not available`);
      present = false;
    } else if ('Restore' in event) {
      if (present) problems.push(`${where}: restores in ${event.From} while already available; use Set`);
      const source = events.slice(0, index).reverse().find(previous => previous.From <= event.Restore);
      if (event.Restore >= event.From || !source || 'Remove' in source)
        problems.push(`${where}: cannot restore ${event.Restore} in ${event.From}; expected an earlier available year`);
      present = true;
    } else if ('Add' in event) {
      if (present) problems.push(`${where}: adds in ${event.From} while already available; use Set`);
      const missing = required.filter(key => event.Add[key] === undefined);
      if (missing.length) problems.push(`${where}: becomes available in ${event.From} without ${missing.join(', ')}`);
      present = true;
    } else if (!present && index > 0) {
      problems.push(`${where}: changes in ${event.From} while not available; use Add`);
    }
  });
  return problems;
}
