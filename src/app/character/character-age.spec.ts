import { CharacterAge } from './character-age';

describe('age and birth year limits', () => {
  it('preserves birth year when the starting year changes and clamps age', () => {
    const age = new CharacterAge({ earliest: 2400, latest: 3150 }, 16, 3050, 20);
    age.startingYear = 3060;
    expect(age.yearOfBirth).toBe(3030);
    age.yearOfBirth = 1000;
    expect(age.yearOfBirth).toBe(2400);
    age.startingAge = 2;
    expect(age.startingAge).toBe(16);
  });
});
