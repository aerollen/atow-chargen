import { describe, expect, it } from 'vitest';
import { Rules } from './rules';
import { bundledRules } from './rules-files';

// A Time of War transcript 455–492, 606–655; Era Reports 3052 and 3062 affiliation sections.
const rules = new Rules(bundledRules);
const affiliation = (id: string, year: number) => rules.affiliations(rules.year(year)!).find(item => item.Id === `affiliation:${id}`)!;
const sub = (id: string, year: number) => affiliation('federated-suns', year).Subaffiliations.find(item => item.Id === `subaffiliation:${id}`)!;

describe('affiliation source boundaries', () => {
  it('selects Capellan Dark Age packages by campaign age, not affiliation choice year', () => {
    const capellan = (birth: number, campaign: number, choice: number) => rules.affiliations(rules.year(choice)!, { birthYear: rules.year(birth)!, campaignYear: rules.year(campaign)! }).find(a => a.Id === 'affiliation:capellan-confideration')!;
    expect(capellan(3086, 3135, 3086).Cost).toBe(50);
    expect(capellan(3085, 3135, 3085).Cost).toBe(150);
    expect(capellan(3090, 3134, 3090).Subaffiliations.some(a => a.Id === 'subaffiliation:chesterton-commonality')).toBe(false);
    expect(capellan(3090, 3135, 3090).Subaffiliations.some(a => a.Id === 'subaffiliation:chesterton-commonality')).toBe(true);
    expect(capellan(3048, 3097, 3048).Cost).toBe(100);
  });
  it('uses the 3145 Capellan primary package at the existing timeline boundary', () => {
    const before = affiliation('capellan-confideration', 3144);
    const current = affiliation('capellan-confideration', 3145);
    expect(before.Cost).toBe(150);
    expect(current.Cost).toBe(50);
    expect(current.Experience).toEqual([
      { Stat: 'attribute:edge', Quantity: 15 },
      { Stat: 'trait:connections', Quantity: 15 },
      { Stat: 'trait:wealth', Quantity: 15 },
      { Or: ['French', 'German', 'Hindi', 'Russian'].map(subskill => ({ Stat: 'skill:language', Params: { subskill } })), Quantity: 15 },
      { Stat: 'skill:negotiation', Quantity: 10 },
      { Or: ['FedSuns', 'Repub. o/t Sphere'].map(subskill => ({ Stat: 'skill:protocol', Params: { subskill } })), Quantity: 10 }
    ]);
    expect(current.SecondaryLanguages).toEqual(['English', 'French', 'German', 'Hindi', 'Russian'].map(subskill => ({ Stat: 'skill:language', Params: { subskill } })));
  });
  it('uses the core Combine package and Pesht substitutions across the invasion eras', () => {
    for (const [year, hatred] of [[3048, 'Hatred of Lyran Commonwealth'], [3051, 'Hatred of Lyran Commonwealth'], [3052, 'Hatred of Clans'], [3053, 'Hatred of Federated Commonwealth'], [3061, 'Hatred of Federated Commonwealth'], [3062, 'Hatred of Clans'], [3076, 'Hatred of Clans']] as const) {
      const base = affiliation('draconis-combine', year);
      expect(base.Cost).toBe(150);
      expect(base.Experience).toEqual(affiliation('draconis-combine', 3076).Experience);
      expect(base.FlexibleExperience).toEqual(affiliation('draconis-combine', 3076).FlexibleExperience);
      const pesht = base.Subaffiliations.find(item => item.Id === 'subaffiliation:pesht-district')!;
      expect(pesht.Experience).toEqual(affiliation('draconis-combine', 3076).Subaffiliations.find(item => item.Id === 'subaffiliation:pesht-district')!.Experience.map(item =>
        'Params' in item && item.Params?.['trigger'] === 'Hatred of Clans' ? { ...item, Params: { trigger: hatred } } : item));
    }
  });
  it('offers St. Ives at the source-specific total costs through 3062', () => {
    const compact = (year: number) => affiliation('capellan-confideration', year).Subaffiliations.find(item => item.Id === 'subaffiliation:st-ives-compact');
    for (const year of [3048, 3052]) expect(compact(year)?.Cost).toBe(125);
    for (const year of [3053, 3062]) expect(compact(year)?.Cost).toBe(150);
    expect(compact(3063)).toBeUndefined();
    expect(compact(3053)?.Experience).toEqual(compact(3052)?.Experience);
  });
  it('matches the core Combine subaffiliation awards', () => {
    const items = affiliation('draconis-combine', 3076).Subaffiliations;
    const xp = (id: string) => items.find(item => item.Id === `subaffiliation:${id}`)!.Experience;
    expect(xp('azami')).toContainEqual({ Stat: 'skill:language', Params: { subskill: 'Japanese' }, Quantity: 10 });
    expect(xp('dieron-district')).toContainEqual({ Stat: 'trait:compulsion', Params: { trigger: 'Xenophobia' }, Quantity: -50 });
    expect(xp('pesht-district')).toEqual([
      { Stat: 'attribute:willpower', Quantity: 10 },
      { Stat: 'attribute:edge', Quantity: -25 },
      { Stat: 'trait:compulsion', Params: { trigger: 'Hatred of Clans' }, Quantity: -100 },
      { Stat: 'trait:connections', Quantity: 40 },
      { Stat: 'trait:wealth', Quantity: 50 },
      { Stat: 'skill:martial-arts', Quantity: 10 },
      { Stat: 'skill:melee-weapons', Quantity: 15 },
      { Stat: 'skill:protocol', Params: { subskill: { Bind: 'affiliation' } }, Quantity: 10 },
      { Stat: 'skill:streetwise', Params: { subskill: { Bind: 'affiliation' } }, Quantity: 10 }
    ]);
  });
  it('matches the 2750 Rasalhague traits', () => {
    const xp = affiliation('draconis-combine', 2750).Subaffiliations.find(item => item.Id === 'subaffiliation:rasalhague-district')!.Experience;
    expect(xp).toContainEqual({ Stat: 'trait:compulsion', Params: { trigger: 'Xenophobia' }, Quantity: 50 });
    expect(xp).toContainEqual({ Or: [
      { Stat: 'trait:compulsion', Params: { trigger: 'Hatred of House Kurita' } },
      { Stat: 'trait:compulsion', Params: { trigger: 'Hatred of House Steiner' } }
    ], Quantity: -25 });
  });
  it('offers Victoria throughout the early invasion era with its source package', () => {
    const victoria = (year: number) => affiliation('capellan-confideration', year).Subaffiliations.find(item => item.Id === 'subaffiliation:victoria-commonality');
    expect(victoria(3047)).toBeUndefined();
    for (const year of [3048, 3052, 3053, 3062]) {
      expect(victoria(year)?.Experience).toEqual([
        { Stat: 'attribute:willpower', Quantity: 35 },
        { Stat: 'trait:connections', Quantity: 50 },
        { Stat: 'trait:wealth', Quantity: -50 },
        { Stat: 'skill:language', Params: { subskill: { Choose: true } }, Quantity: 15 },
        { Stat: 'skill:negotiation', Quantity: 10 },
        { Stat: 'skill:martial-arts', Quantity: 15 }
      ]);
    }
  });
  it.each([[3048, 100], [3052, 100], [3053, 125], [3062, 125]] as const)(
    'uses the Capellan replacement cost in %s', (year, cost) => {
      expect(affiliation('capellan-confideration', year).Cost).toBe(cost);
    });
  it('uses the core Capella and Liao awards in 3076', () => {
    const items = affiliation('capellan-confideration', 3076).Subaffiliations;
    const capella = items.find(item => item.Id === 'subaffiliation:capella-commonality')!;
    const liao = items.find(item => item.Id === 'subaffiliation:liao-commonality')!;
    expect(capella.Experience).toContainEqual({ Stat: 'skill:protocol', Params: { subskill: 'FedSuns' }, Quantity: 5 });
    expect(liao.Experience).toContainEqual({ Stat: 'attribute:intelligence', Quantity: 50 });
    expect(liao.Experience).not.toContainEqual({ Stat: 'attribute:edge', Quantity: 50 });
  });
  it('restores the core Federated Suns package and subregions by 3076', () => {
    const base = affiliation('federated-suns', 3076);
    expect(base.Experience).toContainEqual({ Or: [
      { Stat: 'trait:natural-aptitude', Params: { skill: 'skill:protocol' } },
      { Stat: 'trait:natural-aptitude', Params: { skill: 'skill:strategy' } }
    ], Quantity: 100 });
    expect(sub('capellan-march', 3076).Experience).toContainEqual({ Stat: 'attribute:willpower', Quantity: 40 });
    expect(sub('crucis-march', 3076).Experience).toContainEqual({ Stat: 'skill:interest', Params: { subskill: 'FedSuns History' }, Quantity: 15 });
    expect(sub('draconis-march', 3076).Experience).toContainEqual({ Stat: 'trait:connections', Quantity: 20 });
    expect(sub('outback', 3076).Experience).toContainEqual({ Stat: 'attribute:body', Quantity: 150 });
    expect(sub('periphery-march', 3080).Experience).toContainEqual({ Stat: 'attribute:body', Quantity: 150 });
  });
});
