import { describe, expect, it, vi } from 'vitest';
import { Catalog } from './catalog';
import {
  applicable, bindExperience, bindRequirement, expandExperience, expandOptions, experienceTotal, fieldExperience, fillTemplate,
  negate, openParams, paramOptions, toAward, withParam
} from './experience';
import { Experience } from './rules-data';
import { TagRegistry } from './tags/tags';
import { testCatalog } from './testing/fixtures';

const catalog = new Catalog(testCatalog);
const registry = new TagRegistry([{ Id: 'origin:coast', Label: 'Coast' }, { Id: 'origin:hills', Label: 'Hills' }]);

it('keeps grouped awards in place and excludes the entire group when its condition fails', () => {
  const award = { Stat: 'skill:lore', Quantity: 10 } as const;
  const group: Experience[] = [{ Or: [{ Stat: 'skill:lore' }, { Stat: 'skill:running' }], Quantity: 15 }, { ...award, Quantity: -5 }];
  const entries = bindExperience(expandExperience([award, { If: { And: [{ Tag: 'origin:coast' }] }, Experience: group }, award]), {});
  const registry = new TagRegistry([{ Id: 'origin:coast', Label: 'Coast' }, { Id: 'origin:hills', Label: 'Hills' }]);
  const evaluations = vi.spyOn(registry, 'count');
  expect(applicable(entries, { registry, tags: ['origin:coast'], known: 'all' })).toEqual([award, ...group, award]);
  expect(evaluations).toHaveBeenCalledTimes(1);
  expect(applicable(entries, { registry, tags: ['origin:hills'], known: 'all' })).toEqual([award, award]);
  expect(applicable(entries, { registry, tags: [], known: new Set() })).toEqual([award, award]);
});

it('requires both the group and award conditions', () => {
  const award = { Stat: 'skill:running', Quantity: 10 } as const;
  const entries = expandExperience([{ If: { Tag: 'origin:coast' }, Experience: [
    { ...award, If: { Tag: 'origin:hills' } }
  ] }]);
  expect(applicable(entries, { registry, tags: ['origin:coast'], known: 'all' })).toEqual([]);
  expect(applicable(entries, { registry, tags: ['origin:hills'], known: 'all' })).toEqual([]);
  expect(applicable(entries, { registry, tags: ['origin:coast', 'origin:hills'], known: 'all' })).toEqual([award]);
});

describe('restricted open choices', () => {
  it('offers only the source-specified values for an open parameter', () => {
    const ref = { Stat: 'skill:lore' as const, Params: { subskill: { Choose: ['German', 'Swedish'] } } };
    const param = openParams(catalog, ref)[0];
    expect(paramOptions(catalog, param.domain)).toEqual([{ Id: 'German', Label: 'German' }, { Id: 'Swedish', Label: 'Swedish' }]);
    expect(catalog.validate(ref, 'test')).toEqual([]);
    expect(catalog.validate({ Stat: 'skill:lore', Params: { subskill: { Choose: [] } } }, 'test')).not.toEqual([]);
    expect(catalog.validate({ Stat: 'skill:lore', Params: { subskill: { Choose: ['German', 'German'] } } }, 'test')).not.toEqual([]);
    expect(catalog.validate({ Stat: 'skill:craft', Params: { subskill: { Choose: ['wood'] } } }, 'test')).not.toEqual([]);
  });
});

describe('bindings', () => {
  it('preserves aggregate limits when binding flexible experience', () => {
    const entry: Experience = { Set: { Options: [{ AnyOf: 'trait' }], GroupLimits: [{ Kind: 'trait', Limit: 80 }] }, Quantity: 160 };
    expect(bindExperience([entry], {})).toEqual([entry]);
  });
  it('fills Bind parameters in requirements, at any depth', () => {
    const bound = bindRequirement({
      And: [
        { Stat: 'skill:lore', Params: { subskill: { Bind: 'home' } }, Op: '>=', Level: 1 },
        { Not: { Sum: [{ Stat: 'skill:lore', Params: { subskill: { Bind: 'home' } } }], Op: '>=', Level: 3 } }
      ]
    }, { home: 'coast' });
    expect(bound).toEqual({
      And: [
        { Stat: 'skill:lore', Params: { subskill: 'coast' }, Op: '>=', Level: 1 },
        { Not: { Sum: [{ Stat: 'skill:lore', Params: { subskill: 'coast' } }], Op: '>=', Level: 3 } }
      ]
    });
  });

  it('fills Bind parameters in every kind of experience entry and its condition', () => {
    const lore = { Stat: 'skill:lore', Params: { subskill: { Bind: 'home' } } } as const;
    const entries: Experience[] = [
      { ...lore, Quantity: 10, If: { ...lore, Op: '>=', Level: 1 } },
      { Or: [lore, { Stat: 'attribute:wit' }], Quantity: 20 },
      { Pick: { Count: 1, Options: [lore, { AnyOf: 'trait' }] }, Quantity: 30 },
      { Set: { Options: [lore] }, Quantity: 40 }
    ];
    const coast = { Stat: 'skill:lore', Params: { subskill: 'coast' } };
    expect(bindExperience(entries, { home: 'coast' })).toEqual([
      { ...coast, Quantity: 10, If: { ...coast, Op: '>=', Level: 1 } },
      { Or: [coast, { Stat: 'attribute:wit' }], Quantity: 20 },
      { Pick: { Count: 1, Options: [coast, { AnyOf: 'trait' }] }, Quantity: 30 },
      { Set: { Options: [coast] }, Quantity: 40 }
    ]);
  });

  it('leaves unknown bindings in place', () => {
    const entry: Experience = { Stat: 'skill:lore', Params: { subskill: { Bind: 'home' } }, Quantity: 10 };
    expect(bindExperience([entry], {})).toEqual([entry]);
  });
});

