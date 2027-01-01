import { describe, expect, it } from 'vitest';
import { Rules } from './rules';
import { bundledRules } from './rules-files';
import { evaluate } from './evaluate';
import { applicable } from './experience';
import { XpLedger } from './xp';

// A Time of War transcript: lines 2923–2944, 3170–3268, 3299–3317, 3479–3505.
const rules = new Rules(bundledRules);
const moduleAt = (id: string, year = 3076) => rules.modules(rules.year(year)!, 4).find(item => item.Id === `module-4:${id}`)!;
const choose = { subskill: { Choose: true as const } };
const conditional = (tag: string) => ({ And: [{ Tag: tag }, { Not: { Tag: 'choice:covert-independent-current' } }] });

describe('Star League Covert Operations', () => {
  // ER:2750, Life Modules: core package from the first covered year, with no later withdrawal.
  it.each([2699, 2700, 2701, 2749, 2750, 2770, 2771, 2787, 2788])('uses entry year %i independently of campaign', entry => {
    for (const campaign of [2750, 3076]) {
      const covert = rules.modules(rules.year(entry)!, 4, campaign).find(m => m.Id === 'module-4:covert-operations');
      expect(covert).toEqual(entry >= 2700 ? moduleAt('covert-operations', 2788) : undefined);
    }
  });
});

// ER:2750 p. 154: non-Hegemony applicants need an aptitude in one of four named Fields.
it.each([
  ['skill:appraisal', undefined, true],
  ['skill:career', 'Engineer', true],
  ['skill:career', 'Soldier', false],
  ['skill:science', 'Astronomy', true],
  ['skill:navigation', 'ground', true],
  ['skill:navigation', 'space', false],
  ['skill:strategy', undefined, true],
  ['skill:small-arms', undefined, false],
] as const)('checks DOME aptitude for %s/%s', (skill, subskill, eligible) => {
  const dome = moduleAt('star-league-department-of-mega-engineering-dome', 2750);
  const ledger = XpLedger.fromAwards(rules.catalog, [
    { Stat: 'attribute:intelligence', Quantity: 700 },
    { Stat: 'trait:connections', Quantity: 300 },
    { Stat: 'trait:natural-aptitude', Params: { skill, ...(subskill ? { subskill } : {}) }, Quantity: 500 },
  ]);
  const context = {
    registry: rules.tags, known: 'all' as const,
    tags: ['field:level-2-in-analysis-engineer-planetary-surveyor-or-scientist'] as const,
    stats: { catalog: rules.catalog, totals: ledger.totals, level: ledger.level.bind(ledger) },
  };
  expect(evaluate(dome.Prereq!, context)).toBe(eligible);
  expect(evaluate(dome.Prereq!, { ...context, tags: [...context.tags, 'affiliation:terran-hegemony'] })).toBe(true);
});

// Golden Century p. 19: campaign opt-in gates the list; training dates use module entry.
describe('Golden Century Stage 4', () => {
  const roster = (entry: number, campaign: number, enabled = true) =>
    rules.modules(rules.year(entry)!, 4, campaign, enabled).map(module => module.Id);
  const barred = ['agitator', 'combat-correspondent', 'comstar-word-of-blake-service', 'covert-operations',
    'neer-do-well', 'solaris-insider', 'solaris-vii-games', 'travel'].map(id => 'module-4:' + id);

  // Core p. 78: only the Warrior-Merchant option requires Diamond Shark affiliation.
  it.each([2799, 2800, 2801, 2950, 2951])('keeps core Merchant routes and ComStar options in %i', entry => {
    const merchant = moduleAt('merchant', entry);
    expect(merchant.Prereq).toEqual(moduleAt('merchant', 2799).Prereq);
    expect(merchant.Options.map(o => o.Id)).toEqual(['free-trader', 'merchant-master', 'deep-periphery-trader', 'diamond-shark-warrior-merchant']);
    expect(moduleAt('comstar-word-of-blake-service', entry).Options.map(o => o.Id)).toEqual(['comstar-service', 'word-of-blake-service']);
  });

  it.each([2799, 2800, 2801, 2949, 2950, 2951])('scopes exclusions to opted-in campaigns in %i', campaign => {
    const entry = campaign - 6;
    expect(roster(entry, campaign, false)).toEqual(expect.arrayContaining(barred));
    const offered = roster(entry, campaign);
    expect(offered).toContain('module-4:dark-caste');
    expect(offered).not.toContain('module-4:protomech-pilot-training');
    for (const id of barred) expect(offered.some(choice => choice === id)).toBe(campaign < 2800 || campaign > 2950);
  });

  it.each([2799, 2829, 2830, 2831, 2832, 2849, 2850, 2851, 2852])('checks training at entry in %i', entry => {
    const offered = roster(entry, 2900);
    expect(offered.includes('module-4:cloister-training')).toBe(entry > 2830);
    expect(offered.includes('module-4:goliath-scorpion-seeker')).toBe(entry > 2850);
    expect(roster(entry, 2900, false)).toContain('module-4:cloister-training');
  });
});

