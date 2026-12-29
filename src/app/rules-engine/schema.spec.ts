import { RulesFileError, RulesParser } from './parse';
import { bundledRules } from './rules-files';
import { rulesSchemas } from './schema';
import { testRulesFiles, testWorld } from './testing/fixtures';

describe('ratings and costs', () => {
  it('validates skill ratings and skill-dependent trait costs', () => {
    const parser = new RulesParser(rulesSchemas(bundledRules));
    const check = (extra: object) => parser.problems('catalog', {
      ...bundledRules.catalog,
      Stats: [{ Id: 'skill:example', Label: 'Example', ...extra }]
    });
    const complexity = { ActionType: 'Complex', TrainingLevel: 'Basic' };
    expect(check({ Skill: { Attributes: ['attribute:intelligence'], Complexity: complexity } })).toEqual([]);
    expect(check({ Skill: { Attributes: ['attribute:unknown'], Complexity: complexity } })).not.toEqual([]);
    const rating = (Complexity: object | string) => check({ Skill: { Attributes: ['attribute:intelligence'], Complexity } });
    expect(rating('CB')).not.toEqual([]);
    expect(rating({ ActionType: 'Fast', TrainingLevel: 'Basic' })).not.toEqual([]);
    expect(rating({ ActionType: 'Simple', TrainingLevel: 'Expert' })).not.toEqual([]);
    expect(rating({ ActionType: 'Simple' })).not.toEqual([]);
    expect(rating({ TrainingLevel: 'Advanced' })).not.toEqual([]);
    expect(check({ Skill: { Attributes: ['attribute:intelligence'], Complexity: complexity,
      AdvancedTier: { Attributes: ['attribute:intelligence', 'attribute:dexterity'],
        Complexity: { ActionType: 'Complex', TrainingLevel: 'Advanced' } } } })).toEqual([]);
    expect(check({ LevelsBySkill: { Basic: [3], Advanced: [5], Tiered: [5] } })).toEqual([]);
    expect(check({ LevelsBySkill: { Basic: [3], Advanced: [5] } })).not.toEqual([]);
  });
});

