import { Catalog } from './catalog';
import { evaluate } from './evaluate';
import { resolveOpposedTraits, resolveExperience, previewExperience, groupAwardsBySource } from './experience';
import { bundledRules } from './rules-files';
import { TagRegistry } from './tags/tags';
import { XpLedger } from './xp';

const catalog = new Catalog(bundledRules.catalog);

describe('traits and provenance', () => {
  it('requires the full Alternate ID cost and all bundled traits declare their levels', () => {
    expect(catalog.level('trait:alternative-id', 100)).toBe(0);
    expect(catalog.level('trait:alternative-id', 200)).toBe(2);
    expect(catalog.level('trait:alternative-id', 350)).toBe(2);
    expect(catalog.statsOfKind('trait').filter(stat => !stat.Levels)).toEqual([]);
  });

  it('normalizes trait limits with signed accounting without mutating raw awards', () => {
    const raw = Object.freeze([Object.freeze({ Stat: 'trait:bloodmark' as const, Quantity: -550 })]);
    const result = resolveOpposedTraits(catalog, raw);
    expect(result.awards).toEqual([{ Stat: 'trait:bloodmark', Quantity: -500 }]);
    expect(result.refundedXp).toBe(0); // Removing excess negative XP is a debit, not a refund.
    expect(5000 - result.awards.reduce((sum, a) => sum + a.Quantity, 0)).toBe(5500);
    expect(raw[0].Quantity).toBe(-550);
    expect(resolveOpposedTraits(catalog, result.awards)).toEqual(result);
  });

  it('reports positive Illiterate XP before Language removal and only once', () => {
    const language = { Stat: 'skill:language' as const, Params: { subskill: 'English' }, Quantity: 132 };
    const result = resolveOpposedTraits(catalog, [language, { Stat: 'trait:illiterate', Quantity: 50 }]);
    expect(result).toEqual({ awards: [language], refundedXp: 50 });
    expect(resolveOpposedTraits(catalog, result.awards).refundedXp).toBe(0);
  });

  it('keeps provenance when canceling opposing awards from several stages', () => {
    const result = resolveOpposedTraits(catalog, [
      { Stat: 'trait:fast-learner', Quantity: 100, source: 'Stage 1' },
      { Stat: 'trait:fast-learner', Quantity: 200, source: 'Stage 2' },
      { Stat: 'trait:slow-learner', Quantity: -50, source: 'Stage 3' },
    ]);
    expect(result.awards).toEqual([
      { Stat: 'trait:fast-learner', Quantity: 50, source: 'Stage 1' },
      { Stat: 'trait:fast-learner', Quantity: 200, source: 'Stage 2' },
    ]);
  });

  it('uses one resolved ledger and signed preview without modifying the raw instance', () => {
    const raw = [{ Stat: 'trait:enemy' as const, Params: { identity: 'Rival' }, Quantity: -125 }];
    const before = resolveExperience(catalog, raw);
    const preview = previewExperience(catalog, raw, { ...raw[0], Quantity: -75 });
    expect(preview.poolCost).toBe(-75);
    expect(preview.state.ledger.xp(raw[0])).toBe(-200);
    expect(before.ledger.xp(raw[0])).toBe(-125);
    expect(raw[0].Quantity).toBe(-125);
    expect(resolveExperience(catalog, raw).ledger.total).toBe(before.ledger.total);
  });

  it('groups provenance only within the same instance and source', () => {
    const a = { Stat: 'trait:enemy' as const, Params: { identity: 'A' }, source: 'Stage 1' };
    const b = { ...a, Params: { identity: 'B' } };
    expect(groupAwardsBySource(catalog, [
      { ...a, Quantity: -100 }, { ...a, Quantity: -25 }, { ...b, Quantity: -100 },
      { ...b, source: 'optimization', Quantity: -50 },
      { ...a, source: 'optimization', Quantity: -50 }, { ...a, source: 'optimization', Quantity: 50 }
    ])).toEqual([{ ...a, Quantity: -125 }, { ...b, Quantity: -100 }, { ...b, source: 'optimization', Quantity: -50 }]);
  });

  it('returns positive over-limit XP once while preserving a partial fixed purchase', () => {
    const raw = [
      { Stat: 'trait:fast-learner' as const, Quantity: 350 },
      { Stat: 'trait:alternative-id' as const, Quantity: 100 },
    ];
    const state = resolveExperience(catalog, raw);
    expect(state.ledger.total).toBe(400);
    expect(state.refundedXp).toBe(50);
    expect(state.ledger.level(raw[1])).toBe(0);
    const again = resolveExperience(catalog, state.awards);
    expect(again.ledger.total).toBe(400);
    expect(again.refundedXp).toBe(0);
  });

  it('requires the full fixed TP cost before granting a trait', () => {
    expect(catalog.level('trait:fast-learner', 250)).toBe(0);
    expect(catalog.level('trait:fast-learner', 300)).toBe(3);
    expect(catalog.level('trait:fast-learner', 450)).toBe(3);
    expect(catalog.level('trait:slow-learner', -250)).toBe(0);
    expect(catalog.level('trait:slow-learner', -300)).toBe(-3);
    expect(catalog.level('trait:poor-vision', -100)).toBe(0);
  });
});

