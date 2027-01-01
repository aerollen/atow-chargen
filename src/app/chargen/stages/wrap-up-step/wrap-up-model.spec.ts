import { describe, expect, it } from 'vitest';
import { WrapUp } from './wrap-up-model';

describe('XP adjustments and restoration', () => {
  it('tracks XP adjustments and round-trips through snapshot and restore', () => {
    const wrapUp = new WrapUp();
    wrapUp.addAdjustment({ Stat: 'attr:str', Quantity: 25 });
    expect(wrapUp.adjustments).toEqual([{ Stat: 'attr:str', Quantity: 25 }]);

    const saved = wrapUp.snapshot();
    const restored = new WrapUp();
    restored.restore(saved);
    expect(restored.adjustments).toEqual([{ Stat: 'attr:str', Quantity: 25 }]);
  });
});
