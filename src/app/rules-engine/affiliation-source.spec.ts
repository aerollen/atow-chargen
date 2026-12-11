import { describe, expect, it } from 'vitest';
import { Rules } from './rules';
import { bundledRules } from './rules-files';

// A Time of War transcript 455–492, 606–655; Era Reports 3052 and 3062 affiliation sections.
const rules = new Rules(bundledRules);
const affiliation = (id: string, year: number) => rules.affiliations(rules.year(year)!).find(item => item.Id === `affiliation:${id}`)!;
const sub = (id: string, year: number) => affiliation('federated-suns', year).Subaffiliations.find(item => item.Id === `subaffiliation:${id}`)!;

describe('affiliation source boundaries', () => {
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