describe('learning and caps', () => {
  it('applies negative learning traits at their signed purchased levels', () => {
    const slow = new XpLedger(catalog).add({ Stat: 'trait:slow-learner' }, -300);
    const gremlins = new XpLedger(catalog).add({ Stat: 'trait:gremlins' }, -300);
    expect(slow.skillThresholds('skill:computers')[4]).toBe(144);
    expect(gremlins.skillThresholds('skill:technician')[4]).toBe(120);
    expect(gremlins.skillThresholds('skill:computers')[4]).toBe(120);
    expect(new XpLedger(catalog).add({ Stat: 'trait:fast-learner' }, 250)
      .skillThresholds('skill:computers')[4]).toBe(120);
  });

  it.each([
    ['trait:tech-empathy', 300], ['trait:gremlins', -300]
  ] as const)('does not apply %s to Technician costs during character creation', (trait, xp) => {
    const plain = new XpLedger(catalog).add({ Stat: trait }, xp);
    expect(plain.skillThresholds('skill:technician')[4]).toBe(120);
    expect(plain.add({ Stat: 'trait:fast-learner' }, 300).skillThresholds('skill:technician')[4]).toBe(96);
    const slow = new XpLedger(catalog).add({ Stat: trait }, xp).add({ Stat: 'trait:slow-learner' }, -300);
    expect(slow.skillThresholds('skill:technician')[4]).toBe(144);
    const illiterate = new XpLedger(catalog).add({ Stat: trait }, xp).add({ Stat: 'trait:illiterate' }, -100);
    expect(illiterate.skillThresholds('skill:technician')[4]).toBe(132);
    illiterate.add({ Stat: 'trait:fast-learner' }, 300);
    expect(illiterate.skillThresholds('skill:technician')[4]).toBe(106);
    const technician = { Stat: 'skill:technician' as const, Params: { subskill: 'mechanical' } };
    slow.add(technician, 144);
    expect(slow.level(technician)).toBe(4);
    expect(evaluate({ ...technician, Op: '>=', Level: 4 }, { registry: new TagRegistry([]), tags: [], known: 'all', stats: { catalog, totals: slow.totals } })).toBe(true);
  });

  it('uses the catalog skill progression instead of a second hardcoded table', () => {
    const custom = new Catalog({ Kinds: [{ Id: 'skill', Label: 'Skill', Progression: { Thresholds: [10, 25] } }], Stats: [] });
    expect(new XpLedger(custom).skillThresholds('skill:test')).toEqual([10, 25]);
  });

  it('evaluates skill prerequisites using the same adjusted levels as the ledger', () => {
    const ledger = new XpLedger(catalog).add({ Stat: 'trait:fast-learner' }, 300)
      .add({ Stat: 'skill:computers' }, 24);
    const context = { registry: new TagRegistry([]), tags: [], known: 'all' as const,
      stats: { catalog, totals: ledger.totals } };
    expect(ledger.level({ Stat: 'skill:computers' })).toBe(1);
    expect(evaluate({ Stat: 'skill:computers', Op: '>=', Level: 1 }, context)).toBe(true);
    expect(evaluate({ Sum: [{ Stat: 'skill:computers' }], Op: '>=', Level: 1 }, context)).toBe(true);
  });

  it('uses phenotype caps and requires fully purchased Exceptional Attribute', () => {
    const normal = new XpLedger(catalog);
    expect(normal.maxAttributeLevel('attribute:charisma')).toBe(9);
    expect(normal.maxAttributeLevel('attribute:edge')).toBe(9);
    const aerospace = new XpLedger(catalog).add({ Stat: 'trait:phenotype', Params: { phenotype: 'aerospace' } }, 0);
    expect(aerospace.maxAttributeLevel('attribute:strength')).toBe(7);
    expect(aerospace.maxAttributeLevel('attribute:dexterity')).toBe(9);
    aerospace.add({ Stat: 'trait:exceptional-attribute', Params: { attribute: 'attribute:strength' } }, 100);
    expect(aerospace.maxAttributeLevel('attribute:strength')).toBe(7);
    aerospace.add({ Stat: 'trait:exceptional-attribute', Params: { attribute: 'attribute:strength' } }, 100);
    expect(aerospace.maxAttributeLevel('attribute:strength')).toBe(8);
  });

  it.each([
    ['normal-human', [8, 8, 8, 8, 8, 8, 9, 9]],
    ['aerospace', [7, 7, 9, 9, 9, 8, 8, 8]],
    ['elemental', [9, 9, 7, 8, 8, 9, 8, 8]],
    ['mechwarrior', [8, 8, 9, 9, 8, 8, 9, 8]],
  ] as const)('matches every %s phenotype maximum', (phenotype, expected) => {
    const ledger = new XpLedger(catalog)
      .add({ Stat: 'trait:phenotype', Params: { phenotype } }, 0);
    expect(catalog.statsOfKind('attribute').map(attribute => ledger.maxAttributeLevel(attribute.Id))).toEqual(expected);
  });

  it('optimizes to valid signed trait levels, including partial fixed traits', () => {
    expect(new XpLedger(catalog).add({ Stat: 'trait:slow-learner' }, -250)
      .excessXp({ Stat: 'trait:slow-learner' })).toBe(50);
    expect(new XpLedger(catalog).add({ Stat: 'trait:fast-learner' }, 250)
      .excessXp({ Stat: 'trait:fast-learner' })).toBe(250);
    expect(new XpLedger(catalog).add({ Stat: 'trait:bloodmark' }, -125)
      .excessXp({ Stat: 'trait:bloodmark' })).toBe(75);
    expect(new XpLedger(catalog).add({ Stat: 'trait:poor-vision' }, -100)
      .excessXp({ Stat: 'trait:poor-vision' })).toBe(100);
  });
});