describe('module eligibility', () => {
  it.each([2784, 3076, 3101])('allows Cloister without Sibko, Washout or held Fields in %i', year => {
    const module = moduleAt('cloister-training', year);
    const ledger = new XpLedger(rules.catalog);
    ledger.add({ Stat: 'attribute:willpower' }, 500);
    const ctx = { registry: rules.tags, known: 'all' as const, stats: { catalog: rules.catalog, totals: ledger.totals } };
    const tags = ['location:clan', 'location:inner-sphere', 'caste:warrior'] as const;
    expect(evaluate(module.Prereq!, { ...ctx, tags: [...tags, 'affiliation:clan-cloud-cobra'] })).toBe(true);
    expect(evaluate(module.Prereq!, { ...ctx, tags: [...tags] })).toBe(false);
    ledger.add({ Stat: 'trait:connections' }, 200);
    expect(evaluate(module.Prereq!, { ...ctx, tags: [...tags] })).toBe(true);
    if (year < 3101) expect(module.Citation?.Page).toBe(75);
  });

  it('resolves Covert faction awards from bundled core affiliations', () => {
    const entries = moduleAt('covert-operations').Experience.filter(entry => entry.If);
    const reachable = rules.affiliations(rules.year(3076)!).filter(primary =>
      applicable(entries, { registry: rules.tags, known: 'all', tags: [primary.Id] }).length);
    expect(reachable.map(a => a.Id).sort()).toEqual(['affiliation:capellan-confederation', 'affiliation:comstar',
      'affiliation:draconis-combine', 'affiliation:federated-suns', 'affiliation:free-rasalhague', 'affiliation:free-worlds-league', 'affiliation:lyran-alliance', 'affiliation:terran', 'affiliation:word-of-blake']);
  });

  it('adds only the matching Guerilla Insurgent package to shared awards (core pp. 77–78)', () => {
    const entries = moduleAt('guerilla-insurgent').Experience;
    const awards = (tag: `affiliation:${string}`) => applicable(entries, { registry: rules.tags, known: 'all', tags: [tag] });
    const shared = entries.filter(entry => !entry.If);
    const rasalhague = awards('affiliation:free-rasalhague');
    expect(rasalhague.filter(entry => !shared.includes(entry))).toEqual([
      { Stat: 'trait:bloodmark', Quantity: -35 },
      { Stat: 'trait:combat-sense', Quantity: 40 },
      { Stat: 'trait:lost-limb', Quantity: -50 },
      { Stat: 'trait:prosthetic', Quantity: 50 },
      { Stat: 'skill:demolitions', Quantity: 40 },
      { Stat: 'skill:forgery', Quantity: 40 },
      { Stat: 'skill:leadership', Quantity: 35 },
      { Stat: 'skill:protocol', Params: { subskill: 'Rasalhague' }, Quantity: 35 },
      { Stat: 'skill:streetwise', Params: { subskill: 'Rasalhague' }, Quantity: 40 },
      { Stat: 'skill:tactics', Params: choose, Quantity: 25 }
    ]);
    const general = awards('affiliation:federated-suns');
    expect(general).toHaveLength(shared.length + 12);
    expect(general).toContainEqual({ Stat: 'attribute:edge', Quantity: -25 });
    expect(general).not.toContainEqual({ Stat: 'trait:prosthetic', Quantity: 50 });
    for (const branch of [general, rasalhague]) {
      expect(branch).toContainEqual({ Stat: 'skill:demolitions', Quantity: 65 });
      expect(branch.filter(entry => 'Set' in entry).map(entry => entry.Quantity)).toEqual([180]);
    }
  });

  it('offers only complete Scientist Caste Service trait pairs (core p. 79)', () => {
    const secret = { Stat: 'trait:dark-secret', Quantity: -75 };
    expect(moduleAt('scientist-caste-service').Options.map(o => o.Experience)).toEqual([
      [{ Stat: 'trait:fast-learner', Quantity: 75 }, { Stat: 'trait:combat-paralysis', Quantity: -75 }],
      [{ Stat: 'trait:natural-aptitude', Params: { skill: 'skill:interest' }, Quantity: 75 }, secret],
      [{ Stat: 'trait:natural-aptitude', Params: { skill: 'skill:science' }, Quantity: 75 }, secret]
    ]);
  });

  it('offers only complete To Serve and Protect trait pairs (core p. 81)', () => {
    expect(moduleAt('to-serve-and-protect').Options.map(o => o.Experience)).toEqual([
      [{ Stat: 'trait:attractive', Quantity: 50 }, { Stat: 'trait:handicap', Quantity: -50 }],
      [{ Stat: 'trait:fit', Quantity: 50 }, { Stat: 'trait:dependent', Quantity: -50 }]
    ]);
  });

  it.each([[3099, 3096, 3], [3100, 3095, 5], [3132, 3127, 5], [3133, 3129, 3]])(
    'uses campaign year %i for a Tour of Duty starting in %i', (campaign, start, duration) => {
      const tour = rules.modules(rules.year(start)!, 4, campaign).find(item => item.Id === 'module-4:tour-of-duty')!;
      expect(tour.Duration).toBe(duration);
    }
  );
});

