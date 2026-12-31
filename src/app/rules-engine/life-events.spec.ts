import { describe, expect, it } from 'vitest';
import { LifeEventRoll, lifeEventModifiers, outcomeFor, pointsOnlyEvent, rollRange } from './life-events';
import { LifeEventModifierRule, LifeEventOutcome } from './rules-data';
import { TagRegistry } from './tags/tags';
import { bundledRules } from './rules-files';
import { Rules } from './rules';

it('exposes the modified life-event outcome and its stage XP', () => {
  const outcomes = bundledRules.lifeEvents.Outcomes;
  const roll = new LifeEventRoll(outcomes, 2, -100, []);
  expect(roll.finalRoll).toBe(2);
  expect(roll.outcome).toEqual(outcomeFor(outcomes, 2));
  expect(roll.stageExperience).toBe(roll.outcome.Experience['2']);
  expect(roll.restrictedExperience).toBe(Math.ceil(roll.stageExperience / roll.outcome.Restricted!.Fraction));
  expect(roll.freeExperience + roll.restrictedExperience).toBe(roll.stageExperience);
});

it('applies the points-only column once to starting XP, without inventing fractional rounding', () => {
  const { Outcomes } = bundledRules.lifeEvents;
  expect(Outcomes.map(o => o.PointsOnlyPercent)).toEqual([-20, -15, -10, -5, -2, 0, 2, 5, 10, 15, 20]);
  expect(pointsOnlyEvent(Outcomes, -1, 5000)?.xp).toBe(-1000);
  expect(pointsOnlyEvent(Outcomes, 6, 5001)?.xp).toBe(-100.02);
  expect(pointsOnlyEvent(Outcomes, 7, 7000)?.xp).toBe(0);
  expect(pointsOnlyEvent(Outcomes, 15, 7000)?.xp).toBe(1400);
  expect(pointsOnlyEvent(Outcomes, 6.5, 5000)).toBeUndefined();
});

it('uses only named affiliation categories, not geography, for event modifiers', () => {
  const world = new Rules(bundledRules);
  const year = world.year(3076)!;
  const modifiers = (tags: Parameters<typeof lifeEventModifiers>[1]['tags']) =>
    lifeEventModifiers(world.lifeEventModifiers(year), { registry: world.tags, tags, known: 'all' }, 5000).map(m => m.value);
  const origins = world.affiliations(year);
  expect(origins.map(a => [a.Id, modifiers([a.Id, ...(a.Tags ?? [])])])).toEqual([
    ['affiliation:former-free-worlds-league', []],
    ['affiliation:free-worlds-league', [1]],
    ['affiliation:comstar', []], ['affiliation:word-of-blake', []],
    ['affiliation:independent', []],
    ['affiliation:ghost-bear-dominion', []],
    ['affiliation:raven-alliance', []],
    ['affiliation:minor-periphery', [-1]],
    ['affiliation:major-periphery', []],
    ['affiliation:terran', []],
    ['affiliation:deep-periphery', []],
    ['affiliation:lyran-alliance', [1]], ['affiliation:free-rasalhague', []],
    ['affiliation:invading-clan', [1]], ['affiliation:homeworld-clan', [-1]],
    ['affiliation:capellan-confederation', [1]], ['affiliation:draconis-combine', [1]],
    ['affiliation:federated-suns', [1]]
  ]);
  expect(modifiers(['location:periphery'])).toEqual([]);
  expect(modifiers(['location:clan'])).toEqual([]);
  expect(modifiers(['affiliation:minor-periphery'])).toEqual([-1]);
});

it('matches the Companion p. 77 life-event restrictions and roll 8 label', () => {
  const { Citation, Outcomes } = bundledRules.lifeEvents;
  expect(Citation).toEqual({ Book: 'book:a-time-of-war-companion', Page: 77 });
  expect(Outcomes.filter(o => o.Restricted).map(o => [o.Roll, o.Restricted])).toEqual(
    [[2, 2], [3, 3], [11, 3], [12, 2]].map(([roll, Fraction]) =>
      [roll, { Fraction, Kinds: ['attribute', 'trait'] }])
  );
  expect(outcomeFor(Outcomes, 8).Label).toBe('Mediocre');
});

const registry = new TagRegistry([{ Id: 'origin:coast', Label: 'Coast' }, { Id: 'stage:4', Label: 'Stage 4' }]);

const rules: LifeEventModifierRule[] = [
  { Label: 'Coastal', Value: 1, When: { Tag: 'origin:coast' } },
  { Label: 'Repeated stage 4', Value: -1, When: { Tag: 'stage:4', Count: 2 } },
  { Label: 'Experienced', Value: -1, PerXp: { Minimum: 7000, Over: 6500, Step: 500 } }
];

describe('lifeEventModifiers', () => {
  it('suggests the modifiers whose requirement the character meets', () => {
    expect(lifeEventModifiers(rules, { registry, tags: ['origin:coast', 'stage:4'], known: 'all' }, 0))
      .toEqual([{ label: 'Coastal', value: 1 }]);
    expect(lifeEventModifiers(rules, { registry, tags: ['stage:4', 'stage:4'], known: 'all' }, 0))
      .toEqual([{ label: 'Repeated stage 4', value: -1 }]);
  });

  it('scales XP modifiers by each step over the threshold, from the minimum on', () => {
    const none = { registry, tags: [], known: 'all' } as const;
    expect(lifeEventModifiers(rules, none, 6999)).toEqual([]);
    expect(lifeEventModifiers(rules, none, 7000)).toEqual([{ label: 'Experienced', value: -1 }]);
    expect(lifeEventModifiers(rules, none, 7001)).toEqual([{ label: 'Experienced', value: -2 }]);
    expect(lifeEventModifiers(rules, none, 8000)).toEqual([{ label: 'Experienced', value: -3 }]);
  });
});

describe('outcome table', () => {
  const outcomes: LifeEventOutcome[] = [
    { Roll: 2, Label: 'Low', Experience: {} },
    { Roll: 5, Label: 'Middle', Experience: {} },
    { Roll: 12, Label: 'High', Experience: {} }
  ];

  it('spans the lowest and highest roll listed', () => {
    expect(rollRange(outcomes)).toEqual([2, 12]);
  });

  it('picks the highest listed roll the roll reaches, kept within the table', () => {
    expect(outcomeFor(outcomes, -3).Label).toBe('Low');
    expect(outcomeFor(outcomes, 4).Label).toBe('Low');
    expect(outcomeFor(outcomes, 5).Label).toBe('Middle');
    expect(outcomeFor(outcomes, 11).Label).toBe('Middle');
    expect(outcomeFor(outcomes, 20).Label).toBe('High');
  });
});