describe('refunds and cancellation', () => {
  it('refunds positive XP for all negative traits, keeping flexible traits', () => {
    expect(resolveOpposedTraits(catalog, [{ Stat: 'trait:bloodmark', Quantity: 50 }]))
      .toEqual({ awards: [], refundedXp: 50 });
    const flexible = { Stat: 'trait:wealth' as const, Quantity: 50 };
    expect(resolveOpposedTraits(catalog, [flexible])).toEqual({ awards: [flexible], refundedXp: 0 });
  });

  it('refunds each negative trait instance without canceling another identity', () => {
    const enemy = { Stat: 'trait:enemy' as const, Params: { identity: 'Rival' }, Quantity: -100 };
    expect(resolveOpposedTraits(catalog, [enemy,
      { Stat: 'trait:enemy', Params: { identity: 'Former rival' }, Quantity: 50 }]))
      .toEqual({ awards: [enemy], refundedXp: 50 });
  });

  it('keeps opposed cancellation and Language 4+ removal working with valid levels', () => {
    expect(resolveOpposedTraits(catalog, [
      { Stat: 'trait:fast-learner', Quantity: 250 }, { Stat: 'trait:slow-learner', Quantity: -300 }
    ])).toEqual({ awards: [{ Stat: 'trait:slow-learner', Quantity: -50 }], refundedXp: 0 });
    const language = { Stat: 'skill:language' as const, Params: { subskill: 'English' }, Quantity: 132 };
    expect(resolveOpposedTraits(catalog, [language, { Stat: 'trait:illiterate', Quantity: -100 }]))
      .toEqual({ awards: [language], refundedXp: 0 });
  });

  it('charges Illiterate once for INT-linked or advanced skills, rounding up', () => {
    const ledger = new XpLedger(catalog).add({ Stat: 'trait:illiterate' }, -100);
    expect(ledger.skillThresholds('skill:computers')[0]).toBe(22); // INT-linked basic
    expect(ledger.skillThresholds('skill:piloting')[0]).toBe(22); // advanced, not INT-linked
    expect(ledger.skillThresholds('skill:language')[4]).toBe(132); // both, not +20%
    expect(ledger.skillThresholds('skill:running')[0]).toBe(20);
    ledger.add({ Stat: 'trait:fast-learner' }, 300);
    expect(ledger.skillThresholds('skill:language')[4]).toBe(106); // ceil(96 * 1.1)
  });

  it('applies advanced-tier Illiterate costs only from level 4 onward', () => {
    const ledger = new XpLedger(catalog).add({ Stat: 'trait:illiterate' }, -100);
    expect(ledger.skillThresholds('skill:martial-arts').slice(0, 5)).toEqual([20, 30, 50, 80, 132]);
    expect(new XpLedger(catalog).add({ Stat: 'trait:illiterate' }, -90)
      .skillThresholds('skill:language')[0]).toBe(20);
  });

  it.each([131, 132])('removes Illiterate only at its adjusted Language 4 boundary (%s XP)', Quantity => {
    const language = { Stat: 'skill:language' as const, Params: { subskill: 'English' }, Quantity };
    const illiterate = { Stat: 'trait:illiterate' as const, Quantity: -100 };
    const result = resolveOpposedTraits(catalog, [language, illiterate]);
    expect(result.awards).toContainEqual(language);
    expect(result.awards.some(a => a.Stat === 'trait:illiterate')).toBe(Quantity < 132);
    expect(result.refundedXp).toBe(0);
  });

  it('cancels learning traits before checking any Language subskill', () => {
    const result = resolveOpposedTraits(catalog, [
      { Stat: 'trait:fast-learner', Quantity: 300 }, { Stat: 'trait:slow-learner', Quantity: -250 },
      { Stat: 'skill:language', Params: { subskill: 'English' }, Quantity: 96 },
      { Stat: 'skill:language', Params: { subskill: 'Japanese' }, Quantity: 80 },
      { Stat: 'trait:illiterate', Quantity: -100 },
    ]);
    expect(result.awards).toContainEqual({ Stat: 'trait:illiterate', Quantity: -100 });
    expect(resolveOpposedTraits(catalog, [...result.awards,
      { Stat: 'skill:language', Params: { subskill: 'Japanese' }, Quantity: 52 }]).awards
      .some(a => a.Stat === 'trait:illiterate')).toBe(false);
  });
});