describe('conditions and totals', () => {
  it('keeps entries whose condition holds, without the condition', () => {
    const entries: Experience[] = [
      { Stat: 'attribute:might', Quantity: 10 },
      { Stat: 'attribute:wit', Quantity: 20, If: { Tag: 'origin:coast' } },
      { Stat: 'trait:fortune', Quantity: 30, If: { Tag: 'origin:hills' } }
    ];
    expect(applicable(entries, { registry, tags: ['origin:coast'], known: 'all' })).toEqual([
      { Stat: 'attribute:might', Quantity: 10 },
      { Stat: 'attribute:wit', Quantity: 20 }
    ]);
  });

  it('counts a Pick once for each stat picked', () => {
    expect(experienceTotal([
      { Stat: 'attribute:might', Quantity: 10 },
      { Pick: { Count: 3, Options: [{ AnyOf: 'skill' }] }, Quantity: 20 }
    ])).toBe(70);
  });

  it('gives every skill of a field the same XP', () => {
    expect(fieldExperience([{ Stat: 'skill:running' }, { Or: [{ Stat: 'attribute:might' }] }], 30)).toEqual([
      { Stat: 'skill:running', Quantity: 30 },
      { Or: [{ Stat: 'attribute:might' }], Quantity: 30 }
    ]);
  });
});

describe('parameters', () => {
  it('lists Choose parameters and required ones left out', () => {
    expect(openParams(catalog, { Stat: 'skill:craft' })).toEqual([
      { name: 'subskill', domain: expect.objectContaining({ Required: true }) }
    ]);
    expect(openParams(catalog, { Stat: 'skill:craft', Params: { subskill: 'wood' } })).toEqual([]);
    expect(openParams(catalog, { Stat: 'trait:vow', Params: { trigger: { Choose: 'Oath to {}' } } })).toEqual([
      { name: 'trigger', domain: expect.anything(), template: 'Oath to {}' }
    ]);
  });

  it('offers options, every stat of a kind for a Ref, and nothing for free text', () => {
    expect(paramOptions(catalog, catalog.param('skill:craft', 'subskill')!)?.map(option => option.Id)).toEqual(['wood', 'metal']);
    expect(paramOptions(catalog, catalog.param('trait:knack', 'skill')!)?.map(option => option.Id))
      .toEqual(['skill:craft', 'skill:lore', 'skill:running']);
    expect(paramOptions(catalog, catalog.param('skill:lore', 'subskill')!)).toBeUndefined();
  });

  it('fills a free-text value into its template', () => {
    expect(fillTemplate({ name: 'trigger', domain: { Open: true }, template: 'Oath to {}' }, 'the crown')).toBe('Oath to the crown');
    expect(fillTemplate({ name: 'trigger', domain: { Open: true } }, 'the crown')).toBe('the crown');
  });

  it('excludes named skills from a kind-wide option', () => {
    const options = expandOptions(catalog, [{ AnyOf: 'skill', Exclude: ['skill:craft'] }]);
    expect(options.some(option => option.Stat === 'skill:craft')).toBe(false);
    expect(options.some(option => option.Stat === 'skill:running')).toBe(true);
  });

  it('makes an award only once every parameter has a value', () => {
    const craft = { Stat: 'skill:craft' } as const;
    expect(toAward(catalog, craft, 20)).toBeUndefined();
    expect(toAward(catalog, { Stat: 'skill:lore', Params: { subskill: { Bind: 'home' } } }, 20)).toBeUndefined();
    expect(toAward(catalog, withParam(craft, 'subskill', 'wood'), 20)).toEqual({ Stat: 'skill:craft', Params: { subskill: 'wood' }, Quantity: 20 });
    expect(toAward(catalog, { Stat: 'attribute:might' }, 20)).toEqual({ Stat: 'attribute:might', Quantity: 20 });
    expect(negate({ Stat: 'attribute:might', Quantity: 20 })).toEqual({ Stat: 'attribute:might', Quantity: -20 });
  });
});

describe('expandOptions', () => {
  it('turns AnyOf into every stat of the kind, keeping limits', () => {
    expect(expandOptions(catalog, [{ Stat: 'attribute:might', Limit: 50 }, { AnyOf: 'trait', Limit: 20 }])).toEqual([
      { Stat: 'attribute:might', Limit: 50 },
      { Stat: 'trait:fortune', Limit: 20 },
      { Stat: 'trait:knack', Limit: 20 },
      { Stat: 'trait:vow', Limit: 20 },
      { Stat: 'trait:rival', Limit: 20 }
    ]);
  });
});