describe('invalid data', () => {
  describe('flag mistakes in', () => {
    const parser = new RulesParser(rulesSchemas(testRulesFiles));
    const { Vitals, Stages } = testRulesFiles.defaults;
    const experience = (...entries: unknown[]) => parser.problems('defaults', { Experience: entries, Vitals, Stages });
    const requirement = (prereq: unknown) => parser.problems('defaults', { Experience: [], Prereq: prereq, Vitals, Stages });

    it('permits only nonempty distinct listed choices for open parameters', () => {
      const entry = (Choose: string[]) => ({ Stat: 'skill:lore', Params: { subskill: { Choose } }, Quantity: 10 });
      expect(experience(entry(['German', 'Swedish']))).toEqual([]);
      expect(experience(entry([]))).not.toEqual([]);
      expect(experience(entry(['German', 'German']))).not.toEqual([]);
      expect(experience({ Stat: 'skill:craft', Params: { subskill: { Choose: ['wood'] } }, Quantity: 10 })).not.toEqual([]);
    });

    it('nothing when the data is right', () => {
      expect(experience(
        { Stat: 'attribute:might', Quantity: 100 },
        { Stat: 'skill:craft', Params: { subskill: 'wood', speciality: 'Boats' }, Quantity: 10 },
        { Stat: 'skill:lore', Params: { subskill: { Choose: 'History of {}' } }, Quantity: 10 },
        { Stat: 'skill:lore', Params: { subskill: { Bind: 'home' } }, Quantity: 10 },
        { Stat: 'trait:knack', Params: { skill: 'skill:running' }, Quantity: 10 },
        { Or: [{ Stat: 'attribute:might' }, { Stat: 'attribute:wit' }], Quantity: 5 },
        { Pick: { Count: 1, Options: [{ Stat: 'skill:running', Limit: 20 }, { AnyOf: 'trait' }] }, Quantity: 5 },
        { Stat: 'trait:fortune', Quantity: 50, If: { Tag: 'origin:coast' } }
      )).toEqual([]);
      expect(requirement({ And: [
        { Stat: 'skill:running', Op: '>=', Level: 1 },
        { Sum: [{ Stat: 'attribute:might' }, { Stat: 'attribute:wit' }], Op: '>=', Level: 5 },
        { Or: [{ Tag: 'origin:coast' }, { Not: { Tag: 'origin:hills' } }], Count: 1 },
        { If: [{ Tag: 'origin:coast' }], Then: [{ Stat: 'trait:fortune', Op: '<=', Exp: 0 }] }
      ] })).toEqual([]);
    });

    it('a misspelt key', () => {
      expect(experience({ Stat: 'attribute:might', Quantiy: 100 })).not.toEqual([]);
      expect(requirement({ Stat: 'attribute:might', Op: '>=', Levle: 3 })).not.toEqual([]);
    });

    it('an unknown stat, parameter or option', () => {
      expect(experience({ Stat: 'attribute:mihgt', Quantity: 100 })).not.toEqual([]);
      expect(experience({ Stat: 'skill:running', Params: { subskill: 'fast' }, Quantity: 10 })).not.toEqual([]);
      expect(experience({ Stat: 'skill:craft', Params: { subskill: 'stone' }, Quantity: 10 })).not.toEqual([]);
    });

    it('a parameter a stat needs but lacks', () => {
      expect(experience({ Stat: 'trait:vow', Quantity: 10 })).not.toEqual([]);
    });

    it('a template where the value must be one of a list', () => {
      expect(experience({ Stat: 'skill:craft', Params: { subskill: { Choose: 'Fine {}' } }, Quantity: 10 })).not.toEqual([]);
    });

    it('a reference to a stat of the wrong kind', () => {
      expect(experience({ Stat: 'trait:knack', Params: { skill: 'attribute:might' }, Quantity: 10 })).not.toEqual([]);
    });

    it('an unknown binding, kind or tag', () => {
      expect(experience({ Stat: 'skill:lore', Params: { subskill: { Bind: 'away' } }, Quantity: 10 })).not.toEqual([]);
      expect(experience({ Set: { Options: [{ AnyOf: 'feat' }] }, Quantity: 10 })).not.toEqual([]);
      expect(requirement({ Tag: 'origin:coastal' })).not.toEqual([]);
    });

    it('checks the condition, child awards and Restore year in module timelines', () => {
      const problems = (Experience: unknown[], Restore: unknown = 1) => parser.problems('modules', {
        Modules: [{ Id: 'module-1:camp', Stage: 1, Timeline: [
          { From: 1, Add: { Label: 'Camp', Cost: 10, Duration: 2, Experience } },
          { From: 5, Remove: true }, { From: 10, Restore }
        ] }]
      });
      const group = { If: { Tag: 'origin:coast' }, Experience: [{ Stat: 'attribute:might', Quantity: 5 }] };
      expect(problems([group])).toEqual([]);
      expect(problems([group], '1')).not.toEqual([]);
      expect(problems([{ ...group, If: { Tag: 'origin:missing' } }])).not.toEqual([]);
      expect(problems([{ ...group, Experience: [] }])).not.toEqual([]);
      expect(problems([{ ...group, Experience: [{ Stat: 'attribute:might' }] }])).not.toEqual([]);
    });

    it('a timeline whose first change leaves out a key the entity needs', () => {
      const modules = (set: object) => parser.problems('modules', {
        Modules: [{ Id: 'module-1:camp', Stage: 1, Timeline: [{ From: 1, Add: set }, { From: 5, Remove: true }] }]
      });
      expect(modules({ Label: 'Camp', Cost: 10, Duration: 2, Experience: [] })).toEqual([]);
      expect(modules({ Label: 'Camp', Cost: 10, Experience: [] })).not.toEqual([]);
    });
  });
});

describe('loading', () => {
  it('are what loading checks the rule files against', () => {
    const parser = new RulesParser(rulesSchemas(testWorld));
    expect(parser.parse(testWorld)).toEqual(testWorld);
    const broken = { ...testWorld, books: { Books: [{ Id: 'book:core' }] } };
    expect(() => parser.parse(broken)).toThrow(RulesFileError);
    try { parser.parse(broken); } catch (error) {
      expect(error instanceof RulesFileError && error.problems).toEqual(['books /Books/0 must have required property \'Label\'']);
    }
  });
});