describe('aptitude and skill classification', () => {
  it('prices Natural Aptitude for its selected skill, not any legal TP value', () => {
    const ref = { Stat: 'trait:natural-aptitude' as const, Params: { skill: 'skill:computers' } };
    const ledger = new XpLedger(catalog).add(ref, 300);
    expect(ledger.level(ref)).toBe(0);
    expect(ledger.excessXp(ref)).toBe(300);
    ledger.add(ref, 200);
    expect(ledger.level(ref)).toBe(5);
    const basic = { Stat: 'trait:natural-aptitude' as const, Params: { skill: 'skill:running' } };
    expect(new XpLedger(catalog).add(basic, 300).level(basic)).toBe(3);
    expect(evaluate({ ...ref, Op: '>=', Level: 1 }, {
      registry: new TagRegistry([]), tags: [], known: 'all',
      stats: { catalog, totals: new XpLedger(catalog).add(ref, 300).totals }
    })).toBe(false);
  });

  it('does not combine different languages to cancel Illiterate', () => {
    const illiterate = { Stat: 'trait:illiterate' as const, Quantity: -100 };
    expect(resolveOpposedTraits(catalog, [illiterate,
      { Stat: 'skill:language', Params: { subskill: 'English' }, Quantity: 80 },
      { Stat: 'skill:language', Params: { subskill: 'Japanese' }, Quantity: 80 }
    ]).awards).toContainEqual(illiterate);
  });

  it('classifies the Master Skills List, leaving only legacy Scrounge unsourced', () => {
    expect(catalog.statsOfKind('skill').filter(stat => !stat.Skill).map(stat => stat.Id)).toEqual(['skill:scrounge']);
    expect(catalog.statsOfKind('skill').filter(stat => catalog.skillType(stat.Id) === 'Tiered').map(stat => stat.Id))
      .toEqual(['skill:art', 'skill:computers', 'skill:interest', 'skill:martial-arts', 'skill:melee-weapons', 'skill:prestidigitation']);
  });
});

