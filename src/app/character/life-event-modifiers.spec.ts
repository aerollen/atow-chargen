import { describe, expect, it } from 'vitest';
import { LifeEventModifiers } from './life-event-modifiers';
import { LifeEventDraft } from './life-event-draft';
import { bundledRules } from '../rules-engine/rules-files';

describe('LifeEventDraft', () => {
  it('rolls the configured dice, counts rerolls, and restores without rolling', () => {
    const dice = [2, 5, 6, 4, 3];
    const draft = new LifeEventDraft(2, () => dice.shift() ?? 1);
    draft.rollInitial();
    expect(draft.roll).toBe(7);
    draft.reroll();
    expect([draft.roll, draft.rerolls]).toEqual([10, 1]);
    draft.restoreRoll({ roll: 3, rerolls: 2 });
    expect([draft.roll, draft.rerolls, dice.length]).toEqual([3, 2, 1]);
    draft.modifiers.toggleAcceptance([]);
    draft.reroll();
    expect([draft.roll, draft.rerolls]).toEqual([3, 2]);
    expect(dice).toEqual([3]);
  });

  it('restores a frozen roll and evaluates its outcome with the accepted modifiers', () => {
    const draft = new LifeEventDraft(2, () => 1);
    const suggested = [{ label: 'Luck', value: 2 }];
    draft.rollInitial();
    draft.modifiers.toggleAcceptance(suggested);
    const saved = draft.snapshot(suggested, []);
    const restored = new LifeEventDraft(2, () => { throw new Error('unexpected roll'); });
    restored.restore(saved);
    expect(restored.result(bundledRules.lifeEvents.Outcomes, 2, []).finalRoll).toBe(4);
    expect(restored.snapshot([], [])).toEqual(saved);
  });
});

describe('accepting and restoring modifiers', () => {
  it('freezes selected modifiers on acceptance and restores them', () => {
    const modifiers = new LifeEventModifiers();
    const suggested = [{ label: 'Luck', value: 1 }];
    modifiers.applySuggested = false;
    modifiers.select(suggested[0], true);
    modifiers.toggleAcceptance(suggested);
    expect(modifiers.applied([])).toEqual(suggested);
    const saved = modifiers.snapshot(suggested);
    const restored = new LifeEventModifiers();
    restored.restore(saved);
    expect(restored.applied([])).toEqual(suggested);
  });

  it('refuses acceptance while a custom modifier is incomplete', () => {
    const modifiers = new LifeEventModifiers();
    modifiers.applySuggested = false;
    modifiers.addCustom();
    modifiers.toggleAcceptance([]);
    expect(modifiers.accepted).toBe(false);
  });
});
