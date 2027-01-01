import { Catalog, StatRef } from './catalog';
import { bundledRules } from './rules-files';
import { XpLedger } from './xp';
import { evaluate } from './evaluate';
import { TagRegistry } from './tags/tags';
import { fieldAptitudeModifier, resolvePhenotype } from './phenotypes';
import { validateRules } from './validate';
import { Rules } from './rules';
import { groupAwardsBySource, previewExperience, resolveExperience } from './experience';

const catalog = new Catalog(bundledRules.catalog);

const str = { Stat: 'attribute:strength' as const };

const coreBirth = { year: 3076, context: { registry: new TagRegistry([]), tags: [], known: 'all' as const } };

function checkCharisma(info: ReturnType<typeof resolvePhenotype>, phenotype: string, year: number) {
  const early = year < 2860;
  const reduced = !early && year <= 2950;
  expect(info.attributes['attribute:charisma']).toMatchObject({
    Modifier: reduced ? -1 : 0, Maximum: reduced ? 7 : early || phenotype === 'mechwarrior' ? 9 : 8
  });
}

function checkBirthTraits(ledger: XpLedger, phenotype: string, early: boolean, emerging: boolean) {
  expect(ledger.total).toBe(0);
  expect(ledger.xp({ Stat: 'trait:reputation' })).toBe(early ? 100 : 0);
  expect(ledger.xp({ Stat: 'attribute:charisma' })).toBe(early ? -50 : 0);
  expect(ledger.xp({ Stat: 'trait:compulsion', Params: { trigger: 'Arrogant' } })).toBe(emerging && phenotype === 'mechwarrior' ? -100 : 0);
  const aerospace = !early && phenotype === 'aerospace';
  expect(ledger.level({ Stat: 'trait:g-tolerance' })).toBe(aerospace ? 1 : 0);
  expect(ledger.level({ Stat: 'trait:glass-jaw' })).toBe(aerospace ? -3 : 0);
  expect(ledger.level({ Stat: 'trait:toughness' })).toBe(!early && phenotype === 'elemental' ? 3 : 0);
}

function checkBirthModifiers(info: ReturnType<typeof resolvePhenotype>, phenotype: string, early: boolean, emerging: boolean) {
  const modifier = early ? 0 : emerging ? 1 : 2;
  if (phenotype === 'aerospace') for (const stat of ['attribute:dexterity', 'attribute:reflexes'] as const)
    expect(info.attributes[stat]?.Modifier).toBe(modifier);
  if (phenotype === 'elemental') expect(info.attributes[str.Stat]?.Modifier).toBe(modifier);
  if (phenotype === 'mechwarrior') expect(info.attributes['attribute:willpower']).toMatchObject(
    emerging ? { Modifier: 1, Maximum: 9 } : { Modifier: 0, Maximum: 8 }
  );
}

