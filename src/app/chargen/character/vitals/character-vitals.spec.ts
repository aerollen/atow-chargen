import { describe, expect, it } from 'vitest';
import { testRules } from '../../../rules-engine/testing/fixtures';
import { CharacterVitals } from './character-vitals';

describe('starting XP and vitals restoration', () => {
  it('enforces minimum starting XP and round-trips vitals', () => {
    const vitals = new CharacterVitals(testRules().vitals);
    vitals.setStartingXp(1000);
    expect(vitals.startingXp).toBe(testRules().vitals.TargetExperience);

    vitals.name = 'Natasha';
    const saved = vitals.snapshot();
    const restored = new CharacterVitals(testRules().vitals);
    restored.restore(saved);
    expect(restored.name).toBe('Natasha');
  });
});
