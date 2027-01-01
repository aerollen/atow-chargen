import { Award, Bindings } from '../rules-engine/experience';
import { Requirement } from '../rules-engine/rules-data';
import { TagId } from '../rules-engine/tags/tags';

/** Any choice or allocation model that reports whether it is complete. */
export interface Completable {
  isComplete(): boolean;
}

/** Any domain model that can serialize to and restore from a snapshot. */
export interface Snapshotable<T> {
  snapshot(): T;
  restore(saved: T): void;
}

/** Any domain model exposing a named accessor for derived values. */
export type Source<K extends string, T> = Record<K, () => T>;

export interface AwardSource extends Source<'awards', Award[]> {}

export interface RequirementSource extends Source<'reqs', Requirement[]> {}

export interface TagSource extends Source<'tags', TagId[]> {}

export interface BindingSource extends Source<'bindings', Bindings> {}

/** A completable single-item selection. */
export interface SingleChoice<T> extends Completable {
  select(value: T | undefined): void;
  selected(): T | undefined;
}

/** A completable keyed-value setter. */
export interface KeyedSetter<K, V> extends Completable {
  set(key: K, value: V): void;
}

/** Keyed single-entry memoization helper. */
export class Cached<T> {
  private entry?: { key: string; value: T };

  get(keyParts: readonly unknown[], compute: () => T): T {
    const key = JSON.stringify(keyParts);
    if (this.entry?.key !== key) {
      this.entry = { key, value: compute() };
    }
    return this.entry.value;
  }
}
