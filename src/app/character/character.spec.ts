import { Character, Option } from './character';

import { describe, expect, it } from 'vitest';
import { testRules } from '../rules-engine/testing/fixtures';

describe('Character', () => {
  it('creates a new character with a name and experience stream', () => {
    const character = new Character({ Option: Option.Create });

    expect(character.Name).toBe('');
    expect(character.Experience).toBeDefined();
  });

  it('keeps starting XP on the character and applies the minimum to edits', () => {
    const character = new Character({ Option: Option.Create });
    character.initializeTargetExperience(5000);
    character.setTargetExperience(2000, 3000);
    expect(character.targetExperience).toBe(3000);
    character.setTargetExperience(NaN, 3000);
    character.initializeTargetExperience(5000);
    expect(character.targetExperience).toBe(3000);
  });

  it('retains its own age when vitals are initialized again', () => {
    const character = new Character({ Option: Option.Create });
    const other = new Character({ Option: Option.Create });
    const limits = testRules().vitals;
    const age = character.initializeAge(limits);
    age.startingAge = 25;
    expect(character.initializeAge(limits)).toBe(age);
    expect(character.initializeAge(limits).startingAge).toBe(25);
    expect(other.initializeAge(limits).startingAge).toBe(20);
  });

  it('keeps rank choices independent between characters', () => {
    const first = new Character({ Option: Option.Create });
    const second = new Character({ Option: Option.Create });
    first.rankTrack = 'officer';
    expect(first.rankTrack).toBe('officer');
    expect(second.rankTrack).toBeUndefined();
  });

  it('keeps external service choices independent between characters', () => {
    const first = new Character({ Option: Option.Create });
    const second = new Character({ Option: Option.Create });
    first.joinedExternalService = true;
    expect(first.joinedExternalService).toBe(true);
    expect(second.joinedExternalService).toBe(false);
  });

  it('keeps archetype choices independent between characters', () => {
    const first = new Character({ Option: Option.Create });
    const second = new Character({ Option: Option.Create });
    first.archetype = 'archetype:hero';
    expect(first.archetype).toBe('archetype:hero');
    expect(second.archetype).toBeUndefined();
  });
});
