import { describe, expect, it } from 'vitest';
import { Rules } from './rules';
import { bundledRules } from './rules-files';
import { evaluate } from './evaluate';

// A Time of War transcript: Stage 1 lines 1713–1896, Stage 2 lines 1911–2273.
const rules = new Rules(bundledRules);
const year = rules.year(3076)!;
const experience = (id: string, stage: number) => rules.modules(year, stage).find(module => module.Id === id)!.Experience;
const choose = { subskill: { Choose: true as const } };
const affiliation = { subskill: { Bind: 'affiliation' } };

describe('core childhood modules against source awards', () => {
  it('keeps Born Mercenary Brat core rules outside the verified 2750 snapshot', () => {
    for (const y of [2699, 2749, 2751, 3076, 3131, 3132]) {
      const module = rules.modules(rules.year(y)!, 1).find(item => item.Id === 'module-1:born-mercenary-brat')!;
      expect(module.Cost).toBe(270);
      expect(module.Experience).toContainEqual({ Stat: 'trait:reputation', Quantity: -50 });
    }
    const historical = rules.modules(rules.year(2750)!, 1).find(item => item.Id === 'module-1:born-mercenary-brat')!;
    expect(historical.Cost).toBe(220);
    expect(historical.Experience).toContainEqual({ Stat: 'trait:reputation', Quantity: -100 });
  });

  it('keeps the two conflicting Dark Age Stage 2 packages separately selectable', () => {
    const module = rules.modules(year, 2).find(item => item.Id === 'module-2:mercenary-brat')!;
    const options = module.Options.filter(option => evaluate(option.Prereq!, { registry: rules.tags, tags: [], known: 'all', years: { campaign: 3131 } }) === true);
    expect(options.map(option => option.Cost)).toEqual([575, 575]);
    expect(options.map(option => option.Citation)).toMatchObject([
      { Book: 'book:era-report-3145', Page: 193 },
      { Book: 'book:era-digest-dark-age', Page: 27 }
    ]);
    expect(options[0].Experience).toEqual([{ Stat: 'attribute:edge', Quantity: -25 }]);
    expect(options[1].Experience).toEqual([{ Stat: 'trait:reputation', Quantity: -25 }]);
    for (const campaign of [3100, 3132, 3145]) expect(module.Options.filter(option => evaluate(option.Prereq!, { registry: rules.tags, tags: [], known: 'all', years: { campaign } }) === true)).toHaveLength(0);
    const historical = rules.modules(rules.year(2750)!, 2).find(item => item.Id === 'module-2:mercenary-brat')!;
    expect(historical.Cost).toBe(550);
    expect(historical.Experience).toContainEqual({ Stat: 'attribute:edge', Quantity: -50 });
  });

  it('restricts Dark Age Adolescent Warfare by campaign year and origin', () => {
    const module = rules.modules(year, 2).find(item => item.Id === 'module-2:adolescent-warfare')!;
    for (const campaign of [3100, 3131, 3132]) {
      const result = evaluate(module.Prereq!, { registry: rules.tags, tags: ['subaffiliation:crucis-march'], known: 'all', years: { campaign } });
      expect(result).toBe(campaign !== 3131);
    }
  });
  it('includes Fit in the Fugitives trait choice', () => {
    const choice = experience('module-1:fugitives', 1).find(entry => 'Or' in entry && entry.Quantity === 100);
    expect(choice && 'Or' in choice && choice.Or.map(ref => ref.Stat)).toEqual([
      'trait:combat-sense', 'trait:fit', 'trait:good-hearing', 'trait:good-vision',
      'trait:patient', 'trait:thick-skinned', 'trait:toughness'
    ]);
  });

  it('includes the Slave fixed traits and correct Stealth award', () => {
    expect(experience('module-1:slave', 1)).toEqual(expect.arrayContaining([
      { Stat: 'trait:illiterate', Quantity: -90 }, { Stat: 'trait:patient', Quantity: 100 },
      { Stat: 'trait:reputation', Quantity: -100 }, { Stat: 'skill:stealth', Quantity: 15 }
    ]));
  });

  it('awards Stage 1 Street Running and War Orphan traumatic memories', () => {
    expect(experience('module-1:street', 1)).toContainEqual({ Stat: 'skill:running', Quantity: 10 });
    expect(experience('module-1:war-orphan', 1)).toContainEqual({
      Stat: 'trait:compulsion', Params: { trigger: 'Traumatic Memories' }, Quantity: -100
    });
  });

  it('uses the White Collar Wealth and Protocol awards without a Technician choice', () => {
    const entries = experience('module-1:white-collar', 1);
    expect(entries).toEqual(expect.arrayContaining([
      { Stat: 'trait:wealth', Quantity: 100 }, { Stat: 'skill:protocol', Params: affiliation, Quantity: 5 }
    ]));
    expect(entries.some(entry => 'Or' in entry && entry.Or.some(ref => ref.Stat === 'skill:technician'))).toBe(false);
  });

  it('uses the source Survival award for Adolescent Warfare', () => {
    expect(experience('module-2:adolescent-warfare', 2)).toContainEqual({ Stat: 'skill:survival', Params: choose, Quantity: 25 });
  });

  it('uses the source Streetwise award for High School', () => {
    expect(experience('module-2:high-school', 2)).toContainEqual({ Stat: 'skill:streetwise', Params: affiliation, Quantity: 20 });
  });

  it('includes both Mercenary Brat languages and the source MedTech and Streetwise awards', () => {
    const entries = experience('module-2:mercenary-brat', 2);
    expect(entries).toEqual(expect.arrayContaining([
      { Stat: 'skill:language', Params: choose, Quantity: 30 },
      { Stat: 'skill:language', Params: choose, Quantity: 20 },
      { Stat: 'skill:medtech', Params: { subskill: 'general' }, Quantity: 10 },
      { Stat: 'skill:streetwise', Params: choose, Quantity: 50 }
    ]));
  });

  it('uses the Stage 2 Street Willpower award without the extra Scrounge award', () => {
    const entries = experience('module-2:street', 2);
    expect(entries).toContainEqual({ Stat: 'attribute:willpower', Quantity: 10 });
    expect(entries.some(entry => 'Stat' in entry && entry.Stat === 'skill:scrounge')).toBe(false);
  });
});