describe('birth years and aptitude', () => {
  // Era Digest: Golden Century, Early Clan Eugenics and Golden Century Phenotypes.
  it.each([2818, 2819, 2820, 2859, 2860, 2861, 2899, 2900, 2901, 2902, 2949, 2950, 2951, 2952])('uses birth year %i, not campaign year', year => {
    const clan = { ...coreBirth.context, tags: ['location:clan'] as const, years: { campaign: 3076 } };
    const trueborn = new XpLedger(catalog).add({ Stat: 'trait:trueborn' }, 200);
    const birth = { year, context: { ...clan, stats: { catalog, totals: trueborn.totals } } };
    const freeborn = { year, context: { ...clan, stats: { catalog, totals: new XpLedger(catalog).totals } } };
    const early = year < 2860;
    const emerging = year >= 2860 && year <= 2900;
    const normal = resolvePhenotype(catalog, undefined, freeborn);
    expect(normal.problems).toEqual([]);
    expect(resolveExperience(catalog, [], freeborn).ledger.xp({ Stat: 'trait:reputation' })).toBe(0);
    for (const phenotype of ['aerospace', 'elemental', 'mechwarrior']) {
      const info = resolvePhenotype(catalog, phenotype, birth);
      if (year < 2819) {
        expect(info.problems.join()).toContain('unavailable');
        continue;
      }
      expect(info.problems).toEqual([]);
      expect(resolvePhenotype(catalog, phenotype, freeborn).problems.join()).toContain('not eligible');
      if (early) expect(info.attributes).toEqual(normal.attributes);
      checkCharisma(info, phenotype, year);
      expect(!!info.fieldAptitude).toBe(year > 2900);
      const { ledger } = resolveExperience(catalog, [{ Stat: 'trait:phenotype', Params: { phenotype }, Quantity: 0 }], birth);
      checkBirthTraits(ledger, phenotype, early, emerging);
      checkBirthModifiers(info, phenotype, early, emerging);
    }
  });

  it('applies aptitude only to matching field skill instances', () => {
    const rules = new Rules(bundledRules);
    const fields = rules.fields(rules.year(3076)!);
    const elemental = resolvePhenotype(catalog, 'elemental', coreBirth);
    expect(fieldAptitudeModifier(elemental, fields, { Stat: 'skill:small-arms' })).toBe(-1);
    expect(fieldAptitudeModifier(elemental, fields, { Stat: 'skill:gunnery', Params: { subskill: 'battlesuit' } })).toBe(-1);
    expect(fieldAptitudeModifier(elemental, fields, { Stat: 'skill:gunnery', Params: { subskill: 'mech' } })).toBe(0);
    expect(fieldAptitudeModifier(resolvePhenotype(catalog, 'normal-human'), fields, { Stat: 'skill:small-arms' })).toBe(0);
    const mixed = [{ Id: 'field:example' as const, Label: 'Example', Skills: [
      { Or: [{ Stat: 'skill:gunnery' as const, Params: { subskill: 'air' } }, { Stat: 'skill:small-arms' as const }] },
      { Pick: { Count: 1, Options: [{ Stat: 'skill:language' as const, Params: { subskill: { Choose: true as const } } }] } }
    ] }];
    const custom = { ...elemental, fieldAptitudeField: 'field:example' };
    const gun = { Stat: 'skill:gunnery' as const, Params: { subskill: 'air' } };
    const language = { Stat: 'skill:language' as const, Params: { subskill: 'Japanese' } };
    expect(fieldAptitudeModifier(custom, mixed, gun)).toBeUndefined();
    expect(fieldAptitudeModifier(custom, mixed, language, [gun])).toBe(0);
    expect(fieldAptitudeModifier(custom, mixed, language, [language])).toBe(-1);
  });

  it('applies Clan Fighter Pilot only to the five Aerospace Warrior training skills', () => {
    const rules = new Rules(bundledRules);
    const fields = rules.fields(rules.year(3076)!);
    const aerospace = resolvePhenotype(catalog, 'aerospace', coreBirth);
    for (const skill of [
      { Stat: 'skill:gunnery' as const, Params: { subskill: 'aerospace' } },
      { Stat: 'skill:navigation' as const, Params: { subskill: 'space' } },
      { Stat: 'skill:piloting' as const, Params: { subskill: 'aerospace' } },
      { Stat: 'skill:sensor-operations' as const },
      { Stat: 'skill:tactics' as const, Params: { subskill: 'space' } }
    ]) expect(fieldAptitudeModifier(aerospace, fields, skill)).toBe(-1);
    expect(fieldAptitudeModifier(aerospace, fields, { Stat: 'skill:small-arms' })).toBe(0);
    expect(fieldAptitudeModifier(aerospace, fields, { Stat: 'skill:piloting', Params: { subskill: 'spacecraft' } })).toBe(0);
    expect(fieldAptitudeModifier(aerospace, [], { Stat: 'skill:sensor-operations' })).toBeUndefined();
  });
});