it('matches the Master Skills List (core p. 142)', () => {
  const rows = [
    ['acrobatics', 1, 'RFL', 7, 'SB'],
    ['acting', 1, 'CHA', 8, 'CB'],
    ['administration', 1, 'INT+WIL', 8, 'SA'],
    ['animal-handling', 1, 'WIL', 7, 'SB'],
    ['appraisal', 1, 'INT', 8, 'CB'],
    ['archery', 1, 'DEX', 7, 'SB'],
    ['art', 1, 'DEX', 8, 'CB'],
    ['art', 4, 'DEX+INT', 9, 'CA'],
    ['artillery', 1, 'INT+WIL', 8, 'SA'],
    ['career', 1, 'INT', 7, 'SB'],
    ['climbing', 1, 'DEX', 7, 'SB'],
    ['communications', 1, 'INT', 7, 'SB'],
    ['computers', 1, 'INT', 8, 'CB'],
    ['computers', 4, 'DEX+INT', 9, 'CA'],
    ['cryptography', 1, 'INT+WIL', 9, 'CA'],
    ['demolitions', 1, 'DEX+INT', 9, 'CA'],
    ['disguise', 1, 'CHA', 7, 'SB'],
    ['driving', 1, 'RFL+DEX', 8, 'SA'],
    ['escape-artist', 1, 'STR+DEX', 9, 'CA'],
    ['forgery', 1, 'DEX+INT', 8, 'SA'],
    ['gunnery', 1, 'RFL+DEX', 8, 'SA'],
    ['interest', 1, 'INT', 8, 'CB'],
    ['interest', 4, 'INT+WIL', 9, 'CA'],
    ['interrogation', 1, 'WIL+CHA', 9, 'CA'],
    ['investigation', 1, 'INT+WIL', 9, 'CA'],
    ['language', 1, 'INT+CHA', 8, 'SA'],
    ['leadership', 1, 'WIL+CHA', 8, 'SA'],
    ['martial-arts', 1, 'RFL', 7, 'SB'],
    ['martial-arts', 4, 'RFL+DEX', 8, 'SA'],
    ['medtech', 1, 'INT', 7, 'SB'],
    ['melee-weapons', 1, 'DEX', 7, 'SB'],
    ['melee-weapons', 4, 'RFL+DEX', 8, 'SA'],
    ['navigation', 1, 'INT', 7, 'SB'],
    ['negotiation', 1, 'CHA', 8, 'CB'],
    ['perception', 1, 'INT', 7, 'SB'],
    ['piloting', 1, 'RFL+DEX', 8, 'SA'],
    ['prestidigitation', 1, 'DEX', 7, 'SB'],
    ['prestidigitation', 4, 'RFL+DEX', 8, 'SA'],
    ['protocol', 1, 'WIL+CHA', 9, 'CA'],
    ['running', 1, 'RFL', 7, 'SB'],
    ['science', 1, 'INT+WIL', 9, 'CA'],
    ['security-system', 1, 'DEX+INT', 9, 'CA'],
    ['sensor-operations', 1, 'INT+WIL', 8, 'SA'],
    ['small-arms', 1, 'DEX', 7, 'SB'],
    ['stealth', 1, 'RFL+INT', 8, 'SA'],
    ['strategy', 1, 'INT+WIL', 9, 'CA'],
    ['streetwise', 1, 'CHA', 8, 'CB'],
    ['support-weapons', 1, 'DEX', 7, 'SB'],
    ['surgery', 1, 'DEX+INT', 9, 'CA'],
    ['survival', 1, 'BOD+INT', 9, 'CA'],
    ['swimming', 1, 'STR', 7, 'SB'],
    ['tactics', 1, 'INT+WIL', 9, 'CA'],
    ['technician', 1, 'DEX+INT', 9, 'CA'],
    ['thrown-weapons', 1, 'DEX', 7, 'SB'],
    ['tracking', 1, 'INT+WIL', 8, 'SA'],
    ['training', 1, 'INT+CHA', 9, 'CA'],
    ['zero-g-operations', 1, 'RFL', 7, 'SB'],
  ] as const;
  const abbrev: Record<string, string> = { strength: 'STR', body: 'BOD', dexterity: 'DEX', reflexes: 'RFL',
    intelligence: 'INT', willpower: 'WIL', charisma: 'CHA' };
  for (const [id, level, links, tn, code] of rows) {
    const stat = `skill:${id}` as const;
    const rating = catalog.skillRating(stat, level)!;
    expect(rating.Attributes.map(a => abbrev[a.slice(10)]).join('+'), stat).toBe(links);
    expect(rating.Complexity.ActionType[0] + rating.Complexity.TrainingLevel[0], stat).toBe(code);
    expect(catalog.skillTargetNumber(stat, level), stat).toBe(tn);
  }
});
