import { Affiliation } from '../chargen/stages/affiliation';
import { Character, Option } from './character';

import { describe, expect, it } from 'vitest';
import { testRules } from '../rules-engine/testing/fixtures';

describe('character state', () => {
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

describe('affiliation resolution', () => {
  it('resolves currentAffiliation, affiliationExperience, and sourcedBaseAwards across stages', () => {
    const rules = testRules();
    const start = rules.year(rules.years.earliest)!;
    const [north, south] = rules.affiliations(start);
    const birthAff = new Affiliation(north);
    const changedAff = new Affiliation(south);
    const character = new Character({ Option: Option.Create });
    character.joinedExternalService = true;

    const stageZero = {
      title: 'Stage 0',
      currentAffiliation: birthAff,
      affiliationExperience: [{ Stat: 'attr:str' as const, Quantity: 100 }],
      experience: [{ Stat: 'attr:bod' as const, Quantity: 100 }],
      selectedPhenotype: false,
      phenotypeAward: [],
    };
    const stages = [{
      stage: 1,
      title: 'Stage 1',
      affiliation: birthAff,
      currentAffiliation: changedAff,
      affiliationExperience: [{ Stat: 'attr:dex' as const, Quantity: 100 }],
      experience: [{ Stat: 'skill:perception' as const, Quantity: 20 }],
      grantedTags: [],
    }];

    expect(character.currentAffiliation(stageZero, stages)).toBe(changedAff);
    expect(character.affiliationExperience(rules, stageZero, stages, true)).toEqual(
      expect.arrayContaining([{ Stat: 'trait:reputation', Quantity: -100 }]),
    );
    expect(character.sourcedBaseAwards(rules, stageZero, stages, true)).toEqual(
      expect.arrayContaining([
        { Stat: 'attr:bod', Quantity: 100, source: 'Stage 0' },
        { Stat: 'skill:perception', Quantity: 20, source: 'Stage 1' },
      ]),
    );
  });
});