describe('phenotype eligibility', () => {
  it('applies free phenotype traits, including opposing-trait cancellation, without granting XP', () => {
    const raw = [{ Stat: 'trait:phenotype' as const, Params: { phenotype: 'aerospace' }, Quantity: 0 }];
    const base = resolveExperience(catalog, raw, coreBirth);
    expect(base.ledger.level({ Stat: 'trait:g-tolerance' })).toBe(1);
    expect(base.ledger.level({ Stat: 'trait:glass-jaw' })).toBe(-3);
    expect(base.ledger.total).toBe(0);
    const context = { registry: new TagRegistry([]), tags: [], known: 'all' as const,
      stats: { catalog, totals: base.ledger.totals, level: (ref: StatRef) => base.ledger.level(ref) } };
    expect(evaluate({ Stat: 'trait:glass-jaw', Op: '=', Level: 0 }, context)).toBe(false);
    expect(resolveExperience(catalog, JSON.parse(JSON.stringify(raw)), coreBirth).ledger.total).toBe(0);
    const again = resolveExperience(catalog, base.awards, coreBirth);
    expect(again.ledger.total).toBe(0);
    expect(again.ledger.level({ Stat: 'trait:glass-jaw' })).toBe(-3);
    const changed = previewExperience(catalog, raw, { Stat: 'trait:toughness', Quantity: 300 }, coreBirth);
    expect(changed.state.ledger.level({ Stat: 'trait:glass-jaw' })).toBe(0);
    expect(changed.poolCost).toBe(300);
    expect(changed.state.ledger.total).toBe(300);
    const elemental = resolveExperience(catalog, [{ Stat: 'trait:phenotype', Params: { phenotype: 'elemental' }, Quantity: 0 }], coreBirth);
    expect(elemental.ledger.level({ Stat: 'trait:toughness' })).toBe(3);
    expect(elemental.ledger.total).toBe(0);
  });

  it('resolves the core phenotype bonus traits and field aptitudes', () => {
    expect(resolvePhenotype(catalog, 'normal-human')).toMatchObject({ bonusTraits: [], fieldAptitude: undefined });
    expect(resolvePhenotype(catalog, 'aerospace', coreBirth)).toMatchObject({ bonusTraits: [
      { Stat: 'trait:g-tolerance' }, { Stat: 'trait:glass-jaw' }
    ], fieldAptitude: 'Clan Fighter Pilot' });
    expect(resolvePhenotype(catalog, 'elemental', coreBirth)).toMatchObject({ bonusTraits: [{ Stat: 'trait:toughness' }], fieldAptitude: 'Elemental' });
    expect(resolvePhenotype(catalog, 'mechwarrior', coreBirth)).toMatchObject({ bonusTraits: [], fieldAptitude: 'Clan MechWarrior' });
  });

  it('evaluates era eligibility using the actual birth year', () => {
    const data = structuredClone(bundledRules.catalog);
    const first = data.Phenotypes!.Entities[0].Timeline[0];
    if (!('Add' in first)) throw new Error('fixture');
    first.Add.Eligibility = { Tag: 'era:dark-age', Year: 'birth' };
    const registry = new TagRegistry([{ Id: 'era:dark-age', Label: 'Dark Age', Years: [{ From: 3101, Through: 3145 }] }]);
    const custom = new Catalog(data);
    const context = { registry, tags: [], known: 'all' as const, years: { campaign: 3140 } };
    expect(resolvePhenotype(custom, 'normal-human', { year: 3100, context }).problems.join()).toContain('not eligible');
    expect(resolvePhenotype(custom, 'normal-human', { year: 3101, context }).problems).toEqual([]);
  });

  it('treats the data-defined default as present and restricts core Clan phenotypes to trueborn births', () => {
    const rules = new Rules(bundledRules);
    const human = new XpLedger(catalog);
    expect(human.totals({ Stat: 'trait:phenotype', Params: { phenotype: 'normal-human' } })).toEqual([0]);
    const context = { registry: rules.tags, tags: ['location:clan'] as const, known: 'all' as const, stats: { catalog, totals: human.totals } };
    expect(resolvePhenotype(catalog, 'elemental', { year: 3059, context }).problems.join()).toContain('not eligible');
    const trueborn = new XpLedger(catalog).add({ Stat: 'trait:trueborn' }, 200);
    expect(resolvePhenotype(catalog, 'elemental', { year: 3059, context: { ...context, stats: { catalog, totals: trueborn.totals } } }).problems).toEqual([]);
    expect(resolvePhenotype(catalog, 'normal-human', { year: 3059, context: { ...context, stats: { catalog, totals: trueborn.totals } } }).problems.join()).toContain('not eligible');
  });

  it('excludes the Aerospace phenotype for a trueborn Ghost Bear without banning freeborn origins', () => {
    const rules = new Rules(bundledRules);
    const trueborn = new XpLedger(catalog).add({ Stat: 'trait:trueborn' }, 200);
    const birth = { year: 3076, context: { registry: rules.tags, tags: ['location:clan', 'affiliation:clan-ghost-bear'] as const, known: 'all' as const, stats: { catalog, totals: trueborn.totals } } };
    expect(resolvePhenotype(catalog, 'aerospace', birth).problems.join()).toContain('not eligible');
    expect(resolvePhenotype(catalog, 'mechwarrior', birth).problems).toEqual([]);
    const freeborn = new XpLedger(catalog);
    expect(resolvePhenotype(catalog, 'normal-human', { ...birth, context: { ...birth.context, stats: { catalog, totals: freeborn.totals } } }).problems).toEqual([]);
  });

  it('retains the ordinary MechWarrior aptitude for Ghost Bears without a pilot designation', () => {
    const rules = new Rules(bundledRules);
    const trueborn = new XpLedger(catalog).add({ Stat: 'trait:trueborn' }, 200);
    const birth = { year: 3076, context: { registry: rules.tags, tags: ['location:clan', 'affiliation:clan-ghost-bear'] as const, known: 'all' as const, stats: { catalog, totals: trueborn.totals } } };
    const phenotype = resolvePhenotype(catalog, 'mechwarrior', birth);
    const fields = rules.fields(rules.year(3076)!);
    expect(phenotype.fieldAptitude).toBe('Clan MechWarrior');
    expect(fieldAptitudeModifier(phenotype, fields, { Stat: 'skill:gunnery', Params: { subskill: 'mech' } })).toBe(-1);
  });
});