describe('Covert Operations after a Tour of Duty', () => {
  // Core Covert Operations: a prior Tour needs 150 XP in either stat, not their sum.
  it.each(['trait:connections', 'skill:leadership'] as const)('checks raw %s XP for Tour entry', Stat => {
    const tour = moduleAt('tour-of-duty');
    const covert = moduleAt('covert-operations');
    const context = { registry: rules.tags, known: 'all' as const, tags: ['location:inner-sphere', 'field:infantry'] as const };
    expect(evaluate(tour.Prereq!, context)).toBe(true);
    const eligible = (Quantity: number, served = true, paralysis = false) => {
      const ledger = XpLedger.fromAwards(rules.catalog, [
        { Stat, Quantity },
        { Stat: Stat === 'skill:leadership' ? 'trait:connections' : 'skill:leadership', Quantity: 25 },
        { Stat: 'trait:combat-paralysis', Quantity: paralysis ? -400 : 0 }
      ]);
      return evaluate(covert.Prereq!, {
        ...context, tags: served ? [...context.tags, tour.Id] : context.tags,
        stats: { catalog: rules.catalog, totals: ledger.totals }
      });
    };
    expect(eligible(149)).toBe(false);
    expect(eligible(150)).toBe(true);
    expect(eligible(151)).toBe(true);
    expect(eligible(150, false)).toBe(false);
    expect(eligible(150, true, true)).toBe(false);
  });
});

