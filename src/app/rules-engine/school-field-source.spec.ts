import { describe, expect, it } from 'vitest';
import { Rules } from './rules';
import { bundledRules } from './rules-files';
import { evaluate } from './evaluate';

// A Time of War transcript: school tables 2531–2783, field tables 2864–2886.
const rules = new Rules(bundledRules);
const year = rules.year(3076)!;
const school = (id: string) => rules.schools(year).find(item => item.Id === `school:${id}`)!;
const field = (id: string) => rules.fields(year).find(item => item.Id === `field:${id}`)!;
const choose = { subskill: { Choose: true as const } };

describe('training and Rank', () => {
  // Golden Century p. 19; core Master Schools List includes Family Training and OCS under Military Schools.
  it.each([2770, 2800, 2920, 2950])('limits Golden Century Stage 3 independently of school year %i', start => {
    const entry = rules.year(start)!;
    const ordinary = rules.schools(entry).map(s => s.Id);
    const barred = ['school:military-academy', 'school:military-enlistment', 'school:family-training',
      'school:officer-candidate-school', 'school:police-academy', 'school:intelligence-operative-training'];
    expect(ordinary).toEqual(expect.arrayContaining(barred));
    expect(rules.schools(entry, ['caste:merchant'], true).map(s => s.Id)).toEqual(ordinary.filter(id => !barred.includes(id)));
    expect(rules.schools(entry, ['caste:mechwarrior'], true)).toEqual([]);
    expect(rules.schools(entry, ['caste:mechwarrior']).map(s => s.Id)).toEqual(ordinary);
  });

  it('requires at least the O1 Rank TP floor and either basic training field', () => {
    const officer = field('officer-training');
    for (const tag of ['field:basic-training', 'field:basic-training-naval', 'field:marine'] as const) {
      for (const level of [3, 4, 5]) {
        expect(evaluate(officer.Prereq!, { registry: rules.tags, known: 'all', tags: [tag, 'rank:officer'],
          stats: { catalog: rules.catalog, totals: () => [], level: ref => ref.Stat === 'trait:rank' ? level : 0 }
        })).toBe(tag !== 'field:marine' && level >= 4);
      }
    }
  });

  it('distinguishes E4 from O1 at the same +4 TP without guessing a legacy grade', () => {
    const req = field('officer-training').Prereq!;
    const context = { registry: rules.tags, known: 'all' as const, tags: ['field:basic-training'] as const,
      stats: { catalog: rules.catalog, totals: () => [400] } };
    expect(evaluate(req, { ...context, tags: [...context.tags, 'rank:enlisted'] })).toBe(false);
    expect(evaluate(req, { ...context, tags: [...context.tags, 'rank:officer'] })).toBe(true);
    expect(evaluate(req, { ...context, deferredTags: ['rank:officer'] })).toBeUndefined();
  });

  it('grants Air Vehicle directly in combat training but keeps the civilian VTOL choice', () => {
    const air = { Stat: 'skill:piloting', Params: { subskill: 'aircraft' } };
    expect(field('pilot-aircraft-combat').Skills[2]).toEqual(air);
    expect(field('pilot-aircraft-civilian').Skills).toContainEqual({ Or: [air, { Stat: 'skill:piloting', Params: { subskill: 'vtol' } }] });
  });

  it('recognizes core Military and Clan Military Fields for Tour of Duty', () => {
    const tour = rules.modules(rules.year(3076)!, 4).find(item => item.Id === 'module-4:tour-of-duty')!;
    for (const id of ['field:basic-training', 'field:military-scientist', 'field:clan-cavalry', 'field:clan-basic-training'])
      expect(evaluate(tour.Prereq!, { registry: rules.tags, tags: [id as `field:${string}`], known: 'all' })).toBe(true);
    expect(evaluate(tour.Prereq!, { registry: rules.tags, tags: ['field:doctor'], known: 'all' })).toBe(false);
  });

  it('gives Police Academy Rank and a Driving subskill choice', () => {
    expect(school('police-academy').Experience).toEqual(expect.arrayContaining([
      { Stat: 'trait:rank', Quantity: 100 }, { Stat: 'skill:driving', Params: choose, Quantity: 20 }
    ]));
  });

  it('gives Military Academy its source skill awards', () => {
    expect(school('military-academy').Experience).toEqual(expect.arrayContaining([
      { Stat: 'skill:interest', Params: { subskill: 'Military History' }, Quantity: 15 },
      { Stat: 'skill:protocol', Params: { subskill: { Bind: 'affiliation' } }, Quantity: 15 },
      { Stat: 'skill:swimming', Quantity: 15 }
    ]));
  });

  it('uses source Military Enlistment field durations and Detective option', () => {
    const item = school('military-enlistment');
    expect(item.Experience).toContainEqual({ Stat: 'skill:swimming', Quantity: 20 });
    expect(item.Levels.find(level => level.Id === 'advanced')!.Duration).toBe(1.5);
    const special = item.Levels.find(level => level.Id === 'special')!;
    expect(special.Duration).toBe(1);
    expect(special.Fields.map(entry => entry.Id)).toContain('field:detective');
  });

  it('gates military Family Training by campaign, origin and Connections', () => {
    const allowed = (campaign: number, level: number, ...tags: `${string}:${string}`[]) =>
      evaluate(school('family-training').Prereq!, { registry: rules.tags, known: 'all', tags,
        years: { module: 3076, campaign }, stats: { catalog: rules.catalog, totals: () => [], level: () => level } });
    expect(allowed(3100, 1)).toBe(true);
    for (const campaign of [3101, 3132, 3133, 3135, 3136, 3145]) {
      expect(allowed(campaign, 1)).toBe(false);
      expect(allowed(campaign, 2)).toBe(true);
      expect(allowed(campaign, 1, 'module-2:military-school')).toBe(true);
      expect(allowed(campaign, 0, 'module-2:military-school')).toBe(false);
      expect(allowed(campaign, 2, 'affiliation:republic-of-the-sphere')).toBe(false);
      expect(allowed(campaign, 1, 'affiliation:republic-of-the-sphere', 'origin:republic-splinter')).toBe(campaign >= 3133 && campaign <= 3135);
      expect(allowed(campaign, 0, 'affiliation:republic-of-the-sphere', 'origin:republic-splinter', 'module-2:military-school')).toBe(false);
    }
  });
});

