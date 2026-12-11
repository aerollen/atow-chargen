import { Bindings } from '../../rules-engine/experience';
import { PrimaryAffiliation, Subaffiliation } from '../../rules-engine/rules';
import { TagId } from '../../rules-engine/tags/tags';
import { AffiliationOverlay } from '../../rules-engine/rules-data';

/**
 * An affiliation a character holds: its primary affiliation, and the
 * subaffiliation chosen under it.
 */
export type Affiliation = {
  primary: PrimaryAffiliation,
  subaffiliation?: Subaffiliation,
  overlay?: AffiliationOverlay
};

/** The tags holding an affiliation grants: its id and tags, and its subaffiliation's. */
export function affiliationTags(choice: Affiliation | undefined): TagId[] {
  if (!choice) return [];
  const { primary, subaffiliation, overlay } = choice;
  return [
    primary.Id, ...(primary.Tags ?? []),
    ...(subaffiliation ? [subaffiliation.Id, ...(subaffiliation.Tags ?? [])] : []),
    ...(overlay ? [overlay.Id, ...(overlay.Tags ?? [])] : [])
  ];
}

/** The values the affiliation supplies to `{ Bind }` parameters; the subaffiliation's take precedence. */
export function affiliationBindings(choice: Affiliation | undefined): Bindings {
  return { ...(choice?.primary.Bindings ?? {}), ...(choice?.subaffiliation?.Bindings ?? {}) };
}
