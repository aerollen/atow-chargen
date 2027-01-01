import { describe, expect, it } from 'vitest';
import { LifeEventDraft } from './life-event-draft';

describe('life event completion', () => {
  it('reports completion from modifiers and share allocation state', () => {
    const draft = new LifeEventDraft(2, () => 4);
    draft.rollInitial();

    expect(draft.isComplete(true)).toBe(true);
    expect(draft.isComplete(false)).toBe(false);
  });
});