describe('careers and service', () => {
  it.each([2788, 2951, 3076])('replaces normal Covert affiliation awards with the complete Independent package in %s', year => {
    const entries = moduleAt('covert-operations', year).Experience;
    const ctx = { registry: rules.tags, tags: ['choice:covert-independent-current', 'affiliation:federated-suns'] as const, known: 'all' as const };
    const conditionalAwards = entries.filter(entry => entry.If && evaluate(entry.If, ctx) === true).map(({ If: _, ...entry }) => entry);
    expect(conditionalAwards).toHaveLength(20);
    expect(conditionalAwards).toEqual(expect.arrayContaining([
      { Stat: 'attribute:reflexes', Quantity: 75 }, { Stat: 'attribute:charisma', Quantity: -50 },
      { Stat: 'trait:bloodmark', Quantity: -50 }, { Stat: 'trait:connections', Quantity: 75 },
      { Stat: 'trait:extra-income', Quantity: 25 }, { Stat: 'trait:reputation', Quantity: -75 }, { Stat: 'trait:wealth', Quantity: -50 },
      { Stat: 'skill:acting', Quantity: 50 }, { Stat: 'skill:climbing', Quantity: 35 }, { Stat: 'skill:cryptography', Quantity: 40 },
      { Stat: 'skill:escape-artist', Quantity: 75 }, { Stat: 'skill:interest', Params: choose, Quantity: 50 },
      { Stat: 'skill:language', Params: choose, Quantity: 75 }, { Stat: 'skill:martial-arts', Quantity: 35 },
      { Stat: 'skill:navigation', Params: choose, Quantity: 25 }, { Stat: 'skill:protocol', Params: choose, Quantity: 45 },
      { Stat: 'skill:science', Params: { subskill: 'Chemistry' }, Quantity: 25 }, { Stat: 'skill:small-arms', Quantity: 25 },
      { Stat: 'skill:streetwise', Params: choose, Quantity: 35 }, { Stat: 'skill:tactics', Params: choose, Quantity: 35 }
    ]));
  });

  it.each([['clan-warrior-washout', 3076], ['cloister-training', 2784], ['cloister-training', 2831], ['cloister-training', 3101], ['postgraduate-studies', 3076], ['protomech-pilot-training', 3076]] as const)('rejects repeating %s in %s', (id, year) => {
    const prereq = moduleAt(id, year).Prereq!;
    expect(JSON.stringify(prereq)).toContain(JSON.stringify({ Not: { Tag: `module-4:${id}` } }));
    const noRepeat = { Not: { Tag: `module-4:${id}` as const } };
    expect(evaluate(noRepeat, { registry: rules.tags, tags: [], known: 'all' })).toBe(true);
    expect(evaluate(noRepeat, { registry: rules.tags, tags: [`module-4:${id}`], known: 'all' })).toBe(false);
  });

  it.each([2788, 2951, 3076])('offers the complete Free Worlds League Covert package in %s', year => {
    const entries = moduleAt('covert-operations', year).Experience.filter(entry => entry.If && evaluate(entry.If, { registry: rules.tags, tags: ['affiliation:free-worlds-league'], known: 'all' }) === true).map(({ If: _, ...entry }) => entry);
    expect(entries).toHaveLength(16);
    expect(entries).toEqual(expect.arrayContaining([
      { Stat: 'trait:slow-learner', Quantity: -50 }, { Stat: 'trait:tech-empathy', Quantity: 50 },
      { Or: [{ Stat: 'trait:implant', Params: { subtype: 'prosthetic' }, Quantity: 50 }, { Stat: 'trait:lost-limb', Quantity: -50 }], Quantity: 0 },
      { Or: [{ Stat: 'trait:attractive', Quantity: 50 }, { Stat: 'trait:dark-secret', Quantity: -50 }], Quantity: 0 },
      { Stat: 'skill:administration', Quantity: 45 }, { Stat: 'skill:computers', Quantity: 30 },
      { Stat: 'skill:disguise', Quantity: 35 }, { Stat: 'skill:driving', Params: choose, Quantity: 35 },
      { Stat: 'skill:forgery', Quantity: 45 }, { Stat: 'skill:interrogation', Quantity: 35 },
      { Stat: 'skill:investigation', Quantity: 40 }, { Stat: 'skill:martial-arts', Quantity: 25 },
      { Stat: 'skill:medtech', Params: { subskill: 'general' }, Quantity: 35 },
      { Stat: 'skill:protocol', Params: { subskill: { Bind: 'affiliation' } }, Quantity: 60 },
      { Stat: 'skill:swimming', Quantity: 50 }, { Stat: 'skill:tracking', Params: choose, Quantity: 65 }
    ]));
  });

  it.each([2788, 2951, 3076])('applies complete Covert faction packages in %s', year => {
    const packages: [string[], [string, number, string?][]][] = [
      [['affiliation:comstar', 'affiliation:word-of-blake', 'affiliation:terran-hegemony', 'affiliation:terran'], [
        ['attribute:intelligence',25], ['trait:combat-sense',50], ['trait:fast-learner',50], ['trait:impatient',-50], ['trait:reputation',-50],
        ['skill:administration',50], ['skill:communications',50,'*'], ['skill:computers',50], ['skill:cryptography',60], ['skill:interrogation',75], ['skill:small-arms',50], ['skill:strategy',50], ['skill:tactics',40,'*'], ['skill:technician',50,'*']
      ]],
      [['affiliation:free-rasalhague'], [
        ['attribute:willpower',50], ['trait:alternative-id',35], ['trait:compulsion',-75,'Rasalhague Pride'], ['trait:equipped',35], ['trait:impatient',-25],
        ['skill:cryptography',35], ['skill:demolitions',50], ['skill:disguise',35], ['skill:interrogation',25], ['skill:medtech',50,'general'], ['skill:melee-weapons',35], ['skill:perception',25], ['skill:security-system',40,'*'], ['skill:small-arms',50], ['skill:stealth',50], ['skill:tactics',35,'infantry'], ['skill:technician',25,'*'], ['skill:tracking',25,'*']
      ]],
      [['affiliation:lyran-alliance'], [
        ['attribute:willpower',30], ['trait:connections',85], ['trait:enemy',-45], ['trait:introvert',-85], ['trait:property',25], ['trait:rank',85], ['trait:reputation',-20],
        ['skill:acting',30], ['skill:computers',50], ['skill:cryptography',35], ['skill:driving',35,'*'], ['skill:forgery',20], ['skill:investigation',50], ['skill:martial-arts',40], ['skill:negotiation',50], ['skill:strategy',25], ['skill:support-weapons',25], ['skill:tactics',25,'*'], ['skill:training',40]
      ]],
      [['location:periphery'], [
        ['attribute:body',25], ['attribute:willpower',50], ['trait:alternative-id',50], ['trait:compulsion',-35,'Gambling'], ['trait:connections',25], ['trait:introvert',-35],
        ['skill:administration',50], ['skill:driving',50,'*'], ['skill:disguise',35], ['skill:interrogation',65], ['skill:melee-weapons',25], ['skill:negotiation',25], ['skill:security-system',25,'*'], ['skill:small-arms',60], ['skill:survival',50,'*'], ['skill:thrown-weapons',35,'*']
      ]]
    ];
    for (const [tags, expected] of packages) for (const tag of tags) {
      const entries = moduleAt('covert-operations', year).Experience.filter(entry => entry.If && evaluate(entry.If, { registry: rules.tags, tags: [tag as any], known: 'all' }) === true);
      expect(entries).toHaveLength(expected.length);
      for (const [stat, quantity, param] of expected) {
        const ref: Record<string, unknown> = { Stat: stat, Quantity: quantity };
        if (param) ref['Params'] = stat === 'trait:compulsion' ? { trigger: param } : { subskill: param === '*' ? { Choose: true } : param };
        expect(entries.map(({ If: _, ...entry }) => entry)).toContainEqual(ref);
      }
    }
  });
});