describe('scoring and validation', () => {
  it('separates purchased scores, modifiers and selected fully paid maximum adjustments', () => {
    const ledger = new XpLedger(catalog).add({ Stat: 'trait:phenotype', Params: { phenotype: 'elemental' } }, 0).add(str, 600);
    expect(ledger.attributeState(str.Stat)).toMatchObject({ purchased: 6, modifier: 2, effective: 8, effectiveMax: 9, purchasedMax: 7 });
    ledger.add({ Stat: 'trait:exceptional-attribute', Params: { attribute: str.Stat } }, 199);
    expect(ledger.attributeState(str.Stat).effectiveMax).toBe(9);
    ledger.add({ Stat: 'trait:exceptional-attribute', Params: { attribute: str.Stat } }, 1);
    expect(ledger.attributeState(str.Stat)).toMatchObject({ effectiveMax: 10, purchasedMax: 8 });
    expect(ledger.attributeState('attribute:body').effectiveMax).toBe(9);
    expect(evaluate({ ...str, Op: '>=', Level: 8 }, { registry: new TagRegistry([]), tags: [], known: 'all', stats: { catalog, totals: ledger.totals, level: ref => ledger.level(ref) } })).toBe(true);
    expect(evaluate({ Stat: 'trait:phenotype', Present: true }, { registry: new TagRegistry([]), tags: [], known: 'all', stats: { catalog, totals: ledger.totals } })).toBe(true);
  });

  it('uses birth revisions and preserves withdrawn historical definitions', () => {
    const data = structuredClone(bundledRules.catalog);
    data.Phenotypes!.Entities.push({ Id: 'phenotype:custom', Timeline: [
      { From: 3000, Add: { Label: 'Custom', Attributes: { 'attribute:strength': { Modifier: 1, Maximum: 8, Minimum: 1 } } } },
      { From: 3060, Set: { Attributes: { 'attribute:strength': { Modifier: 2, Maximum: 9, Minimum: 1 } } } },
      { From: 3070, Remove: true }
    ] });
    const custom = new Catalog(data);
    const birth = (year: number) => ({ year, context: { registry: new TagRegistry([]), tags: [], known: 'all' as const } });
    expect(resolvePhenotype(custom, 'custom', birth(3059)).attributes[str.Stat]!.Modifier).toBe(1);
    expect(resolvePhenotype(custom, 'custom', birth(3060)).attributes[str.Stat]!.Modifier).toBe(2);
    expect(resolvePhenotype(custom, 'custom', birth(3075)).problems.join()).toContain('unavailable');
    expect(resolvePhenotype(custom, 'custom', birth(3059)).problems).toEqual([]);
  });

  it('diagnoses overlapping compound birth variants and invalid bounds in rule validation', () => {
    const files = structuredClone(bundledRules);
    const info = files.catalog.Phenotypes!.Entities[0].Timeline[0];
    if (!('Add' in info)) throw new Error('fixture');
    info.Add.Variants = [
      { When: { Tag: 'location:clan' }, Attributes: {} },
      { When: { And: [{ Tag: 'location:clan' }, { Not: { Tag: 'upbringing:privileged' } }] }, Attributes: {} }
    ];
    info.Add.Attributes['attribute:strength'] = { Modifier: 20, Minimum: 1, Maximum: 8 };
    info.Add.Attributes['attribute:missing'] = { Modifier: 0, Minimum: 1, Maximum: 8 };
    const problems = validateRules(new Rules(files)).join();
    expect(problems).toContain('overlap');
    expect(problems).toContain('impossible');
    expect(problems).toContain('invalid attribute');
  });

  it('validates phenotype bonus trait and aptitude field references', () => {
    const files = structuredClone(bundledRules);
    const info = files.catalog.Phenotypes!.Entities[1].Timeline[0];
    if (!('Add' in info)) throw new Error('fixture');
    info.Add.BonusTraits = [{ Stat: 'skill:small-arms' }];
    info.Add.FieldAptitudeField = 'field:missing';
    const problems = validateRules(new Rules(files)).join();
    expect(problems).toContain('bonus trait must be');
    expect(problems).toContain('unknown aptitude field');
  });

  it('detects overlapping birth-trait variants using the existing requirement evaluator', () => {
    const files = structuredClone(bundledRules);
    const first = files.catalog.Phenotypes!.Entities[0].Timeline[0];
    if (!('Add' in first)) throw new Error('fixture');
    first.Add.Variants = [
      { When: { Stat: 'trait:trueborn', Op: '>=', Exp: 200 }, Attributes: {} },
      { When: { And: [{ Stat: 'trait:trueborn', Op: '=', Level: 2 }, { Tag: 'location:clan' }] }, Attributes: {} }
    ];
    expect(validateRules(new Rules(files)).join()).toContain('overlap');
  });
});