describe('Field awards', () => {
  it('uses source Family Training fields and Driving choice', () => {
    const item = school('family-training');
    expect(item.Experience).toContainEqual({ Stat: 'skill:driving', Params: choose, Quantity: 15 });
    expect(item.Levels.find(level => level.Id === 'advanced')!.Duration).toBe(1.5);
    const fields = item.Levels.find(level => level.Id === 'special')!.Fields.map(entry => entry.Id);
    expect(fields).toContain('field:pilot-battle-armor');
    expect(fields).not.toContain('field:special-forces');
  });

  it('offers any Streetwise specialization at Solaris Internship', () => {
    expect(school('solaris-internship').Experience).toContainEqual({ Stat: 'skill:streetwise', Params: choose, Quantity: 25 });
  });

  it('uses the source Analysis field list', () => {
    const skills = field('analysis').Skills;
    expect(skills).toHaveLength(6);
    expect(skills).toContainEqual({ Stat: 'skill:investigation' });
    expect(skills).not.toContainEqual({ Stat: 'skill:cryptography' });
    expect(skills).not.toContainEqual({ Stat: 'skill:communications', Params: { subskill: 'conventional' } });
  });

  it('uses unrestricted Protocol and Streetwise for Covert Operations', () => {
    const skills = field('covert-operations').Skills;
    expect(skills).toHaveLength(7);
    expect(skills).toContainEqual({ Stat: 'skill:protocol', Params: choose });
    expect(skills).toContainEqual({ Stat: 'skill:streetwise', Params: choose });
    expect(skills).not.toContainEqual({ Stat: 'skill:strategy' });
  });

  it('does not add Investigation to Intelligence', () => {
    const skills = field('intelligence').Skills;
    expect(skills).toHaveLength(5);
    expect(skills).not.toContainEqual({ Stat: 'skill:investigation' });
  });

  it('requires Reflexes 3 for Naval Basic Training', () => {
    expect(field('basic-training-naval').Prereq).toEqual(expect.objectContaining({ And: expect.arrayContaining([
      { Stat: 'attribute:reflexes', Op: '>=', Level: 3 }
    ]) }));
  });

  it('offers vehicle Gunnery and Land or Sea Tactics for Cavalry', () => {
    const skills = field('cavalry').Skills;
    expect(skills).toContainEqual({ Or: ['ground', 'air', 'sea'].map(subskill => ({ Stat: 'skill:gunnery', Params: { subskill } })) });
    expect(skills).toContainEqual({ Or: ['land', 'sea'].map(subskill => ({ Stat: 'skill:tactics', Params: { subskill } })) });
  });

  it('includes Tactics/Land in Combat Aircraft and not Battle Armor', () => {
    expect(field('pilot-aircraft-combat').Skills).toContainEqual({ Stat: 'skill:tactics', Params: { subskill: 'land' } });
    expect(field('pilot-battle-armor').Skills).not.toContainEqual({ Stat: 'skill:tactics', Params: { subskill: 'land' } });
  });

  it('recognizes Solaris Internship in later module prerequisites', () => {
    for (const id of ['module-4:solaris-insider', 'module-4:solaris-vii-games']) {
      const item = rules.modules(year, 4).find(module => module.Id === id)!;
      expect(JSON.stringify(item.Prereq)).toContain('school:solaris-internship');
      expect(JSON.stringify(item.Prereq)).not.toContain('school:solaris-stable-internship');
    }
  });
});