describe('awards and prerequisites', () => {
  it('uses the Word of Blake package with replacement compulsions for post-3101 ComStar', () => {
    const core = moduleAt('comstar-word-of-blake-service', 3076);
    const word = core.Options.find(option => option.Id === 'word-of-blake-service')!;
    const replacement = { Stat: 'trait:in-for-life', Quantity: -175 };
    const expected = [...core.Experience, ...word.Experience.filter(entry => !('Stat' in entry && entry.Stat === 'trait:compulsion')), replacement];
    for (const year of [3102, 3103]) {
      const later = moduleAt('comstar-word-of-blake-service', year);
      expect(later.Options).toHaveLength(0);
      expect(later.Experience).toEqual(expected);
      expect(later.Prereq).toEqual({ Tag: 'affiliation:comstar' });
    }
    expect(rules.modules(rules.year(3101)!, 4).find(item => item.Id === 'module-4:comstar-word-of-blake-service')).toBeUndefined();
  });

  it('permits Solaris VII Games after relevant combat training Fields', () => {
    const req = moduleAt('solaris-vii-games').Prereq!;
    for (const tag of ['field:cavalry', 'field:mechwarrior', 'field:pilot-battle-armor', 'field:clan-cavalry', 'field:clan-mechwarrior', 'field:clan-elemental'] as const)
      expect(evaluate(req, { registry: rules.tags, tags: [tag], known: 'all' })).toBe(true);
    expect(evaluate(req, { registry: rules.tags, tags: ['field:doctor'], known: 'all' })).toBe(false);
  });

  it.each([2799, 2951, 3076])('gives Agitator Toughness in %s', year => {
    expect(moduleAt('agitator', year).Experience).toContainEqual({ Stat: 'trait:toughness', Quantity: 80 });
  });

  it('gives Explorer the correct martial and melee awards', () => {
    expect(moduleAt('explorer').Experience).toEqual(expect.arrayContaining([
      { Stat: 'skill:martial-arts', Quantity: 25 }, { Stat: 'skill:melee-weapons', Quantity: 30 }
    ]));
  });

  it('permits a Clan scientist Explorer and rejects other Clan castes', () => {
    const ledger = new XpLedger(rules.catalog);
    const ctx = { registry: rules.tags, known: 'all' as const, stats: { catalog: rules.catalog, totals: ledger.totals } };
    const prereq = moduleAt('explorer').Prereq!;
    expect(evaluate(prereq, { ...ctx, tags: ['location:clan', 'caste:scientist'] })).toBe(true);
    expect(evaluate(prereq, { ...ctx, tags: ['location:clan'] })).toBe(false);
  });

  it.each([2799, 2951, 3076])('uses Covert Operations source cost and awards in %s', year => {
    const module = moduleAt('covert-operations', year);
    expect(module.Cost).toBe(900);
    expect(module.Experience).toEqual(expect.arrayContaining([
      { Stat: 'skill:survival', Params: choose, Quantity: 75 },
      { Stat: 'skill:interrogation', Quantity: 50, If: conditional('affiliation:capellan-confederation') },
      { Stat: 'skill:training', Quantity: 25, If: conditional('affiliation:draconis-combine') },
      { Stat: 'skill:investigation', Quantity: 65, If: conditional('affiliation:federated-suns') },
      { Stat: 'trait:rank', Quantity: 50, If: conditional('affiliation:federated-suns') }
    ]));
  });

  it('uses Organized Crime source awards and conditional Clan restrictions', () => {
    const module = moduleAt('organized-crime');
    const clan = { registry: rules.tags, tags: ['location:clan'] as const, known: 'all' as const };
    expect(evaluate(module.Prereq!, clan)).toBe(false);
    expect(evaluate(module.Prereq!, { ...clan, tags: ['location:clan', 'module-4:dark-caste'] })).toBe(true);
    expect(module.Experience).toEqual(expect.arrayContaining([
      { Stat: 'skill:career', Params: { subskill: { Bind: 'syndicate' } }, Quantity: 100, If: { Tag: 'choice:syndicate-confirmed' } },
      { Stat: 'skill:language', Params: { subskill: { Bind: 'syndicate-language' } }, Quantity: 50, If: { Tag: 'choice:syndicate-confirmed' } },
      { Stat: 'skill:leadership', Quantity: 25 }, { Stat: 'skill:martial-arts', Quantity: 30 },
      { Stat: 'skill:melee-weapons', Quantity: 45 }, { Stat: 'skill:perception', Quantity: 35 },
      { Stat: 'skill:protocol', Params: { subskill: { Bind: 'affiliation' } }, Quantity: 25 },
      { Stat: 'skill:small-arms', Quantity: 75 }, { Stat: 'skill:stealth', Quantity: 35 },
      { Stat: 'skill:streetwise', Params: { subskill: { Bind: 'affiliation' } }, Quantity: 50 }
    ]));
    for (const entry of module.Experience.filter(entry => 'Stat' in entry && entry.Stat.startsWith('trait:'))) {
      expect(entry.If).toEqual({ Not: { Tag: 'location:clan' } });
    }
    expect(module.Experience.filter(entry => 'Set' in entry).map(entry => entry.Quantity)).toEqual([100, 100]);
    const clanAwards = applicable(module.Experience, { ...clan, tags: ['location:clan', 'module-4:dark-caste'] });
    expect(clanAwards.some(entry => 'Stat' in entry && /^(trait|attribute):/.test(entry.Stat))).toBe(false);
    expect(clanAwards.find(entry => 'Set' in entry)).toEqual({ Set: { Options: [{ AnyOf: 'skill' }] }, Quantity: 100 });
  });
});