describe('identity and modifiers', () => {
  it('keeps zero-XP identity through grouping and uses signed over-cap correction once', () => {
    const raw = [{ Stat: 'trait:phenotype' as const, Params: { phenotype: 'elemental' }, Quantity: 0, source: 'Birth' }, { ...str, Quantity: 950, source: 'Stage 1' }];
    expect(groupAwardsBySource(catalog, raw)[0].Quantity).toBe(0);
    const before = resolveExperience(catalog, raw);
    expect(before.ledger.attributeState(str.Stat).effective).toBe(11);
    expect(before.ledger.excessXp(str)).toBe(250);
    const preview = previewExperience(catalog, raw, { ...str, Quantity: -250 });
    expect(preview.poolCost).toBe(-250);
    expect(preview.state.ledger.level(str)).toBe(9);
    expect(resolveExperience(catalog, [...raw, { ...str, Quantity: -250, source: 'optimization' }]).ledger.total).toBe(preview.state.ledger.total);
  });

  it('translates negative modifiers to purchased minima without discarding partial XP', () => {
    const ledger = new XpLedger(catalog).add({ Stat: 'trait:phenotype', Params: { phenotype: 'aerospace' } }, 0).add(str, 225);
    expect(ledger.attributeState(str.Stat)).toMatchObject({ purchased: 2, effective: 1, purchasedMin: 2, purchasedMax: 8 });
    expect(ledger.excessXp(str)).toBe(25);
  });

  it('resolves compound birth affiliation variants and data corrections without persisted scores', () => {
    const files = structuredClone(bundledRules);
    files.catalog.Phenotypes!.Entities.push({ Id: 'phenotype:custom', Timeline: [{ From: 3000, Add: {
      Label: 'Custom', Attributes: {}, Variants: [
        { When: { And: [{ Tag: 'location:clan' }, { Tag: 'upbringing:privileged' }] }, Attributes: { 'attribute:strength': { Modifier: 2, Minimum: 1, Maximum: 9 } } },
        { When: { And: [{ Tag: 'location:clan' }, { Not: { Tag: 'upbringing:privileged' } }] }, Attributes: { 'attribute:strength': { Modifier: 1, Minimum: 1, Maximum: 8 } } }
      ]
    } }] });
    const rules = new Rules(files);
    expect(validateRules(rules)).toEqual([]);
    expect(rules.catalog.validate({ Stat: 'trait:phenotype', Params: { phenotype: 'custom' } }, 'test')).toEqual([]);
    const birth = { year: 3059, context: { registry: rules.tags, tags: ['location:clan', 'upbringing:privileged'] as const, known: 'all' as const } };
    const raw = [{ Stat: 'trait:phenotype' as const, Params: { phenotype: 'custom' }, Quantity: 0 }, { ...str, Quantity: 600 }];
    expect(resolveExperience(rules.catalog, raw, birth).ledger.level(str)).toBe(8);
    expect(resolveExperience(rules.catalog, raw, { ...birth, context: { ...birth.context, tags: ['location:clan'] } }).ledger.level(str)).toBe(7);
    const saved = JSON.stringify(raw);
    const event = files.catalog.Phenotypes!.Entities.at(-1)!.Timeline[0];
    if (!('Add' in event)) throw new Error('fixture');
    event.Add.Variants![0].Attributes[str.Stat]!.Modifier = 3;
    expect(resolveExperience(new Catalog(files.catalog), JSON.parse(saved), birth).ledger.level(str)).toBe(9);
    expect(JSON.stringify(raw)).toBe(saved);
  });
});
