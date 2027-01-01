import { describe, expect, it } from 'vitest';
import { affiliationFieldGroups, comStarMilitaryAwards } from './affiliation-benefits';
import { externalService, isOrder, Rules, Subaffiliation } from './rules';
import { at } from './timeline';
import { bundledRules } from './rules-files';
import { evaluate } from './evaluate';
import { XpLedger } from './xp';
import { applicable, expandExperience, resolveExperience, toAward } from './experience';

// A Time of War transcript 455–492, 606–655; Era Reports 3052 and 3062 affiliation sections.
const rules = new Rules(bundledRules);
const choose = { subskill: { Choose: true as const } };
const affiliation = (id: string, year: number) => rules.affiliations(rules.year(year)!).find(item => item.Id === `affiliation:${id}`)!;
const sub = (id: string, year: number) => affiliation('federated-suns', year).Subaffiliations.find(item => item.Id === `subaffiliation:${id}`)!;

function requireClan(clan: Subaffiliation | undefined): Subaffiliation {
  if (!clan) throw new Error('Expected a selectable Clan');
  return clan;
}

describe('Post-Jihad House packages (FM:3085 pp. 232–233)', () => {
  it.each([3080, 3081, 3082, 3084, 3085, 3086, 3087])('resolves the Capellan changes in %i', year => {
    const primary = affiliation('capellan-confederation', year);
    expect(primary.Citation?.Book).toBe(year >= 3081 ? 'book:field-manual-3085' : 'book:a-time-of-war');
    const origins = primary.Subaffiliations;
    const awards = (id: string) => origins.find(s => s.Id === 'subaffiliation:' + id)!.Experience;
    const sian = awards('sian-commonality');
    expect(sian).toContainEqual({ Stat: 'trait:compulsion', Params: { trigger: 'Hatred of FedSuns' }, Quantity: year > 3085 ? -75 : -135 });
    expect(sian.some(a => a.Quantity === -60)).toBe(year > 3085);
    expect(awards('capella-commonality').some(a => 'Stat' in a && a.Stat === 'skill:negotiation')).toBe(year >= 3081);
    expect(awards('st-ives-commonality')).toContainEqual({ Stat: 'trait:wealth', Quantity: year >= 3081 ? 10 : 50 });
    if (year < 3081) return;
    const regions = origins.filter(s => ['Liao Commonality', 'Sarna Commonality'].includes(s.Label));
    expect(regions.map(s => s.Label)).toEqual([year > 3085 ? 'Sarna Commonality' : 'Liao Commonality']);
    expect(regions[0].Experience).toContainEqual({ Stat: 'attribute:willpower', Quantity: 25 });
    const languages = regions[0].Experience.find(a => 'Or' in a);
    expect(languages && 'Or' in languages && languages.Or.map(a => a.Params?.['subskill'])).toEqual(expect.arrayContaining(['French', 'Swedish', 'Greek', 'Arabic']));
    expect(awards('st-ives-commonality')).toContainEqual({ Stat: 'skill:martial-arts', Quantity: 15 });
  });

  it.each([3069, 3070, 3071, 3072, 3080, 3081, 3082, 3083])('resolves Combine districts and Azami in %i', year => {
    const districts = affiliation('draconis-combine', year).Subaffiliations;
    const names = districts.map(s => s.Label);
    expect(names.includes('Galedon District')).toBe(year <= 3070);
    expect(names.includes('New Samarkand District')).toBe(year > 3070);
    if (year > 3070) expect(districts.find(s => s.Label === 'New Samarkand District')!.Experience)
      .toContainEqual({ Stat: 'skill:melee-weapons', Quantity: 15 });
    if (year < 3080) return;
    expect(names.includes('Dieron District')).toBe(year <= 3081);
    const azami = districts.find(s => s.Label === 'Azami')!;
    expect(azami.Experience.some(a => 'Stat' in a && a.Stat === 'skill:language' && a.Quantity === -10)).toBe(year >= 3081);
  });

  it.each([3079, 3080, 3081, 3082])('distinguishes Outback renaming from March revisions in %i', year => {
    expect(!!sub('outback', year)).toBe(year < 3080);
    expect(!!sub('periphery-march', year)).toBe(year >= 3080);
    expect(sub('capellan-march', year).Experience.some(a => 'Stat' in a && a.Stat === 'trait:equipped' && a.Quantity === 50)).toBe(year >= 3081);
    expect(sub('draconis-march', year).Experience.some(a => 'Stat' in a && a.Stat === 'skill:negotiation')).toBe(year >= 3081);
    expect(sub('crucis-march', year).Experience).toEqual(sub('crucis-march', 3076).Experience);
  });
});

describe('Terran origins', () => {
  // Age of War: Affiliation Restrictions; Era Report 2750 p. 152 replaces the core roster.
  it.each([2399, 2400, 2401, 2699, 2700, 2701, 2779, 2780, 2781])('uses the birth roster in %i', year => {
    const terran = affiliation('terran', year);
    if (year < 2400 || year >= 2700 && year < 2780) return expect(terran).toBeUndefined();
    expect(terran.Cost).toBe(240);
    expect(terran.Subaffiliations.map(s => s.Label)).toEqual([
      'Belter', 'Lunar Citizen', 'Martian Citizen', 'Outer System Citizen', 'Terran Citizen', 'Venusian Citizen'
    ]);
    expect(terran.Experience).toContainEqual({ Stat: 'attribute:edge', Quantity: -150 });
    expect(terran.Experience).toContainEqual({ Stat: 'skill:language', Quantity: 25, Params: { subskill: 'English' } });
    expect(terran.FlexibleExperience).toBeUndefined();
  });

  // FM:3085 p. 238 replaces both instances, not just the parent.
  it.each([3078, 3079, 3080, 3081, 3082, 3083])('updates Terran compulsions and Republic membership in %i', year => {
    const terran = affiliation('terran', year);
    const citizen = terran.Subaffiliations.find(s => s.Label === 'Terran Citizen')!;
    for (const part of [terran, citizen]) {
      expect(part.Experience).toContainEqual({ Stat: 'trait:compulsion', Quantity: -75,
        Params: { trigger: year >= 3079 ? 'Terran Arrogance' : 'Distrust of Non-Terrans' } });
    }
    expect(terran.Prereq).toEqual(year >= 3082 ? { Tag: 'affiliation:republic-first-generation' } : undefined);
  });

  it.each([3080, 3081, 3082, 3099, 3100, 3101])('checks first-generation membership in %i', year => {
    const republic = affiliation('republic-first-generation', year);
    expect(!!republic).toBe(year >= 3081 && year <= 3100);
    if (!republic) return;
    expect(isOrder(republic)).toBe(true);
    expect(republic.Cost).toBe(100);
    expect(republic.Experience).toContainEqual({ Stat: 'skill:language', Params: choose, Quantity: 5 });
    for (const [vehicle, property, citizenship, allowed] of [[0, 0, 0, true], [100, 0, 0, false], [0, 100, 0, false], [0, 100, 200, true]] as const) {
      const totals = new XpLedger(rules.catalog).add({ Stat: 'trait:vehicle-level' }, vehicle)
        .add({ Stat: 'trait:property' }, property).add({ Stat: 'trait:citizenship' }, citizenship).totals;
      expect(evaluate(republic.Prereq!, { registry: rules.tags, tags: [], known: 'all', stats: { catalog: rules.catalog, totals } })).toBe(allowed);
    }
  });

  it.each([49, 50, 51])('checks the first-generation age limit at %i', age => {
    const birthYear = 3145 - age;
    const origins = rules.affiliations(rules.year(birthYear)!, { birthYear, campaignYear: 3145 });
    expect(origins.some(a => a.Label === 'Republic of the Sphere (First Generation)')).toBe(age >= 50);
  });

  it('limits splinter Skills to the printed Field combinations (Dark Age p. 24)', () => {
    const subs = affiliation('republic-of-the-sphere', 3133).Subaffiliations;
    const groups = (name: string, caste?: string) => {
      const sub = subs.find(item => item.Label.endsWith('— ' + name))!;
      const choice = caste ? sub.Overlays!.find(item => item.Label === caste)! : sub;
      return affiliationFieldGroups(rules, rules.year(3133)!, choice.Tags ?? [], { affiliation: 'Republic' })!;
    };
    const careers = (name: string) => groups(name).map(group => group.filter(s => s.Stat === 'skill:career').map(s => s.Params?.['subskill']));
    expect(careers("Bannson's Raiders").flat()).toContain('Anthropologist');
    expect(careers("Bannson's Raiders").flat()).not.toContain('Police');
    expect(careers("Dragon's Fury").flat()).not.toContain('Anthropologist');
    expect(careers("Dragon's Fury")).not.toContainEqual(expect.arrayContaining(['Police', 'Soldier']));
    expect(careers('Highlanders')).toContainEqual(expect.arrayContaining(['Police', 'Soldier']));
    expect(groups('Steel Wolves', 'Scientist')).toBeUndefined();
    expect(groups('Steel Wolves', 'Elemental').flat()).not.toContainEqual({ Stat: 'skill:career', Params: { subskill: 'Soldier' } });
    expect(groups('Steel Wolves', 'Elemental').flat()).toContainEqual({ Stat: 'skill:climbing' });
  });

  it('waives the vehicle ban but not the need for recognized Citizenship for Property', () => {
    const republic = affiliation('republic-of-the-sphere', 3133);
    for (const [vehicle, property, allowed] of [[100, 0, true], [0, 100, false]] as const) {
      const totals = new XpLedger(rules.catalog).add({ Stat: 'trait:vehicle-level' }, vehicle)
        .add({ Stat: 'trait:property' }, property).add({ Stat: 'trait:citizenship' }, 200).totals;
      const context = { registry: rules.tags, known: 'all' as const, stats: { catalog: rules.catalog, totals } };
      expect(evaluate(republic.Prereq!, { ...context, tags: ['origin:republic-splinter'] })).toBe(allowed);
      expect(evaluate(republic.Prereq!, { ...context, tags: [] })).toBe(!allowed);
    }
  });

  it.each([3132, 3133, 3134, 3139, 3140, 3141, 3142])('requires Outer Prefecture for Republican splinters in %i', year => {
    const subs = affiliation('republic-of-the-sphere', year)!.Subaffiliations;
    const splinters = subs.filter(s => s.Tags?.includes('origin:republic-splinter'));
    expect(splinters).toHaveLength(year >= 3133 && year <= 3140 ? 8 : 0);
    const outer = subs.find(s => s.Label === 'Outer Prefecture Republican');
    for (const sub of splinters) {
      expect(sub.Cost).toBe(300);
      expect(sub.Experience.slice(0, outer!.Experience.length)).toEqual(outer!.Experience);
      for (const tags of [[], ['field:basic-training'], ['field:clan-basic-training']] as const)
        expect(evaluate(sub.Prereq!, { registry: rules.tags, tags: [...tags], known: 'all' })).toBe(!!tags.length);
    }
  });

  it.each([3100, 3101, 3102, 3139, 3140, 3141, 3142])('resolves the Dark Age Republic in %i', year => {
    const republic = affiliation('republic-of-the-sphere', year);
    expect(!!republic).toBe(year >= 3101);
    if (!republic) return;
    expect(republic.Cost).toBe(250);
    expect(republic.Experience).toContainEqual({ Stat: 'trait:reputation', Quantity: 100 });
    expect(republic.Subaffiliations.some(s => s.Label === 'Outer Prefecture Republican')).toBe(year <= 3140);
    const terran = republic.Subaffiliations.find(s => s.Label === 'Terran System Republican')!;
    const core = affiliation('terran', 3076).Subaffiliations.filter(s => s.Label !== 'Venusian Citizen');
    expect(terran.Overlays?.map(s => [s.Label, s.Experience])).toEqual(core.map(s => [s.Label, s.Experience]));
    expect(terran.Experience).toContainEqual({ Stat: 'trait:compulsion', Params: { trigger: 'Terran Arrogance' }, Quantity: -100 });
  });

  // Core p. 62 limits birth; FM:3085 Terran separately limits character creation.
  it.each([3058, 3059, 3060])('checks Venusian birth in %i independently of creation', birthYear => {
    for (const campaignYear of [3074, 3075, 3076]) {
      for (const entry of [birthYear, 3073]) {
        const terran = rules.affiliations(rules.year(entry)!, { birthYear, campaignYear })
          .find(a => a.Id === 'affiliation:terran')!;
        expect(terran.Subaffiliations.some(s => s.Label === 'Venusian Citizen')).toBe(birthYear <= 3059 && campaignYear <= 3075);
        expect(terran.Subaffiliations.some(s => s.Label === 'Martian Citizen')).toBe(true);
      }
    }
  });
});

describe('Golden Century Clan packages', () => {
  // Era Digest: Golden Century, Ghost Bear, Hell's Horses and Notes. Both changes say "after".
  it.each([2800, 2869, 2870, 2871, 2920, 2921, 2922, 2950])('resolves Golden Century Ghost Bear and Hell’s Horses in campaign %i', campaignYear => {
    const birthYear = campaignYear - 25;
    const [home] = rules.affiliations(rules.year(birthYear)!, { birthYear, campaignYear, goldenCentury: true });
    const bear = home.Subaffiliations.find(s => s.Label === 'Ghost Bear')!;
    expect(bear.Tags).toContain('affiliation:clan-ghost-bear');
    const hate = (trigger: string, Quantity: number) => ({ Stat: 'trait:compulsion', Params: { trigger }, Quantity });
    expect(bear.Experience).toEqual([
      { Stat: 'attribute:strength', Quantity: 25 }, { Stat: 'attribute:body', Quantity: 25 },
      { Stat: 'attribute:intelligence', Quantity: -50 }, { Stat: 'attribute:willpower', Quantity: -50 },
      ...(campaignYear > 2921 ? [hate("Hate Hell's Horses", -200)] :
        [hate("Distrust Hell's Horses", -100), hate('Hate Clan Wolf', -100)]),
      { Stat: 'trait:exceptional-attribute', Params: { attribute: 'attribute:strength' }, Quantity: 50 },
      { Stat: 'trait:patient', Quantity: 80 }, { Stat: 'trait:slow-learner', Quantity: -50 },
      { Stat: 'skill:art', Params: choose, Quantity: 10 },
      { Stat: 'skill:protocol', Params: { subskill: 'Ghost Bear' }, Quantity: 10 }
    ]);
    const horses = home.Subaffiliations.find(s => s.Id === 'subaffiliation:clan-hells-horses-homeworld')!;
    expect(horses.Tags).toContain('affiliation:clan-hells-horses');
    // S07: the printed note names Ghost Bear, but the asterisk marks Hate Ghost Bears.
    expect(horses.Citation?.Notes?.join()).toContain('Ghost Bear hatred');
    expect(horses.Experience).toEqual([
      { Stat: 'attribute:strength', Quantity: 50 }, { Stat: 'attribute:body', Quantity: 50 },
      { Stat: 'attribute:willpower', Quantity: 25 },
      ...(campaignYear > 2921 ? [hate('Hate Ghost Bears', -200)] : [
        hate('Hate Fire Mandrill', -100), { Stat: 'trait:reputation', Quantity: -50 }, { Stat: 'trait:impatient', Quantity: -50 }
      ]),
      { Stat: 'trait:equipped', Quantity: 25 }, { Stat: 'trait:toughness', Quantity: 40 },
      { Stat: 'skill:melee-weapons', Quantity: 10 }, { Stat: 'skill:navigation', Params: { subskill: 'ground' }, Quantity: 15 },
      { Stat: 'skill:protocol', Params: { subskill: "Hell's Horses" }, Quantity: 10 },
      { Stat: 'skill:survival', Params: { subskill: 'Desert' }, Quantity: 15 },
      { Stat: 'skill:tactics', Params: { subskill: 'infantry' }, Quantity: 10 }
    ]);
    for (const clan of [bear, horses])
      expect(clan.Overlays?.map(o => o.Id)).toEqual(['caste:scientist', 'caste:technician', 'caste:merchant',
        'caste:laborer', 'caste:mechwarrior', 'caste:elemental', 'caste:aerospace', 'caste:warrior-other',
        ...(campaignYear > 2870 ? ['caste:elemental-advanced'] : [])]);
  });
});

type ClanLookup = (id: string) => Subaffiliation;

function checkEarlyClanAwards(clan: ClanLookup) {
  expect(clan('blood-spirit').Experience).toEqual([
    { Stat: 'attribute:body', Quantity: 25 }, { Stat: 'attribute:willpower', Quantity: 50 },
    { Stat: 'trait:compulsion', Params: { trigger: 'Hate Clan Burrock' }, Quantity: -40 },
    { Stat: 'trait:equipped', Quantity: -25 },
    { Stat: 'skill:interest', Params: { subskill: 'Clan History' }, Quantity: 25 },
    { Stat: 'skill:martial-arts', Quantity: 15 }, { Stat: 'skill:small-arms', Quantity: 15 },
    { Stat: 'skill:protocol', Params: { subskill: 'Blood Spirit' }, Quantity: 10 }
  ]);
  expect(clan('burrock').Experience).toEqual([
    { Stat: 'attribute:intelligence', Quantity: 50 },
    { Stat: 'trait:compulsion', Params: { trigger: 'Hate Clan Blood Spirit' }, Quantity: -50 },
    { Stat: 'trait:equipped', Quantity: -50 }, { Stat: 'skill:negotiation', Quantity: 5 },
    { Stat: 'skill:perception', Quantity: 10 }, { Stat: 'skill:protocol', Params: { subskill: 'Burrock' }, Quantity: 10 }
  ]);
  expect(clan('cloud-cobra').Experience).toEqual([
    { Stat: 'attribute:intelligence', Quantity: 40 }, { Stat: 'attribute:willpower', Quantity: 40 },
    { Stat: 'trait:compulsion', Params: { trigger: 'Religious Faith' }, Quantity: -75 },
    { Stat: 'trait:equipped', Quantity: -35 }, { Stat: 'trait:patient', Quantity: 75 },
    { Stat: 'skill:interest', Params: { subskill: { Choose: 'Theology/{}' } }, Quantity: 20 },
    { Stat: 'skill:protocol', Params: { subskill: 'Cloud Cobra' }, Quantity: 10 }
  ]);
  expect(clan('coyote').Experience).toEqual([
    { Stat: 'attribute:intelligence', Quantity: 50 }, { Stat: 'attribute:willpower', Quantity: -20 },
    { Or: [{ Stat: 'trait:custom-vehicle' }, { Stat: 'trait:natural-aptitude', Params: { skill: 'skill:computers' } },
      { Stat: 'trait:natural-aptitude', Params: { skill: 'skill:technician', ...choose } }, { Stat: 'trait:vehicle-level' }], Quantity: 20 },
    { Stat: 'skill:interest', Params: { subskill: 'Coyote Rituals' }, Quantity: 10 },
    { Stat: 'skill:protocol', Params: { subskill: 'Coyote' }, Quantity: 10 },
    { Stat: 'skill:survival', Params: choose, Quantity: 5 }
  ]);
}

function checkClanLanguageChoices(clan: ClanLookup) {
  const mandrill = clan('fire-mandrill');
  const languages = ['Chinese', 'French', 'German', 'Japanese', 'Russian', 'Spanish'];
  expect(mandrill.SecondaryLanguages).toEqual(languages.map(subskill => ({ Language: { Stat: 'skill:language', Params: { subskill } } })));
  expect(mandrill.Experience).toEqual([
    { Stat: 'attribute:willpower', Quantity: 25 },
    { Or: ['strength', 'body', 'dexterity', 'reflexes', 'intelligence', 'charisma', 'edge'].map(id => ({ Stat: 'attribute:' + id })), Quantity: -20 },
    { Stat: 'trait:compulsion', Params: { trigger: 'Fire Mandrill Fanaticism' }, Quantity: -25 },
    { Stat: 'trait:enemy', Params: { identity: 'Rival Kindraa' }, Quantity: -25 },
    { Stat: 'trait:reputation', Quantity: -50 },
    { Or: [{ Stat: 'trait:combat-sense' }, { Stat: 'trait:exceptional-attribute', Params: { attribute: { Choose: true } } },
      { Stat: 'trait:fast-learner' }, { Stat: 'trait:natural-aptitude', Params: { skill: { Choose: true } } }, { Stat: 'trait:sixth-sense' }], Quantity: 100 },
    { Stat: 'skill:language', Params: { subskill: { Choose: languages } }, Quantity: 20 },
    { Stat: 'skill:martial-arts', Quantity: 15 }, { Stat: 'skill:protocol', Params: { subskill: 'Fire Mandrill' }, Quantity: 10 },
    { Stat: 'skill:protocol', Params: { subskill: 'Kindraa' }, Quantity: 15 },
    { Or: [{ Stat: 'skill:leadership' }, { Stat: 'skill:melee-weapons' }, { Stat: 'skill:negotiation' },
      { Stat: 'skill:perception' }, { Stat: 'skill:tactics', Params: choose }], Quantity: 10 }
  ]);
  const scorpion = clan('goliath-scorpion');
  const russian = { Stat: 'skill:language', Params: { subskill: 'Russian' } };
  const battle = { Stat: 'skill:language', Params: { subskill: 'Goliath Scorpion Battle Language' } };
  expect(scorpion.SecondaryLanguages).toEqual([{ Language: russian }, { Language: battle, Prereq: { Tag: 'caste:warrior' } }]);
  expect(scorpion.Experience).toEqual([
    { Stat: 'attribute:dexterity', Quantity: 50 }, { Stat: 'attribute:intelligence', Quantity: 50 },
    { Stat: 'attribute:willpower', Quantity: -50 },
    { Stat: 'trait:compulsion', Params: { trigger: 'Necrosia Addiction' }, Quantity: -75 },
    { Stat: 'trait:compulsion', Params: { trigger: 'Nostalgic' }, Quantity: -25 },
    { Or: [{ Stat: 'trait:exceptional-attribute', Params: { attribute: 'attribute:intelligence' } },
      { Stat: 'trait:natural-aptitude', Params: { skill: 'skill:gunnery', ...choose } },
      { Stat: 'trait:natural-aptitude', Params: { skill: 'skill:melee-weapons' } },
      { Stat: 'trait:natural-aptitude', Params: { skill: 'skill:interest', ...choose } }], Quantity: 50 },
    { Stat: 'skill:interest', Params: { subskill: 'Star League History' }, Quantity: 20 },
    { Or: [russian, battle], Quantity: 10 },
    { Stat: 'skill:melee-weapons', Quantity: 10 }, { Stat: 'skill:protocol', Params: { subskill: 'Goliath Scorpion' }, Quantity: 10 }
  ]);
}

function checkClanFixedAwards(clan: ClanLookup) {
  // Era Digest: Golden Century p. 18 includes Combat Sense in the Ice Hellion package.
  expect(clan('ice-hellion').Experience).toEqual([
    { Stat: 'attribute:dexterity', Quantity: 25 }, { Stat: 'attribute:reflexes', Quantity: 50 },
    { Stat: 'trait:combat-sense', Quantity: 50 },
    { Stat: 'trait:impatient', Quantity: -50 }, { Stat: 'trait:reputation', Quantity: -50 },
    { Stat: 'skill:interest', Params: { subskill: 'Clan Remembrance' }, Quantity: 10 },
    { Stat: 'skill:martial-arts', Quantity: 10 }, { Stat: 'skill:negotiation', Quantity: 10 },
    { Stat: 'skill:protocol', Params: { subskill: 'Ice Hellion' }, Quantity: 10 },
    { Stat: 'skill:survival', Params: { subskill: 'Arctic' }, Quantity: 10 }
  ]);
  expect(clan('jade-falcon-homeworld').Experience).toEqual([
    { Stat: 'attribute:willpower', Quantity: 50 }, { Stat: 'attribute:edge', Quantity: 25 },
    { Stat: 'trait:compulsion', Params: { trigger: 'Falcon Pride' }, Quantity: -100 },
    { Stat: 'trait:compulsion', Params: { trigger: 'Hate Clan Wolf' }, Quantity: -50 },
    { Stat: 'trait:equipped', Quantity: 20 }, { Stat: 'trait:reputation', Quantity: 100 },
    { Stat: 'skill:martial-arts', Quantity: 10 }, { Stat: 'skill:negotiation', Quantity: 10 },
    { Stat: 'skill:protocol', Params: { subskill: 'Jade Falcon' }, Quantity: 10 }
  ]);
  expect(clan('mongoose').Experience).toEqual([
    { Stat: 'attribute:intelligence', Quantity: 25 }, { Stat: 'attribute:charisma', Quantity: 25 },
    { Stat: 'attribute:willpower', Quantity: 10 }, { Stat: 'trait:connections', Quantity: 25 },
    { Stat: 'trait:impatient', Quantity: -50 }, { Stat: 'skill:leadership', Quantity: 10 },
    { Stat: 'skill:negotiation', Quantity: 10 }, { Stat: 'skill:perception', Quantity: 10 },
    { Stat: 'skill:protocol', Params: { subskill: 'Mongoose' }, Quantity: 10 }
  ]);
  expect(clan('nova-cat-homeworld').Experience).toEqual([
    { Stat: 'attribute:intelligence', Quantity: 25 }, { Stat: 'attribute:edge', Quantity: 25 },
    { Stat: 'trait:compulsion', Params: { trigger: 'Distrust Smoke Jaguars' }, Quantity: -100 },
    { Stat: 'trait:sixth-sense', Quantity: 100 },
    { Stat: 'skill:interest', Params: { subskill: 'Nova Cat Vision Quest' }, Quantity: 15 },
    { Stat: 'skill:protocol', Params: { subskill: 'Nova Cat' }, Quantity: 10 }
  ]);
}

describe('Golden Century origins', () => {
  // Era Digest: Golden Century, Affiliation Restrictions and Homeworld Clan; core p. 61.
  it.each([2799, 2800, 2801, 2949, 2950, 2951])('limits only Golden Century campaigns in %i', campaignYear => {
    const birthYear = campaignYear - 25;
    const year = rules.year(birthYear)!;
    const context = { birthYear, campaignYear };
    const ordinary = rules.affiliations(year, context);
    expect(ordinary.some(a => a.Id === 'affiliation:homeworld-clan')).toBe(false);
    const choices = rules.affiliations(year, { ...context, goldenCentury: true });
    if (campaignYear < 2800 || campaignYear > 2950) return expect(choices).toEqual(ordinary);
    expect(choices.map(a => a.Id)).toEqual(['affiliation:homeworld-clan']);
    // Golden Century pp. 18–19: Widowmaker uses Wolf; Wolverine and Wolf-in-Exile are unavailable.
    expect(choices[0].Subaffiliations.map(s => s.Label).sort()).toEqual([
      'Blood Spirit', 'Burrock', 'Cloud Cobra', 'Coyote', 'Fire Mandrill', 'Ghost Bear', 'Goliath Scorpion',
      "Hell's Horses", 'Ice Hellion', 'Jade Falcon', 'Mongoose', 'Nova Cat', 'Sea Fox', 'Smoke Jaguar',
      'Snow Raven', 'Star Adder', 'Steel Viper', 'Wolf'
    ]);
    const clan = (id: string) => choices[0].Subaffiliations.find(s => s.Id === 'subaffiliation:clan-' + id)!;
    checkEarlyClanAwards(clan);
    checkClanLanguageChoices(clan);
    checkClanFixedAwards(clan);
    // Golden Century p. 18 retains Protocol/Diamond Shark before the 2985 name change.
    const fox = clan('sea-fox-homeworld');
    expect(fox.Label).toBe('Sea Fox');
    expect(choices[0].Subaffiliations.map(s => s.Label)).not.toContain('Diamond Shark');
    expect(fox.Experience).toEqual([
      { Stat: 'attribute:intelligence', Quantity: 25 }, { Stat: 'attribute:charisma', Quantity: 25 },
      { Stat: 'attribute:willpower', Quantity: 10 }, { Stat: 'attribute:edge', Quantity: -50 },
      { Stat: 'trait:connections', Quantity: 25 }, { Stat: 'trait:equipped', Quantity: 25 },
      { Stat: 'trait:reputation', Quantity: -25 }, { Stat: 'skill:negotiation', Quantity: 15 },
      { Stat: 'skill:perception', Quantity: 10 },
      { Stat: 'skill:protocol', Params: { subskill: 'Diamond Shark' }, Quantity: 10 }
    ]);
    const raven = clan('snow-raven-homeworld');
    expect(raven.Experience).toEqual([
      { Stat: 'attribute:intelligence', Quantity: 25 }, { Stat: 'attribute:willpower', Quantity: 25 },
      { Stat: 'attribute:charisma', Quantity: 25 },
      { Stat: 'trait:compulsion', Params: { trigger: 'Paranoia' }, Quantity: -200 },
      { Stat: 'trait:connections', Quantity: 50 }, { Stat: 'trait:equipped', Quantity: 75 },
      { Stat: 'trait:patient', Quantity: 25 }, { Stat: 'skill:negotiation', Quantity: 15 },
      { Stat: 'skill:protocol', Params: { subskill: 'Snow Raven' }, Quantity: 20 },
      { Stat: 'skill:zero-g-operations', Quantity: 15 }
    ]);
    expect(choices[0].Subaffiliations.filter(s => s.Overlays?.some(o => o.Id === 'caste:aerospace-naval'))).toEqual([raven]);
    expect(raven.Overlays?.map(o => o.Id)).toEqual([...clan('blood-spirit').Overlays!.map(o => o.Id), 'caste:aerospace-naval']);
    expect(clan('smoke-jaguar-homeworld').Experience).toEqual([
      { Stat: 'attribute:reflexes', Quantity: 50 }, { Stat: 'attribute:willpower', Quantity: 50 },
      { Stat: 'trait:combat-sense', Quantity: 100 },
      { Stat: 'trait:compulsion', Params: { trigger: 'Distrust Nova Cats' }, Quantity: -75 },
      { Or: [{ Stat: 'trait:compulsion', Params: { trigger: 'Hate Clan Mongoose' } }, { Stat: 'trait:reputation' }], Quantity: -100 },
      { Stat: 'skill:leadership', Quantity: 15 },
      { Stat: 'skill:protocol', Params: { subskill: 'Smoke Jaguar' }, Quantity: 10 }
    ]);
    expect(clan('star-adder').Experience).toEqual([
      { Stat: 'attribute:intelligence', Quantity: 25 }, { Stat: 'attribute:willpower', Quantity: 50 },
      { Stat: 'attribute:charisma', Quantity: -25 }, { Stat: 'trait:combat-sense', Quantity: 50 },
      { Stat: 'trait:compulsion', Params: { trigger: 'Clan Honor' }, Quantity: -50 },
      { Stat: 'skill:leadership', Quantity: 5 }, { Stat: 'skill:perception', Quantity: 10 },
      { Stat: 'skill:protocol', Params: { subskill: 'Star Adder' }, Quantity: 10 }
    ]);
    expect(clan('steel-viper').Experience).toEqual([
      { Stat: 'attribute:intelligence', Quantity: 25 }, { Stat: 'attribute:willpower', Quantity: 50 },
      { Stat: 'trait:compulsion', Params: { trigger: 'Clan Honor' }, Quantity: -75 },
      { Stat: 'trait:connections', Quantity: 25 }, { Stat: 'skill:negotiation', Quantity: 10 },
      { Stat: 'skill:protocol', Params: { subskill: 'Steel Viper' }, Quantity: 15 },
      { Stat: 'skill:survival', Params: choose, Quantity: 15 }
    ]);
    // Golden Century p. 19: Widowmaker characters use Wolf, not a separate origin.
    expect(choices[0].Subaffiliations.filter(s => /Wolf|Widowmaker/i.test(s.Label)).map(s => s.Label)).toEqual(['Wolf']);
    expect(clan('wolf-homeworld').Experience).toEqual([
      { Stat: 'attribute:intelligence', Quantity: 25 }, { Stat: 'attribute:willpower', Quantity: 25 },
      { Stat: 'attribute:edge', Quantity: 50 }, { Stat: 'trait:compulsion', Params: { trigger: 'Wolf Pride' }, Quantity: -100 },
      { Stat: 'trait:equipped', Quantity: 50 }, { Stat: 'trait:enemy', Quantity: -100 },
      { Stat: 'trait:reputation', Quantity: 100 }, { Stat: 'skill:protocol', Params: { subskill: 'Wolf' }, Quantity: 10 },
      { Pick: { Count: 3, Options: [{ Stat: 'skill:interest', Params: choose }, { Stat: 'skill:leadership' },
        { Stat: 'skill:negotiation' }, { Stat: 'skill:perception' }, { Stat: 'skill:strategy' }] }, Quantity: 5 }
    ]);
    for (const id of ['blood-spirit', 'burrock', 'cloud-cobra', 'coyote', 'fire-mandrill', 'goliath-scorpion',
      'ice-hellion', 'jade-falcon-homeworld', 'mongoose', 'nova-cat-homeworld', 'sea-fox-homeworld', 'smoke-jaguar-homeworld',
      'star-adder', 'steel-viper', 'wolf-homeworld'])
      expect(clan(id).Overlays?.map(o => o.Id)).toEqual(['caste:scientist', 'caste:technician', 'caste:merchant',
        'caste:laborer', 'caste:mechwarrior', 'caste:elemental', 'caste:aerospace', 'caste:warrior-other']);
  });
});

describe('campaign and age boundaries', () => {
  // Era Digest: Golden Century, Homeworld Clan (All Clans) and Notes.
  it.each([2799, 2800, 2801, 2949, 2950, 2951])('bounds the Golden Century Homeworld base in %i', year => {
    const entity = bundledRules.affiliations.Affiliations.find(a => a.Id === 'affiliation:homeworld-clan')!;
    const base = at(entity.Timeline, rules.year(year)!);
    expect(affiliation('homeworld-clan', year)).toBeUndefined();
    if (year < 2800 || year > 2950) return expect(base).toBeUndefined();
    expect(base).toMatchObject({
      Cost: 50, Tags: ['location:clan'],
      PrimaryLanguage: { Stat: 'skill:language', Params: { subskill: 'English' } }
    });
    expect(base?.SecondaryLanguages ?? []).toEqual([]);
    expect(base?.Experience).toEqual([
      { Stat: 'trait:compulsion', Params: { trigger: 'Distrust of Inner Sphere' }, Quantity: -200 },
      { Stat: 'skill:interest', Params: { subskill: 'Clan Remembrance' }, Quantity: 25 },
      { Stat: 'skill:protocol', Params: { subskill: 'Clan' }, Quantity: 25 }
    ]);
    const allowed = (ledger: XpLedger) => evaluate(base!.Prereq!, {
      registry: rules.tags, known: new Set(), tags: [], stats: { catalog: rules.catalog, totals: ledger.totals }
    });
    const ledger = new XpLedger(rules.catalog);
    expect(allowed(ledger)).toBe(true);
    expect(allowed(ledger.add({ Stat: 'trait:title' }, 300))).toBe(false);
    expect(allowed(ledger.add({ Stat: 'trait:trueborn' }, 200))).toBe(true);
    for (const Stat of ['trait:property', 'trait:extra-income'] as const)
      expect(allowed(new XpLedger(rules.catalog).add({ Stat }, 100))).toBe(false);
  });

  it.each([2699, 2700, 2750, 2751, 3075, 3076, 3077])('separates the Lyran campaigns in %i (Era Report 2750 pp. 151–152; core p. 56)', year => {
    const lyran = affiliation('lyran-alliance', year);
    expect(lyran?.Label).toBe(
      year >= 2700 && year <= 3075 ? 'Lyran Commonwealth' : year >= 3076 ? 'Lyran Alliance' : undefined
    );
    if (!lyran || year !== 2750) return;
    expect(rules.affiliations(rules.year(2750)!, { birthYear: 2750, campaignYear: 2775 }).find(a => a.Id === lyran.Id)?.Label).toBe('Lyran Commonwealth');
    expect(lyran.Cost).toBe(150);
    expect(lyran.SecondaryLanguages!.map(r => r.Params?.['subskill'])).toEqual(['English', 'Italian', 'Scots Gaelic', 'Polish']);
    expect(lyran.Subaffiliations.map(s => s.Label).sort()).toEqual([
      'Alarion and Furillo Provinces', 'Coventry Province', 'District of Donegal', 'Federation of Skye', 'Tamar Pact'
    ]);
    const [alarion, coventry, , , tamar] = lyran.Subaffiliations;
    for (const [province, Quantity] of [[coventry, 10], [tamar, 15]] as const) {
      expect(province.Experience).toContainEqual({ Stat: 'skill:language', Quantity,
        Params: { subskill: { Choose: ['German', 'English', 'Italian', 'Scots Gaelic', 'Polish'] } } });
    }
    expect(alarion.Experience).toContainEqual({ Or: ['skill:survival', 'skill:technician'].map(skill => ({
      Stat: 'trait:natural-aptitude', Params: { skill, ...choose }
    })), Quantity: 50 });
    expect(coventry.Experience).toContainEqual({ Pick: { Count: 2, Options: expect.arrayContaining([
      { Stat: 'skill:language', Params: { subskill: { Choose: ['English', 'Portuguese', 'German', 'Finnish', 'Japanese'] } } },
      { Stat: 'skill:protocol', Params: { subskill: 'Rim Worlds' } }
    ]) }, Quantity: 10 });
  });

  it.each([2699, 2700, 2750, 2751, 3047])('continues Other Periphery States in %i (Era Report 2750 p. 153)', year => {
    const states = affiliation('major-periphery', year);
    expect(states?.Cost).toBe(year >= 2700 ? 100 : undefined);
    if (!states || year !== 2750) return;
    expect(rules.affiliations(rules.year(2750)!, { birthYear: 2750, campaignYear: 2775 }).find(a => a.Id === states.Id)?.Label).toBe('Other Periphery States');
    expect(states.Experience).toEqual([
      { Stat: 'trait:compulsion', Params: { trigger: 'Hatred of the Star League' }, Quantity: -100 },
      { Stat: 'trait:equipped', Quantity: -50 }
    ]);
    expect(states.Subaffiliations.map(s => s.Label)).toEqual(['Magistracy of Canopus', 'Outworlds Alliance', 'Taurian Concordat']);
    const [, outworlds, taurian] = states.Subaffiliations;
    for (const [origin, Choose] of [[outworlds, ['French', 'Japanese']], [taurian, ['French', 'Spanish']]] as const) {
      expect(origin.Experience).toContainEqual({ Stat: 'skill:language', Params: { subskill: { Choose } }, Quantity: 15 });
    }
    expect(outworlds.Experience).toContainEqual({
      Or: ['aerospace', 'spacecraft'].map(subskill => ({ Stat: 'skill:piloting', Params: { subskill } })), Quantity: 20
    });
  });
});

describe('historical affiliations', () => {
  it.each([2699, 2700, 2750, 2751, 2779, 2780])('models the Rim Worlds Republic through 2779 in %i (Era Report 2750 p. 153)', year => {
    const rim = affiliation('rim-worlds-republic', year);
    expect(rim?.Cost).toBe(year >= 2700 && year <= 2779 ? 150 : undefined);
    if (!rim || year !== 2750) return;
    expect(rules.affiliations(rules.year(2750)!, { birthYear: 2750, campaignYear: 2775 }).find(a => a.Id === rim.Id)?.Cost).toBe(150);
    const secondary = ['Portuguese', 'German', 'Finnish', 'Japanese'];
    expect(rim.SecondaryLanguages).toEqual(secondary.map(subskill => ({ Stat: 'skill:language', Params: { subskill } })));
    expect(rim.Experience).toContainEqual({ Pick: { Count: 1, Options: [{ AnyOf: 'attribute', Exclude: ['attribute:edge'] }] }, Quantity: 50 });
    const province = (name: string) => rim.Subaffiliations.find(s => s.Label === name + ' Province')!.Experience;
    expect(province('Apollo')).toContainEqual({ Pick: { Count: 3, Options: expect.arrayContaining([
      { Stat: 'skill:computers' }, { Stat: 'skill:protocol', Params: { subskill: 'Rim Worlds' } }
    ]) }, Quantity: 10 });
    for (const [name, Choose] of [
      ['Finmark', ['Finnish', 'German', 'Portuguese', 'Sami']],
      ['Timbuktu', ['English', 'Italian', 'Scots Gaelic', 'Polish', ...secondary]]
    ] as const) {
      expect(province(name)).toContainEqual({ Stat: 'skill:language', Params: { subskill: { Choose } }, Quantity: 10 });
    }
  });

  it.each([2699, 2700, 2750, 2751, 2779, 2780])('models Terran Hegemony through 2779 in %i (Era Report 2750 p. 152)', year => {
    const terran = affiliation('terran-hegemony', year);
    expect(terran?.Cost).toBe(year >= 2700 && year <= 2779 ? 250 : undefined);
    if (!terran || year !== 2750) return;
    expect(rules.affiliations(rules.year(2750)!, { birthYear: 2750, campaignYear: 2775 }).find(a => a.Id === terran.Id)?.Cost).toBe(250);
    expect(terran.Experience).toContainEqual({ Quantity: 50, Pick: { Count: 2, Options: [
      { AnyOf: 'attribute', Exclude: ['attribute:intelligence', 'attribute:edge'] }
    ] } });
    expect(terran.Subaffiliations.find(s => s.Label === 'Belter')!.Experience).toContainEqual({
      Quantity: 100, Pick: { Count: 1, Options: [{ AnyOf: 'attribute', Exclude: ['attribute:charisma', 'attribute:edge'] }] }
    });
  });

  // FM:3085 pp. 236–237: replace rather than stack the core packages.
  it.each([3080, 3081, 3082])('resolves post-Jihad Major Periphery awards in %i', year => {
    const states = affiliation('major-periphery', year);
    const awards = (name: string) => states.Subaffiliations.find(s => s.Label === name)!.Experience;
    const canopus = awards('Magistracy of Canopus');
    const marian = awards('Marian Hegemony');
    const taurian = awards('Taurian Concordat');
    if (year === 3080) {
      const roster = states.Subaffiliations.map(s => s.Label);
      expect(roster).toContain('Outworlds Alliance');
      for (const name of ['Calderon Protectorate', 'Filtvelt Coalition', 'Fronc Reaches']) expect(roster).not.toContain(name);
      expect(canopus).toContainEqual({ Stat: 'trait:reputation', Quantity: -125 });
      expect(marian).toContainEqual({ Stat: 'trait:connections', Quantity: 25 });
      expect(taurian).toContainEqual({ Stat: 'attribute:willpower', Quantity: 150 });
      return;
    }
    expect(canopus).toContainEqual({ Stat: 'trait:reputation', Quantity: -100 });
    expect(canopus.at(-1)).toMatchObject({ Pick: { Count: 2 }, Quantity: 10 });
    expect(canopus).toContainEqual({ Stat: 'trait:gregarious', Quantity: 50 });
    expect(marian).toContainEqual({ Stat: 'trait:connections', Quantity: 30 });
    expect(marian).toContainEqual({ Stat: 'skill:language', Params: { subskill: 'Latin' }, Quantity: 15 });
    expect(marian).toContainEqual({ Stat: 'attribute:willpower', Quantity: 75 });
    expect(states.Subaffiliations.map(s => s.Label)).not.toContain('Outworlds Alliance');
    expect(awards('Calderon Protectorate')).toContainEqual({ Stat: 'trait:reputation', Quantity: 35 });
    expect(awards('Filtvelt Coalition')).toContainEqual({ Stat: 'attribute:body', Quantity: 100 });
    expect(awards('Fronc Reaches').at(-1)).toMatchObject({ Pick: { Count: 2 }, Quantity: 10 });
    expect(taurian).toContainEqual({ Stat: 'attribute:willpower', Quantity: 200 });
    expect(taurian).toContainEqual({ Stat: 'trait:compulsion', Params: { trigger: 'Hate FedSuns' }, Quantity: -100 });
  });

  // Dark Age, Major Periphery; ER:3145 pp. 190–191.
  it.each([3100, 3101, 3102, 3134, 3135, 3136, 3137, 3145])('resolves Major Periphery generation and cost in %i', campaignYear => {
    for (const age of [49, 50, 51]) {
      const birthYear = campaignYear - age;
      const states = rules.affiliations(rules.year(birthYear)!, { birthYear, campaignYear })
        .find(a => a.Id === 'affiliation:major-periphery')!;
      const origin = (label: string) => states.Subaffiliations.find(s => s.Label === label)!;
      const canopus = origin('Magistracy of Canopus');
      if (campaignYear === 3100) {
        expect(canopus.Experience).toContainEqual({ Stat: 'trait:reputation', Quantity: -175 });
        continue;
      }
      const young = age < 50;
      const late = young && campaignYear > 3135;
      expect(canopus.Cost ?? states.Cost).toBe(late ? 125 : 100);
      expect(canopus.Experience.filter(e => 'Stat' in e && e.Stat === 'trait:equipped'))
        .toEqual(late ? [{ Stat: 'trait:equipped', Quantity: 15 }] : []);
      expect(canopus.Experience.filter(e => 'Stat' in e && e.Stat === 'trait:illiterate'))
        .toEqual(late ? [] : [{ Stat: 'trait:illiterate', Quantity: young ? -10 : -25 }]);
      expect(origin('Marian Hegemony').Experience).toContainEqual({
        Stat: 'trait:connections', Quantity: young ? 50 : 30
      });
      expect(origin('Taurian Concordat').Experience).toContainEqual({ Stat: 'attribute:body', Quantity: young ? 50 : 30 });
      expect(origin('Calderon Protectorate').Experience).toContainEqual({ Stat: 'attribute:intelligence', Quantity: young ? 50 : 25 });
      expect(origin('Filtvelt Coalition').Experience).toContainEqual({ Stat: 'attribute:body', Quantity: young ? 50 : 100 });
      expect(origin('Fronc Reaches').Experience).toContainEqual({ Stat: 'trait:wealth', Quantity: young ? -50 : -100 });
    }
  });

  // FM:3085 Major Periphery States: Circinus is unavailable after 3081.
  it.each([3076, 3077, 3078, 3080, 3081, 3082, 3083])('checks Circinus at entry in %i', year => {
    const states = rules.affiliations(rules.year(year)!, { birthYear: 3060, campaignYear: 3100 })
      .find(a => a.Id === 'affiliation:major-periphery')!;
    expect(states.Cost).toBe(100);
    const circinus = states.Subaffiliations.find(s => s.Label === 'Circinus Federation');
    if (year > 3081) return expect(circinus).toBeUndefined();
    expect(circinus?.Experience).toContainEqual({ Stat: 'trait:toughness', Quantity: 300 });
    expect(circinus?.Experience.at(-1)).toMatchObject({ Pick: { Count: 3 }, Quantity: 20 });
  });

  // ER:3052 pp. 159–160 and ER:3062 pp. 153–154 replace specific core p. 58 packages.
  it.each([3047, 3048, 3049, 3052, 3053, 3054, 3062, 3063, 3064, 3076])('resolves Major Periphery at entry in %i', year => {
    const states = rules.affiliations(rules.year(year)!, { birthYear: 3047, campaignYear: 3100 })
      .find(a => a.Id === 'affiliation:major-periphery')!;
    if (year < 3048) return expect(states.Label).toBe('Other Periphery States');
    expect(states.Cost).toBe(100);
    expect(states.Experience).toMatchObject([{ Stat: 'trait:equipped', Quantity: -50 }, { Pick: { Count: 3 }, Quantity: 15 }]);
    const early = year < 3053;
    const late = year >= 3053 && year < 3063;
    const roster = ['Circinus Federation', 'Magistracy of Canopus', 'Marian Hegemony', 'Outworlds Alliance', 'Taurian Concordat'];
    if (early) roster.push('Elysian Fields', 'Greater Valkyrate', 'Oberon Confederation');
    expect(states.Subaffiliations.map(s => s.Label).sort()).toEqual(roster.sort());
    const origin = (label: string) => states.Subaffiliations.find(s => s.Label === label)!;
    const canopus = origin('Magistracy of Canopus');
    expect(canopus.Experience.map(e => e.Quantity)).toEqual(early ? [100, 25, 100, 50, -50, -175, 25, 15, 15]
      : late ? [100, 10, 65, 50, -30, -145, 25, 15, 15] : [100, 50, 50, -25, -125, 25, 15, 15]);
    const marian = origin('Marian Hegemony');
    expect(marian.Experience.map(e => e.Quantity)).toEqual(early ? [100, -200, 125, 15, 10, 20, 10, 5, 20]
      : late ? [100, -25, 20, -175, 125, 15, 10, 10, 10, 5, 10] : [100, -50, 25, -150, 125, 15, 10, 15, 10, 5]);
    if (!early) return;
    expect(origin('Greater Valkyrate').Experience.at(-1)).toMatchObject({ Pick: { Count: 4 }, Quantity: 15 });
    expect(origin('Oberon Confederation').Experience.at(-1)).toMatchObject({ Pick: { Count: 2 }, Quantity: 15 });
    expect(origin('Elysian Fields').Experience).toContainEqual({ Stat: 'trait:combat-paralysis', Quantity: -100 });
  });

  it.each([3075, 3076, 3077])('limits Deep Periphery to campaign 3076 (core p. 58) in %i', campaignYear => {
    const birthYear = campaignYear - 25;
    const primary = rules.affiliations(rules.year(birthYear)!, { birthYear, campaignYear }).find(a => a.Id === 'affiliation:deep-periphery');
    expect(primary?.Cost).toBe(campaignYear === 3076 ? 50 : undefined);
    expect(rules.affiliations(rules.year(3076)!, { birthYear: 3076, campaignYear: 3101 }).some(a => a.Id === 'affiliation:deep-periphery')).toBe(false);
  });

  // FM:3085 p. 237 retains the core packages and dates Lothian secession to 3087.
  it.each([3075, 3076, 3077, 3080, 3081, 3082, 3086, 3087, 3088])('resolves Minor Periphery at entry in %i', year => {
    const minor = affiliation('minor-periphery', year);
    if (year < 3076) return expect(minor).toBeUndefined();
    expect(minor.Cost).toBe(year < 3081 ? 75 : 100);
    expect(minor.Subaffiliations).toHaveLength(year < 3087 ? 5 : 6);
    const league = minor.Subaffiliations.find(s => s.Label === 'Lothian League');
    if (year < 3087) return expect(league).toBeUndefined();
    expect(league?.Experience).toContainEqual({ Stat: 'trait:wealth', Quantity: -100 });
    expect(league?.Experience).toContainEqual({ Stat: 'attribute:edge', Quantity: 15 });
    expect(league?.Experience.some(e => 'Stat' in e && e.Stat === 'skill:language')).toBe(false);
  });

  // Dark Age p. 26 and ER:3145 p. 191.
  it.each([49, 50, 51])('selects the Minor Periphery generation at age %i', age => {
    const birthYear = 3145 - age;
    const minor = rules.affiliations(rules.year(birthYear)!, { birthYear, campaignYear: 3145 })
      .find(a => a.Id === 'affiliation:minor-periphery')!;
    expect(minor.Cost).toBe(age < 50 ? 75 : 100);
    expect(minor.Subaffiliations).toHaveLength(age < 50 ? 9 : 6);
    expect(minor.Subaffiliations.find(s => s.Label === 'Lothian League')?.Experience)
      .toContainEqual({ Stat: 'trait:thick-skinned', Quantity: age < 50 ? 80 : 100 });
    expect(minor.Experience.at(-1)).toMatchObject({ Pick: { Count: 3, Options: age < 50
      ? [{ AnyOf: 'attribute' }, { AnyOf: 'trait' }, { AnyOf: 'skill' }]
      : [{ AnyOf: 'attribute' }, { AnyOf: 'trait' }] }, Quantity: 25 });
  });

  it('caps Castilian Rank at Title and requires Nobility for Umayyad warriors (core p. 58)', () => {
    const [, castilian, umayyad] = affiliation('deep-periphery', 3076).Subaffiliations;
    const context = { registry: rules.tags, known: 'all' as const, tags: [] };
    for (const [rank, title] of [[0, 0], [1, 0], [2, 3], [3, 3], [4, 3], [11, 10]]) {
      const ledger = new XpLedger(rules.catalog).add({ Stat: 'trait:rank' }, rank * 100).add({ Stat: 'trait:title' }, title * 100);
      expect(evaluate(castilian.Prereq!, { ...context, stats: { catalog: rules.catalog, totals: ledger.totals } })).toBe(rank <= title);
    }
    expect(evaluate(umayyad.Prereq!, context)).toBe(true);
    for (const tag of ['class:warrior', 'field:mechwarrior'] as const) {
      expect(evaluate(umayyad.Prereq!, { ...context, tags: [tag] })).toBe(false);
      expect(evaluate(umayyad.Prereq!, { ...context, tags: [tag, 'module-1:nobility'] })).toBe(true);
    }
    const fields = rules.schools(rules.year(3076)!, [umayyad.Id]).flatMap(s => s.Levels.flatMap(l => l.Fields));
    for (const id of ['field:officer-training', 'field:mechwarrior']) {
      const field = fields.find(f => f.Id === id)!;
      for (const title of [0, 3]) {
        expect(evaluate(field.Prereq!, { registry: rules.tags, known: new Set(), tags: [],
          stats: { catalog: rules.catalog, totals: () => [], level: ref => ref.Stat === 'trait:title' ? title : undefined }
        }) === false).toBe(title === 0);
      }
    }
  });
});

describe('Deep Periphery', () => {
  it('applies Deep Periphery consequences once on trait acquisition or loss (core p. 58)', () => {
    const birth = (tag: `subaffiliation:${string}`) => ({ year: 3051, context: { registry: rules.tags, tags: [tag], known: 'all' as const } });
    for (const Quantity of [-399, -400, -401]) {
      const raw = [{ Stat: 'trait:combat-paralysis' as const, Quantity }];
      const origin = birth('subaffiliation:umayyad-caliphate');
      expect(resolveExperience(rules.catalog, raw, origin).ledger.xp({ Stat: 'trait:reputation' })).toBe(Quantity <= -400 ? -10 : 0);
      expect(resolveExperience(rules.catalog, [...raw, { Stat: 'trait:combat-sense', Quantity: 100 }], origin).ledger.xp({ Stat: 'trait:reputation' })).toBe(0);
    }
    const hanseatic = birth('subaffiliation:hanseatic-league');
    const untouched = resolveExperience(rules.catalog, [{ Stat: 'trait:citizenship', Quantity: 30 }], hanseatic).ledger;
    expect(untouched.xp({ Stat: 'trait:citizenship' })).toBe(30);
    expect(untouched.xp({ Stat: 'trait:in-for-life' })).toBe(0);
    for (const Quantity of [0, -1, -100, -200]) {
      const ledger = resolveExperience(rules.catalog, [
        { Stat: 'trait:wealth', Quantity: 100 }, { Stat: 'trait:wealth', Quantity }, { Stat: 'trait:citizenship', Quantity: 30 }
      ], hanseatic).ledger;
      expect(ledger.xp({ Stat: 'trait:citizenship' })).toBe(Quantity < 0 ? 0 : 30);
      expect(ledger.xp({ Stat: 'trait:reputation' })).toBe(Quantity < 0 ? -20 : 0);
      expect(ledger.xp({ Stat: 'trait:in-for-life' })).toBe(Quantity < 0 ? -40 : 0);
    }
  });

  it('checks Franklin gentry and Minor Periphery Title restrictions (core p. 57)', () => {
    const primary = affiliation('minor-periphery', 3076);
    expect(primary.SecondaryLanguages).toEqual([{ Stat: 'skill:language', Params: choose }]);
    for (const sub of primary.Subaffiliations) {
      for (const citizen of [false, true]) {
        for (const Stat of ['trait:title', 'trait:property'] as const) {
          const ledger = new XpLedger(rules.catalog).add({ Stat }, 300);
          if (citizen) ledger.add({ Stat: 'trait:citizenship' }, 200);
          const context = { registry: rules.tags, tags: [sub.Id], known: 'all' as const, stats: { catalog: rules.catalog, totals: ledger.totals } };
          const excluded = (sub.Label === 'Franklin Fiefs' && !citizen) ||
            (Stat === 'trait:title' && ['Mica Majority', 'Rim Collection'].includes(sub.Label));
          expect(!sub.Prereq || evaluate(sub.Prereq, context), sub.Label).toBe(!excluded);
        }
      }
    }
  });

  it('limits Franklin military training without Citizenship, not civilian Fields (core p. 57)', () => {
    const year = rules.year(3076)!;
    const tags = ['subaffiliation:franklin-fiefs'] as const;
    const schools = rules.schools(year, tags);
    const fields = (id: string) => schools.find(s => s.Id === id)!.Levels.flatMap(l => l.Fields);
    const enlistment = fields('school:military-enlistment');
    for (const level of [0, 2]) {
      const allowed = (field: typeof enlistment[number]) => !field.Prereq || evaluate(field.Prereq, {
        registry: rules.tags, known: new Set(), tags,
        stats: { catalog: rules.catalog, totals: () => [], level: ref => ref.Stat === 'trait:citizenship' ? level : undefined }
      }) !== false;
      expect(enlistment.filter(allowed).map(f => f.Id)).toEqual(level ? enlistment.map(f => f.Id) :
        ['field:basic-training', 'field:cavalry', 'field:infantry']);
      expect(fields('school:technical-college').every(allowed)).toBe(true);
    }
  });
});

describe('Star League and League origins', () => {
  // Core p. 56; FM:3085 Fallen Factions says unavailable after 3079.
  it.each([2699, 2700, 2750, 2751, 3075])('continues the Star League FWL in %i (Era Report 2750 p. 151)', year => {
    const league = affiliation('free-worlds-league', year);
    expect(league?.Cost).toBe(year >= 2700 ? 150 : undefined);
    if (!league || year !== 2750) return;
    expect(rules.affiliations(rules.year(2750)!, { birthYear: 2750, campaignYear: 2775 }).find(a => a.Id === league.Id)?.Cost).toBe(150);
    const secondary = ['Greek', 'German', 'Hindi', 'Italian', 'Mandarin', 'Mongolian', 'Slovak', 'Spanish', 'Urdu'];
    expect(league.SecondaryLanguages!.map(r => r.Params?.['subskill'])).toEqual(secondary);
    expect(league.Experience).toEqual([
      { Stat: 'skill:language', Params: { subskill: { Choose: secondary } }, Quantity: 10 },
      { Stat: 'skill:protocol', Params: { subskill: 'Free Worlds League' }, Quantity: 25 }]);
    expect(league.Subaffiliations.map(s => s.Label).sort()).toEqual([
      'Duchy of Oriente', 'Marik Commonwealth', 'Other Free Worlds League Worlds', 'Principality of Regulus', 'Stewart Commonwealth'
    ]);
    const other = league.Subaffiliations.find(s => s.Id === 'subaffiliation:other-fwl-worlds')!;
    expect(other.Experience).toContainEqual({ Pick: { Count: 2, Options: [
      { AnyOf: 'skill', Exclude: ['skill:appraisal', 'skill:language', 'skill:survival'] }
    ] }, Quantity: 10 });
  });

  it('offers the core Free Worlds League in campaigns 3076–3079', () => {
    for (const campaignYear of [3075, 3076, 3077, 3078, 3079, 3080, 3081]) {
      const birthYear = campaignYear - 24;
      const league = rules.affiliations(rules.year(birthYear)!, { birthYear, campaignYear }).find(a => a.Id === 'affiliation:free-worlds-league');
      expect(!!league).toBe(campaignYear <= 3079);
    }
    expect(rules.affiliations(rules.year(3076)!, { birthYear: 3076, campaignYear: 3100 }).some(a => a.Id === 'affiliation:free-worlds-league')).toBe(false);
    const league = affiliation('free-worlds-league', 3076);
    expect(league.Cost).toBe(150);
    expect(league.Experience).toEqual([{ Or: league.SecondaryLanguages, Quantity: 15 }, { Stat: 'skill:art', Params: choose, Quantity: 10 }]);
    expect(league.SecondaryLanguages!.map(r => r.Params?.['subskill'])).toEqual(['Greek', 'Hindi', 'Italian', 'Mandarin', 'Mongolian', 'Romanian', 'Slovak', 'Spanish', 'Urdu']);
    const [marik, regulus, oriente, andurien, other] = league.Subaffiliations;
    expect(marik.Experience).toContainEqual({ Stat: 'trait:wealth', Quantity: 100 });
    expect(regulus.Experience).toContainEqual({ Stat: 'skill:interest', Params: { subskill: 'Regulan History' }, Quantity: 20 });
    expect(oriente.Experience).toContainEqual({ Stat: 'skill:technician', Params: choose, Quantity: 5 });
    expect(andurien.Experience).toContainEqual({ Stat: 'trait:combat-sense', Quantity: 215 });
    expect(other.Experience.slice(-2)).toMatchObject([{ Pick: { Count: 2 }, Quantity: 10 }, { Pick: { Count: 1 }, Quantity: 25 }]);
  });

  it('applies the Free Worlds League implant penalty once at +1 TP, not on partial XP', () => {
    // Era Report 2750 pp. 149, 151 replaces the core p. 56 package.
    const birth = (campaign: number) => {
      const league = affiliation('free-worlds-league', campaign);
      return { year: campaign - 24, context: { registry: rules.tags, tags: [league.Id, ...league.Tags ?? []], known: 'all' as const } };
    };
    for (const Quantity of [99, 100, 101]) {
      const raw = [{ Stat: 'trait:implant' as const, Params: { subtype: 'prosthetic' }, Quantity }, { Stat: 'trait:prosthetic' as const, Quantity }];
      expect(resolveExperience(rules.catalog, raw, birth(3076)).ledger.xp({ Stat: 'trait:reputation' })).toBe(Quantity < 100 ? 0 : -100);
      expect(resolveExperience(rules.catalog, raw, birth(2750)).ledger.xp({ Stat: 'trait:reputation' })).toBe(0);
      expect(resolveExperience(rules.catalog, raw).ledger.xp({ Stat: 'trait:reputation' })).toBe(0);
    }
  });

  // ER:3052 p. 161 and ER:3062 p. 155: membership supplements a separate birth affiliation.
  it.each([3047, 3048, 3049, 3052, 3053, 3054, 3062, 3063, 3064])('uses the order entry date in %i', year => {
    const membership = (campaignYear: number) => rules.affiliations(rules.year(year)!, { birthYear: 3030, campaignYear })
      .filter(a => isOrder(a) && (a.Id === 'affiliation:comstar' || a.Id === 'affiliation:word-of-blake'));
    const orders = membership(3085);
    expect(membership(3100)).toEqual(orders);
    expect(orders.map(o => o.Label)).toEqual(year < 3048 ? [] : year < 3053 ? ['ComStar'] : ['ComStar', 'Word of Blake']);
    if (year < 3048) return;
    const [comstar, blake] = orders;
    for (const order of orders) {
      expect(order.Cost).toBe(50);
      expect(order.Prereq).toEqual({ Strict: true, And: [
        { Stat: 'trait:extra-income', Op: '=', Level: 0 }, { Stat: 'trait:property', Op: '=', Level: 0 }
      ] });
      const nearest = year < 3053 ? 10 : year >= 3063 && order === blake ? 5 : 15;
      expect(order.Experience).toContainEqual({ Stat: 'skill:protocol', Params: choose, Quantity: nearest });
    }
    if (year < 3053) {
      expect(comstar.Experience.map(e => e.Quantity)).toEqual([25, 50, -100, -100, -75, 100, 100, -100, -50, 50, 50, 10, 25, 25, 10, 15, 10, 5]);
      expect(comstar.Experience).toContainEqual({ Stat: 'trait:in-for-life', Quantity: -100 });
      expect(comstar.Experience).not.toContainEqual(expect.objectContaining({ Stat: 'trait:enemy' }));
    } else if (year < 3063) {
      for (const order of orders) {
        expect(order.Experience).toContainEqual({ Stat: 'trait:enemy', Quantity: -75 });
        expect(order.Experience).toContainEqual({ Stat: 'skill:language', Params: choose, Quantity: 10 });
        expect(order.Experience).toContainEqual({ Stat: 'trait:enemy', Params: { identity: order === comstar ? blake.Label : comstar.Label }, Quantity: -100 });
      }
      expect(comstar.Experience).toContainEqual({ Stat: 'attribute:willpower', Quantity: -20 });
      expect(blake.Experience).toContainEqual({ Stat: 'trait:compulsion', Params: { trigger: 'Paranoid' }, Quantity: -40 });
      expect(blake.Experience).not.toContainEqual(expect.objectContaining({ Params: { subskill: 'Writings of the Master' } }));
    } else {
      expect(comstar.Experience).toContainEqual({ Stat: 'attribute:willpower', Quantity: -15 });
      expect(blake.Experience).toContainEqual({ Stat: 'trait:equipped', Quantity: 30 });
    }
  });

  // ER:3062 Rising Factions and p. 155; Sarna dates dissolution to November 3067.
  it.each([3057, 3058, 3059, 3062, 3063, 3064, 3067, 3068, 3069])('offers Second Star League service at entry in %i', year => {
    const league = rules.affiliations(rules.year(year)!, { birthYear: 3032, campaignYear: 3085 }, ['affiliation:federated-suns'])
      .find(a => a.Id === 'affiliation:second-star-league');
    if (year < 3058 || year > 3067) return expect(league).toBeUndefined();
    expect(league?.Cost).toBe(200);
    expect(league && isOrder(league)).toBe(true);
    expect(league?.Subaffiliations).toEqual([]);
    const members = ['Capellan Confederation', 'Clan Nova Cat', 'Clan Wolf (in-Exile)', 'ComStar', 'Draconis Combine',
      'Federated Suns', 'Free Rasalhague Republic', 'Free Worlds League', 'Lyran Alliance'];
    if (year <= 3062) members.push('St. Ives Compact');
    expect(league?.Experience).toEqual([
      { Stat: 'attribute:willpower', Quantity: 50 }, { Stat: 'attribute:charisma', Quantity: -50 },
      { Stat: 'attribute:edge', Quantity: -50 }, { Stat: 'trait:compulsion', Params: { trigger: 'Public Service' }, Quantity: -100 },
      { Stat: 'trait:connections', Quantity: 50 }, { Stat: 'trait:equipped', Quantity: 100 },
      { Stat: 'trait:rank', Quantity: 50 }, { Stat: 'trait:reputation', Quantity: 100 },
      { Stat: 'skill:protocol', Params: { subskill: 'SLDF' }, Quantity: 25 },
      { Stat: 'skill:protocol', Params: { subskill: { Choose: members } }, Quantity: 10 },
      { Stat: 'skill:language', Params: choose, Quantity: 10 }, { Stat: 'skill:negotiation', Quantity: 5 }
    ]);
  });

  it('uses the two core orders through 3081 and FM ComStar thereafter', () => {
    for (const year of [3075, 3076, 3077, 3080, 3081, 3082, 3083]) {
      const orders = rules.affiliations(rules.year(year)!, { birthYear: year, campaignYear: year })
        .filter(a => ['affiliation:comstar', 'affiliation:word-of-blake'].includes(a.Id));
      expect(orders.map(o => o.Label)).toEqual(year <= 3081 ? ['ComStar', 'Word of Blake'] : ['ComStar']);
      for (const order of orders) {
        expect(order.Cost).toBe(50);
        expect(order.Experience).toContainEqual({ Stat: 'skill:communications', Params: { subskill: 'conventional' }, Quantity: 10 });
        expect(order.Experience).toContainEqual({ Stat: 'trait:reputation', Quantity: year <= 3081 ? -50 : -250 });
        if (year <= 3081) expect(order.Experience).toContainEqual({ Stat: 'trait:enemy', Params: { identity: order.Label === 'ComStar' ? 'Word of Blake' : 'ComStar' }, Quantity: -100 });
      }
    }
  });
});

// FM:3085 pp. 233–234.
describe('Former Free Worlds League', () => {
  it.each([
    ['Rim Commonality', 3075], ['Tamarind-Abbey District', 3078], ['Duchy of Andurien', 3079],
    ['Unaligned Former League Worlds', 3080], ['Marik-Stewart Commonwealth', 3082],
    ['Regulan Fiefs', 3086], ['Oriente Protectorate', 3086]
  ] as const)('opens %s in %i', (label, from) => {
    for (const year of [from - 1, from, from + 1]) {
      const league = affiliation('former-free-worlds-league', year);
      expect(league?.Subaffiliations.some(s => s.Label === label) ?? false).toBe(year >= from);
    }
  });

  it('moves Andurien out of the original League in 3079', () => {
    for (const year of [3078, 3079, 3080]) {
      expect(affiliation('free-worlds-league', year)?.Subaffiliations.some(s => s.Label === 'Duchy of Andurien') ?? false).toBe(year < 3079);
    }
  });

  it('replaces the interim core packages and applies the implant penalty once', () => {
    const league = affiliation('former-free-worlds-league', 3086);
    expect(league.Subaffiliations).toHaveLength(7);
    expect(league.Experience).toHaveLength(4);
    expect(league.Experience[0]).toEqual({ Stat: 'trait:compulsion', Params: { trigger: 'Distrust of Bionics' }, Quantity: -100 });
    expect(affiliation('former-free-worlds-league', 3081).Subaffiliations.map(s => s.Label))
      .toEqual(expect.arrayContaining(['Marik Commonwealth', 'Principality of Regulus', 'Duchy of Oriente']));
    const birth = { year: 3086, context: { registry: rules.tags, tags: [league.Id, ...league.Tags ?? []], known: 'all' as const } };
    for (const Quantity of [99, 100, 101]) {
      const raw = [{ Stat: 'trait:implant' as const, Params: { subtype: 'prosthetic' }, Quantity }, { Stat: 'trait:prosthetic' as const, Quantity }];
      expect(resolveExperience(rules.catalog, raw, birth).ledger.xp({ Stat: 'trait:reputation' })).toBe(Quantity < 100 ? 0 : -200);
    }
  });

  it('requires 300 XP in either EDG or Connections only for Unaligned Military Academy entrants', () => {
    const year = rules.year(3086)!;
    for (const origin of affiliation('former-free-worlds-league', year).Subaffiliations) {
      const tags = [origin.Id];
      const academy = rules.schools(year, tags).find(s => s.Id === 'school:military-academy')!;
      for (const Stat of ['attribute:edge', 'trait:connections'] as const) {
        for (const xp of [299, 300, 301]) {
          const totals = new XpLedger(rules.catalog).add({ Stat }, xp).totals;
          expect(evaluate(academy.Prereq!, { registry: rules.tags, tags, known: 'all', stats: { catalog: rules.catalog, totals } }))
            .toBe(origin.Label !== 'Unaligned Former League Worlds' || xp >= 300);
        }
      }
    }
  });
});

describe('Lyran provinces after the Jihad', () => {
  it.each([3078, 3079, 3080, 3081, 3082, 3083, 3084, 3085])('uses FM:3085 pp. 234–235 in %i', year => {
    const lyran = affiliation('lyran-alliance', year);
    expect(lyran.Label).toBe(year < 3084 ? 'Lyran Alliance' : 'Lyran Commonwealth');
    const labels = lyran.Subaffiliations.map(s => s.Label);
    expect(labels.includes('Skye Province')).toBe(year <= 3080);
    expect(labels.includes('Buena Province')).toBe(year >= 3080);
    expect(labels.includes('Alarion Province')).toBe(year < 3080);
    expect(lyran.Subaffiliations.find(s => s.Label === 'Bolan Province')!.Experience[0]).toEqual({
      Stat: 'trait:compulsion', Params: { trigger: year < 3079 ? 'Hatred of House Marik' : 'Hatred of Former Free Worlds League' }, Quantity: -50
    });
  });

  it.each([34, 35, 36, 49, 50, 51])('routes Exiled Wolf only through Lyran origins at age %i', age => {
    const birthYear = 3135 - age;
    const origins = rules.affiliations(rules.year(birthYear)!, { birthYear, campaignYear: 3135 });
    expect(origins.flatMap(a => a.Subaffiliations.filter(s => ['Exiled Wolf', 'Wolf (in-Exile)'].includes(s.Label)).map(() => a.Id)))
      .toEqual(['affiliation:lyran-alliance']);
  });

  it.each([3100, 3101, 3102, 3143, 3144, 3145])('limits Exiled Wolf and Bolan in %i', year => {
    const origins = affiliation('lyran-alliance', year).Subaffiliations;
    expect(origins.some(s => s.Label === 'Bolan Province')).toBe(year <= 3144);
    expect(origins.find(s => s.Label === 'Exiled Wolf')?.Overlays?.length ?? 0).toBe(year >= 3101 && year <= 3143 ? 8 : 0);
  });
});

describe('Dark Age League regions', () => {
  it.each([49, 50, 51])('selects League packages at age %i', age => {
    for (const campaignYear of [3101, 3135, 3145]) {
      const birthYear = campaignYear - age;
      const origins = rules.affiliations(rules.year(birthYear)!, { birthYear, campaignYear });
      const labels = origins.map(a => a.Label);
      expect(labels.includes('Former Free Worlds League')).toBe(age >= 50);
      expect(labels.includes('Free Worlds League')).toBe(age < 50);
      expect(labels.includes('Former Free Worlds States')).toBe(age < 50);
    }
  });

  it.each([
    ['free-worlds-league', 'Other League Worlds', 200],
    ['former-free-worlds-states', 'Unaligned Former League Worlds', 300]
  ] as const)('enforces %s Academy and bionics penalties', (id, label, minimum) => {
    const year = rules.year(3145)!;
    const parent = affiliation(id, year);
    const origin = parent.Subaffiliations.find(s => s.Label === label)!;
    const tags = [parent.Id, ...parent.Tags ?? [], origin.Id];
    const context = { registry: rules.tags, tags, known: 'all' as const };
    const academy = rules.schools(year, tags).find(s => s.Id === 'school:military-academy')!;
    for (const Stat of ['attribute:edge', 'trait:connections'] as const) {
      for (const xp of [minimum - 1, minimum, minimum + 1]) {
        const totals = new XpLedger(rules.catalog).add({ Stat }, xp).totals;
        expect(evaluate(academy.Prereq!, { ...context, stats: { catalog: rules.catalog, totals } })).toBe(xp >= minimum);
      }
    }
    const raw = [{ Stat: 'trait:prosthetic' as const, Quantity: 100 }];
    expect(resolveExperience(rules.catalog, raw, { year, context }).ledger.xp({ Stat: 'trait:reputation' })).toBe(-200);
  });

  it.each([3136, 3137, 3138, 3139, 3140, 3141, 3142, 3143])('uses entry year %i for late regional choices', year => {
    const league = rules.affiliations(rules.year(year)!, { birthYear: 3110, campaignYear: 3145 })
      .find(a => a.Id === 'affiliation:free-worlds-league')!;
    const names = league.Subaffiliations.map(s => s.Label);
    expect(names.includes('Covenant Worlds')).toBe(year >= 3137);
    expect(names.includes('Clan Protectorate (Inner Sphere native)')).toBe(year > 3138);
    expect(names.includes('Augustine Alliance')).toBe(year >= 3142);
    expect(league.Subaffiliations.find(s => s.Label === 'Marik-Stewart Commonwealth')!.Experience)
      .toContainEqual({ Stat: 'skill:protocol', Params: { subskill: year > 3138 ? 'Free Worlds League' : 'Marik-Stewart Commonwealth' }, Quantity: 10 });
  });
});

describe('ComStar and Independent', () => {
  it.each([3081, 3082, 3083])('applies the post-Jihad ComStar package at entry in %i', year => {
    const order = affiliation('comstar', year);
    expect(order.Experience).toContainEqual({ Stat: 'trait:enemy', Quantity: year > 3081 ? -150 : -100 });
    expect(order.Experience).toContainEqual({ Stat: 'trait:equipped', Quantity: year > 3081 ? 120 : 100 });
    expect(order.Experience).toContainEqual({ Stat: 'trait:rank', Quantity: year > 3081 ? 100 : 50 });
    expect(order.Experience).toContainEqual({ Stat: 'skill:negotiation', Quantity: year > 3081 ? 15 : 10 });
    if (year > 3081) {
      for (const Stat of ['skill:protocol', 'skill:language'])
        expect(order.Experience).toContainEqual({ Stat, Params: choose, Quantity: 15 });
    }
  });

  it.each([49, 50, 51])('resolves Dark Age ComStar at order entry age %i', age => {
    const birthYear = 3140 - age;
    const list = rules.affiliations(rules.year(3140)!, { birthYear, campaignYear: 3145 });
    expect(list.some(a => a.Id === 'affiliation:word-of-blake')).toBe(false);
    const order = list.find(a => a.Id === 'affiliation:comstar')!;
    expect(order.Experience).toContainEqual({ Stat: 'trait:enemy', Quantity: -150 });
    expect(order.Experience).toContainEqual({ Stat: 'trait:equipped', Quantity: age < 50 ? 125 : 120 });
    const affiliation = { primary: order };
    expect(comStarMilitaryAwards([{ affiliation, grantedTags: ['school:university'] }])).toEqual([]);
    expect(comStarMilitaryAwards([{ affiliation, grantedTags: ['school:military-academy'] },
      { affiliation, grantedTags: ['module-4:tour-of-duty'] }])).toEqual(age < 50 ? [
      { Stat: 'trait:dark-secret', Quantity: -300 }, { Stat: 'trait:in-for-life', Quantity: -300 }
    ] : []);
  });

  // Core p. 63: Independent, including the Spacer trait rather than a second skill award.
  // FM:3085 p. 237 redirects Antallos after 3080 and Astrokaszy after 3090.
  it.each([3080, 3081, 3082, 3090, 3091, 3092, 3100, 3101, 3102])('resolves Independent origins at entry in %i', year => {
    const parent = affiliation('independent', year);
    expect(parent.Cost).toBe(year >= 3081 && year <= 3100 ? 30 : 50);
    expect(parent.Experience.map(e => e.Quantity)).toEqual([20, 20, -20, -10, -10]);
    expect(parent.Subaffiliations.map(s => s.Label)).toEqual([
      ...(year <= 3080 ? ['Antallos'] : []), ...(year <= 3090 ? ['Astrokaszy'] : []),
      'Generic', 'Mercenary', 'Pirate', 'Spacer', 'Tortuga'
    ]);
  });

  // Dark Age p. 26 explicitly excludes both origins at any age.
  it.each([24, 49, 50, 51])('uses the five Independent origins at age %i in 3101', age => {
    const birthYear = 3101 - age;
    const parent = rules.affiliations(rules.year(birthYear)!, { birthYear, campaignYear: 3101 })
      .find(a => a.Id === 'affiliation:independent')!;
    expect(parent.Cost).toBe(50);
    expect(parent.Subaffiliations.map(s => s.Label)).toEqual(['Generic', 'Mercenary', 'Pirate', 'Spacer', 'Tortuga']);
  });

  it('offers the seven Independent origins in the core snapshot', () => {
    expect(affiliation('independent', 3075)).toBeUndefined();
    for (const year of [3076, 3077]) {
      const parent = affiliation('independent', year);
      expect(parent.Cost).toBe(50);
      expect(parent.Experience.map(e => e.Quantity)).toEqual([20, 20, -20, -10, -10]);
      expect(parent.Subaffiliations.map(s => s.Label)).toEqual(['Antallos', 'Astrokaszy', 'Generic', 'Mercenary', 'Pirate', 'Spacer', 'Tortuga']);
      const [antallos, astro, generic, merc, pirate, spacer, tortuga] = parent.Subaffiliations;
      expect([antallos, astro, generic, merc, pirate, tortuga].map(s => s.Experience.at(-1))).toMatchObject(
        [2, 2, 4, 1, 3, 3].map((Count, i) => ({ Pick: { Count }, Quantity: i === 1 ? 15 : 10 })));
      expect(merc.Tags).toContain('affiliation:independent-mercenary');
      expect(merc.Experience).toContainEqual({ Stat: 'trait:rank', Quantity: 20 });
      expect(spacer.Experience).toContainEqual({ Stat: 'trait:natural-aptitude', Params: { skill: 'skill:zero-g-operations' }, Quantity: 20 });
      expect(spacer.Experience.filter(e => 'Stat' in e && e.Stat === 'skill:zero-g-operations')).toEqual([{ Stat: 'skill:zero-g-operations', Quantity: 10 }]);
      expect(tortuga.Experience).toContainEqual({ Stat: 'trait:reputation', Quantity: -50 });
    }
  });

  it('enforces Independent school and trait exclusions (core p. 63)', () => {
    const year = rules.year(3076)!;
    const modules = [...rules.modules(year, 1), ...rules.modules(year, 2)];
    for (const sub of affiliation('independent', year).Subaffiliations) {
      const context = { registry: rules.tags, tags: [sub.Id, ...(sub.Tags ?? [])], known: 'all' as const };
      for (const id of ['module-1:nobility', 'module-2:preparatory-school', 'module-2:military-school']) {
        const module = modules.find(m => m.Id === id)!;
        expect(evaluate(module.Prereq!, context) === false).toBe(['Antallos', 'Pirate', 'Tortuga'].includes(sub.Label));
      }
      for (const [Stat, xp] of [['trait:title', 300], ['trait:tds', -100]] as const) {
        const totals = new XpLedger(rules.catalog).add({ Stat }, xp).totals;
        const allowed = !sub.Prereq || evaluate(sub.Prereq, { ...context, stats: { catalog: rules.catalog, totals } });
        expect(allowed).toBe(Stat === 'trait:title' ? ['Generic', 'Astrokaszy'].includes(sub.Label) : sub.Label !== 'Spacer');
      }
    }
  });
});

describe('Dominion and Raven Alliance', () => {
  it('uses the 3072 hybrid formation date and keeps the FRR sub-affiliation distinct', () => {
    expect(affiliation('ghost-bear-dominion', 3071)).toBeUndefined();
    for (const year of [3072, 3073, 3076, 3079, 3080, 3081, 3082, 3085]) {
      const dominion = affiliation('ghost-bear-dominion', year);
      expect(dominion.Label).toBe('Ghost Bear Dominion');
      expect(dominion.Cost).toBe(100);
      expect(dominion.Experience).toEqual([]);
      expect(dominion.Subaffiliations.map(s => s.Label)).toEqual([...(year >= 3081 ? ['Ghost Bear Clansman'] : []), 'Rasalhague Native', 'Rasalhague Expatriate']);
      expect(dominion.SecondaryLanguages?.map(l => l.Params?.['subskill'])).toEqual(['German', 'Japanese', 'Swedenese']);
      const native = dominion.Subaffiliations.find(s => s.Label === 'Rasalhague Native')!;
      expect(native.Experience.filter(a => 'Stat' in a && a.Stat.startsWith('attribute:'))).toEqual([{ Stat: 'attribute:edge', Quantity: -50 }]);
      const expat = dominion.Subaffiliations.find(s => s.Label === 'Rasalhague Expatriate')!;
      expect(expat.Experience).toContainEqual({ Stat: 'skill:martial-arts', Quantity: 10 });
      expect(expat.Experience).toContainEqual({ Or: ['Lyran', 'Combine'].map(subskill => ({ Stat: 'skill:streetwise', Params: { subskill } })), Quantity: 10 });
    }
    expect(affiliation('free-rasalhague', 3076).Subaffiliations.some(s => s.Id === 'subaffiliation:ghost-bear-dominion')).toBe(true);
  });

  it.each([34, 35, 36])('uses Dominion awards and caste restrictions at age %i', age => {
    const birthYear = 3145 - age;
    const d = rules.affiliations(rules.year(birthYear)!, { birthYear, campaignYear: 3145 }).find(a => a.Id === 'affiliation:ghost-bear-dominion')!;
    expect(d.Label).toBe(age < 35 ? 'Rasalhague Dominion' : 'Ghost Bear Dominion');
    expect(d.Cost).toBe(age < 35 ? 150 : 100);
    expect(d.Experience.map(e => e.Quantity)).toEqual(age < 35 ? [50, -50, 10, 10, 15, 10] : []);
    const ordinary = d.Subaffiliations.filter(s => !s.Tags?.includes('origin:elstar'));
    expect(ordinary).toHaveLength(age < 35 ? 2 : 3);
    const [bear, native] = ordinary;
    expect(externalService(d, native)?.comStar).toBe(true);
    expect(externalService(d, bear)?.comStar ?? false).toBe(age < 35);
    if (age >= 35) {
      expect(bear.Experience).toContainEqual({ Stat: 'skill:streetwise', Params: { subskill: 'Rasalhague' }, Quantity: 10 });
      expect(bear.Experience).not.toContainEqual({ Stat: 'skill:interest', Params: { subskill: 'Learner' }, Quantity: 10 });
    }
    expect(bear.Tags).toEqual(expect.arrayContaining(['location:clan', 'affiliation:clan-ghost-bear']));
    expect(bear.Overlays!.map(o => o.Id)).toContain('caste:elemental-advanced');
    expect(bear.Overlays!.map(o => o.Id)).not.toContain('caste:protomech');
    expect(bear.Experience).toContainEqual({ Stat: 'trait:slow-learner', Quantity: age < 35 ? -75 : -50 });
    expect(native.Overlays).toBeUndefined();
    expect(native.Tags).not.toContain('location:clan');
    for (const Stat of ['trait:wealth', 'trait:extra-income', 'trait:property'] as const) {
      for (const xp of [499, 500, 501]) {
        const totals = new XpLedger(rules.catalog).add({ Stat }, xp).totals;
        expect(evaluate(native.Prereq!, { registry: rules.tags, tags: [], known: 'all', stats: { catalog: rules.catalog, totals } })).toBe(xp <= 500);
      }
    }
  });

  it('checks Raven Alliance trait limits independently for Clansmen and natives', () => {
    const origins = affiliation('raven-alliance', 3085).Subaffiliations;
    const allowed = (label: string, ledger: XpLedger) => evaluate(origins.find(s => s.Label === label)!.Prereq!, {
      registry: rules.tags, tags: [], known: 'all', stats: { catalog: rules.catalog, totals: ledger.totals }
    });
    const clan = 'Snow Raven Clansman', native = 'Outworlds Native';
    const title = new XpLedger(rules.catalog).add({ Stat: 'trait:title' }, 300);
    expect(allowed(clan, title)).toBe(false);
    title.add({ Stat: 'trait:trueborn' }, 200);
    expect(allowed(clan, title)).toBe(true);
    expect(allowed(native, title)).toBe(false);
    for (const Stat of ['trait:extra-income', 'trait:property', 'trait:wealth'] as const) {
      for (const xp of [299, 300, 301]) {
        const ledger = new XpLedger(rules.catalog).add({ Stat }, xp);
        expect(allowed(native, ledger)).toBe(xp <= 300);
        expect(allowed(clan, ledger)).toBe(Stat === 'trait:wealth');
      }
    }
  });

  it('opens Raven Alliance at formation and routes Snow Raven after 3080', () => {
    const raven = (year: number) => affiliation('raven-alliance', year);
    expect(raven(3074)).toBeUndefined();
    for (const year of [3075, 3076, 3079, 3080, 3081, 3082]) {
      const alliance = raven(year);
      expect(alliance.Cost).toBe(100);
      expect(alliance.Experience).toEqual([]);
      expect([alliance.PrimaryLanguage, ...alliance.SecondaryLanguages!].map(r => r?.Params?.['subskill'])).toEqual(['English', 'French', 'Japanese']);
      expect(alliance.Subaffiliations.some(s => s.Label === 'Snow Raven Clansman')).toBe(year > 3080);
    }
    const clan = raven(3085).Subaffiliations.find(s => s.Label === 'Snow Raven Clansman')!;
    expect(clan.Tags).toEqual(expect.arrayContaining(['location:clan', 'affiliation:clan-snow-raven']));
    expect(clan.Overlays!.map(o => o.Id)).toEqual(expect.arrayContaining(['caste:aerospace-naval', 'caste:protomech', 'caste:merchant']));
    expect(clan.Overlays!.map(o => o.Id)).not.toContain('caste:elemental-advanced');
    expect(clan.Experience).toContainEqual({ Stat: 'skill:protocol', Params: { subskill: 'Snow Raven Clan' }, Quantity: 30 });
    const native = raven(3085).Subaffiliations.find(s => s.Label === 'Outworlds Native')!;
    expect(clan.Experience).toContainEqual({ Stat: 'skill:interest', Params: { subskill: 'Clan Remembrance' }, Quantity: 25 });
    expect(native.Experience.filter(e => 'Stat' in e && e.Stat === 'skill:protocol')).toHaveLength(1);
    expect(native.Experience).toContainEqual({ Stat: 'skill:interest', Params: { subskill: 'Clan Remembrance' }, Quantity: 5 });
    expect(native.Experience.some(e => 'Stat' in e && e.Stat === 'trait:wealth')).toBe(false);
    expect(native.Overlays).toBeUndefined();
  });
});

describe('campaign profiles and castes', () => {
  it.each([34, 35, 36])('selects the Raven Alliance profile by age %i', age => {
    const birthYear = 3145 - age;
    const alliance = rules.affiliations(rules.year(birthYear)!, { birthYear, campaignYear: 3145 }).find(a => a.Id === 'affiliation:raven-alliance')!;
    expect(alliance.Subaffiliations.some(s => s.Label === 'Outworlds Expatriate')).toBe(age >= 35);
    expect(alliance.Experience.map(x => x.Quantity)).toEqual(age < 35 ? [5, 10, 10] : []);
    const native = alliance.Subaffiliations.find(s => s.Label === 'Outworlds Native')!;
    expect(native.Experience).toContainEqual({ Stat: 'trait:g-tolerance', Quantity: 100 });
    expect(native.Experience).toContainEqual({ Stat: 'trait:reputation', Quantity: -50 });
    expect(native.Experience).toContainEqual({ Stat: 'skill:streetwise', Params: { subskill: 'Alliance' }, Quantity: 20 });
    expect(native.Experience.filter(e => 'Or' in e)).toMatchObject([{ Quantity: age < 35 ? 10 : 15 }]);
    expect(native.Experience.filter(e => 'Pick' in e)).toMatchObject([{ Pick: { Count: 2 }, Quantity: 15 }]);
    const raven = alliance.Subaffiliations.find(s => s.Label === 'Snow Raven Clansman')!;
    expect(raven.Experience).toContainEqual({ Stat: 'trait:connections', Quantity: age < 35 ? 65 : 50 });
    expect(raven.Overlays!.map(o => o.Id)).toContain('caste:protomech');
  });

  it.each([2800, 2950, 3048, 3052, 3053, 3062, 3076, 3077])('requires Trueborn only for Steel Viper warrior castes in %i', year => {
    const parent = year <= 2950
      ? rules.affiliations(rules.year(year - 25)!, { birthYear: year - 25, campaignYear: year, goldenCentury: true })[0]
      : affiliation(year < 3076 ? 'invading-clan' : 'homeworld-clan', year);
    const castes = parent.Subaffiliations.find(s => s.Label === 'Steel Viper')!.Overlays!;
    const ledger = new XpLedger(rules.catalog);
    const ctx = { registry: rules.tags, tags: [], known: 'all' as const, stats: { catalog: rules.catalog, totals: ledger.totals } };
    const warriors = castes.filter(c => rules.tags.closure(c.Id).has('caste:warrior'));
    expect(warriors).toHaveLength(year >= 3076 ? 5 : 4);
    expect(warriors.some(c => c.Id === 'caste:protomech')).toBe(year >= 3076);
    const civilians = castes.filter(c => !warriors.includes(c));
    expect(civilians).toHaveLength(4);
    for (const caste of civilians) expect(caste.Prereq).toBeUndefined();
    for (const caste of warriors) expect(caste.Prereq && evaluate(caste.Prereq, ctx)).toBe(false);
    ledger.add({ Stat: 'trait:trueborn' }, 200);
    for (const caste of warriors) expect(evaluate(caste.Prereq!, ctx)).toBe(true);
  });

  it('keeps both Chesterton packages on one timeline with a 3040–3134 gap', () => {
    const id = 'subaffiliation:chesterton-commonality';
    expect(bundledRules.affiliations.Subaffiliations.filter(row => row.Id === id)).toHaveLength(1);
    const chesterton = (year: number) => affiliation('capellan-confederation', year).Subaffiliations.find(row => row.Id === id);
    expect(chesterton(3039)?.Experience).toContainEqual({ Stat: 'attribute:intelligence', Quantity: 45 });
    expect(chesterton(3040)).toBeUndefined();
    expect(chesterton(3134)).toBeUndefined();
    expect(chesterton(3135)?.Experience).toContainEqual({ Stat: 'attribute:edge', Quantity: 15 });
  });

  // ER:3052 p. 159 and ER:3062 p. 153 replace the core Stage 0 package.
  it.each([3047, 3048, 3049, 3052, 3053, 3054, 3062, 3063, 3064, 3075, 3077, 3080, 3081, 3082])(
    'resolves Free Rasalhague at entry in %i', year => {
      const frr = affiliation('free-rasalhague', year);
      if (year < 3048 || year >= 3081) return expect(frr).toBeUndefined();
      expect(frr.Cost).toBe(100);
      expect(frr.SecondaryLanguages?.map(s => s.Params?.['subskill'])).toEqual(['English', 'Japanese', 'Swedenese', 'German']);
      if (year < 3053) {
        expect(frr.Subaffiliations).toEqual([]);
        expect(frr.Experience.map(e => e.Quantity)).toEqual([25, 25, 25, -50, 15, 15, 10, 10, 10, 15]);
        expect(frr.Experience[3]).toMatchObject({ Stat: 'trait:compulsion', Params: { trigger: 'Hatred of Mercenaries' } });
        return;
      }
      const late = year <= 3062;
      expect(frr.Experience[0]).toEqual({ Stat: 'attribute:willpower', Quantity: late ? 50 : 25 });
      expect(frr.Subaffiliations.map(s => s.Label)).toEqual(late
        ? ['Free Republic', 'Clan War Expatriate', 'Ghost Bear Occupation Zone']
        : ['Clan War Expatriate', 'Ghost Bear Dominion']);
      if (!late) return;
      const [free, expat, zone] = frr.Subaffiliations;
      expect(free.Experience.map(e => e.Quantity)).toEqual([25, 50, 50, -50, -75, 15, 10, 10, 15]);
      expect(expat.Experience.map(e => e.Quantity)).toEqual([100, 100, -150, -50, 15, 10, 10, 15]);
      expect(zone.Experience.map(e => e.Quantity)).toEqual([50, -25, -50, 10, 10, 10, 20, 15, 10]);
    });

  it('uses the entry year for later FRR affiliation changes, not birth or campaign', () => {
    const context = { birthYear: rules.year(3052)!, campaignYear: rules.year(3085)! };
    const entry = (year: number) => rules.affiliations(rules.year(year)!, context, ['affiliation:federated-suns'])
      .find(a => a.Id === 'affiliation:free-rasalhague');
    expect(entry(3076)?.Subaffiliations.map(s => s.Label)).toEqual(['Clan War Expatriate', 'Ghost Bear Dominion']);
    expect(entry(3081)).toBeUndefined();
  });

  it('resolves the core Free Rasalhague snapshot and both native packages (core p. 57)', () => {
    const frr = affiliation('free-rasalhague', 3076);
    expect(frr.Cost).toBe(100);
    expect([frr.PrimaryLanguage, ...frr.SecondaryLanguages!].map(ref => ref?.Params?.['subskill']))
      .toEqual(['Swedish', 'English', 'Japanese', 'Swedenese', 'German']);
    expect(frr.Experience).toEqual([
      { Stat: 'attribute:willpower', Quantity: 25 }, { Stat: 'attribute:edge', Quantity: -25 },
      { Stat: 'skill:negotiation', Quantity: 15 }, { Stat: 'skill:interest', Params: choose, Quantity: 10 }
    ]);
    const [expat, dominion] = frr.Subaffiliations;
    expect(expat.Experience.map(row => row.Quantity)).toEqual([125, 100, -150, -50, 15, 10, 10, 15]);
    expect(dominion.Experience.map(row => row.Quantity)).toEqual([50, -25, -25, 20, 10, 10, 10, 15, 10]);
  });
});

describe('language and age profiles', () => {
  it('uses core languages for Dark Age House regions (ER:3145 pp. 184–186)', () => {
    const capellan = affiliation('capellan-confederation', 3145);
    const open = { Stat: 'skill:language', Params: { subskill: { Choose: true } } };
    for (const id of ['st-ives-commonality', 'chesterton-commonality', 'sarna-commonality', 'sian-commonality', 'victoria-commonality']) {
      const sub = capellan.Subaffiliations.find(item => item.Id === `subaffiliation:${id}`)!;
      expect(sub.Experience.some(entry => 'Or' in entry && entry.Or.some(option => JSON.stringify(option) === JSON.stringify(open))), id).toBe(false);
    }
    const sian = capellan.Subaffiliations.find(item => item.Id === 'subaffiliation:sian-commonality')!;
    const chesterton = capellan.Subaffiliations.find(item => item.Id === 'subaffiliation:chesterton-commonality')!;
    expect(chesterton.Experience).toContainEqual({ Or: [{ Stat: 'skill:protocol', Params: { subskill: 'FedSuns' } }, { Stat: 'skill:protocol', Params: { subskill: 'Republic' } }], Quantity: 10 });
    const sianLanguages = sian.Experience.find(entry => 'Or' in entry && entry.Quantity === 15);
    expect(sianLanguages && 'Or' in sianLanguages && sianLanguages.Or.map(option => option.Params?.['subskill'])).toEqual(expect.arrayContaining(['English', 'Greek', 'Mandarin Chinese', 'Romanian', 'Spanish', 'Urdu']));
    expect(sian.Experience).toContainEqual({ Stat: 'attribute:willpower', Quantity: 75 });
    expect(sian.Experience).not.toContainEqual({ Stat: 'attribute:intelligence', Quantity: 75 });
    expect(sian.Experience).toEqual(expect.arrayContaining([
      { Stat: 'trait:compulsion', Params: { trigger: 'Hatred of FedSuns' }, Quantity: -50 },
      { Stat: 'trait:compulsion', Params: { trigger: 'Hatred of Republic of the Sphere' }, Quantity: -100 },
      { Stat: 'trait:citizenship', Quantity: 60 }, { Stat: 'trait:connections', Quantity: 35 },
      { Stat: 'skill:interest', Params: { subskill: 'Canopian History' }, Quantity: 5 },
      { Stat: 'skill:interest', Params: { subskill: 'Capellan History' }, Quantity: 10 },
      { Stat: 'skill:perception', Quantity: 10 }, { Stat: 'skill:protocol', Params: { subskill: 'Canopian' }, Quantity: 5 },
      { Stat: 'skill:protocol', Params: { subskill: 'Capellan' }, Quantity: 10 }
    ]));
    const older = affiliation('capellan-confederation', 3085);
    expect(older.SecondaryLanguages).not.toContainEqual(open);
    const olderSian = older.Subaffiliations.find(item => item.Id === 'subaffiliation:sian-commonality')!;
    expect(olderSian.Experience).toContainEqual({ Stat: 'attribute:willpower', Quantity: 75 });
  });

  it('replaces unresolved language literals and offers the 3145 Canopian languages for Victoria', () => {
    expect(JSON.stringify(bundledRules.affiliations)).not.toContain('"TODO"');
    const victoria = affiliation('capellan-confederation', 3145).Subaffiliations.find(item => item.Id === 'subaffiliation:victoria-commonality')!;
    const canopian = victoria.Experience.find(entry => 'Or' in entry && entry.Quantity === 15);
    expect(canopian).toBeDefined();
    expect('Or' in canopian! && canopian.Or.map(option => option.Params?.['subskill'])).toEqual(['English', 'Greek', 'Mandarin Chinese', 'Romanian', 'Spanish', 'Urdu']);
    const sarna = affiliation('capellan-confederation', 3145).Subaffiliations.find(item => item.Id === 'subaffiliation:sarna-commonality')!;
    expect(sarna.Experience.find(entry => 'Or' in entry && entry.Or.some(option => option.Stat === 'skill:language'))?.Quantity).toBe(10);
  });

  it('requires the Aerospace phenotype for the historical Snow Raven naval caste', () => {
    const catalog = rules.catalog;
    for (const year of [2800, 2950, 3048, 3052, 3053, 3062]) {
      const home = year <= 2950
        ? rules.affiliations(rules.year(year)!, { birthYear: year, campaignYear: year, goldenCentury: true })[0]
        : affiliation('homeworld-clan', year);
      const raven = home.Subaffiliations.find(item => item.Id === 'subaffiliation:clan-snow-raven-homeworld')!;
      const req = raven.Overlays!.find(item => item.Id === 'caste:aerospace-naval')!.Prereq!;
      const check = (phenotype?: string) => {
        let ledger = new XpLedger(catalog);
        if (phenotype) ledger = ledger.add({ Stat: 'trait:phenotype', Params: { phenotype } }, 0);
        return evaluate(req, { registry: rules.tags, tags: [], known: 'all', stats: { catalog, totals: ledger.totals } });
      };
      expect(check('aerospace')).toBe(true);
      expect(check('mechwarrior')).toBe(false);
      expect(check()).toBe(false);
      expect(evaluate(req, { registry: rules.tags, tags: [], known: 'all' })).toBeUndefined();
    }
  });
});

describe('specialist castes and invasion', () => {
  it('provides the historical specialist warrior caste awards only to supported Clans', () => {
    const overlays = (parent: string, id: string, year: number) => affiliation(parent, year)?.Subaffiliations.find(item => item.Id === `subaffiliation:clan-${id}`)?.Overlays ?? [];
    const advanced = [
      { Stat: 'attribute:body', Quantity: 200 }, { Stat: 'attribute:strength', Quantity: 175 },
      { Stat: 'attribute:dexterity', Quantity: -100 }, { Stat: 'attribute:reflexes', Quantity: -75 },
      { Stat: 'attribute:charisma', Quantity: -100 }, { Stat: 'attribute:edge', Quantity: -100 },
      { Stat: 'trait:patient', Quantity: 25 }, { Stat: 'trait:reputation', Quantity: 100 }
    ];
    const naval = [
      { Stat: 'attribute:body', Quantity: -50 }, { Stat: 'attribute:strength', Quantity: -50 },
      { Stat: 'attribute:dexterity', Quantity: 125 }, { Stat: 'attribute:reflexes', Quantity: 125 },
      { Stat: 'attribute:intelligence', Quantity: 50 }, { Stat: 'attribute:charisma', Quantity: -25 },
      { Stat: 'attribute:edge', Quantity: -100 }, { Stat: 'trait:compulsion', Params: { trigger: 'Arrogance' }, Quantity: -100 },
      { Stat: 'trait:patient', Quantity: 75 }, { Stat: 'trait:reputation', Quantity: 75 }
    ];
    for (const year of [3048, 3052, 3053, 3062]) {
      for (const [parent, id] of [['invading-clan', 'ghost-bear'], ['homeworld-clan', 'hells-horses-homeworld']])
        expect(overlays(parent, id, year).find(item => item.Id === 'caste:elemental-advanced')?.Experience).toEqual(advanced);
      expect(overlays('homeworld-clan', 'snow-raven-homeworld', year).find(item => item.Id === 'caste:aerospace-naval')?.Experience).toEqual(naval);
      for (const [parent, id] of [['invading-clan', 'nova-cat'], ['invading-clan', 'wolf']]) {
        expect(overlays(parent, id, year).map(item => item.Id)).not.toContain('caste:elemental-advanced');
        expect(overlays(parent, id, year).map(item => item.Id)).not.toContain('caste:aerospace-naval');
      }
    }
    expect(overlays('invading-clan', 'ghost-bear', 3076).map(item => item.Id)).toContain('caste:elemental-advanced');
  });

  it('uses the Smoke Jaguar invasion packages through 3060', () => {
    const jaguar = (year: number) => affiliation('invading-clan', year)?.Subaffiliations.find(item => item.Id === 'subaffiliation:clan-smoke-jaguar');
    const packageFor = (trigger: string) => [
      { Stat: 'attribute:reflexes', Quantity: 50 }, { Stat: 'attribute:willpower', Quantity: 50 },
      { Stat: 'attribute:charisma', Quantity: -25 }, { Stat: 'attribute:edge', Quantity: -50 },
      { Stat: 'trait:combat-sense', Quantity: 100 }, { Stat: 'trait:compulsion', Params: { trigger }, Quantity: -100 },
      { Stat: 'trait:compulsion', Params: { trigger: 'Jaguar Arrogance' }, Quantity: -100 }, { Stat: 'trait:reputation', Quantity: 100 },
      { Stat: 'skill:leadership', Quantity: 15 }, { Stat: 'skill:protocol', Params: { subskill: 'Smoke Jaguar' }, Quantity: 10 }
    ];
    expect(jaguar(3047)).toBeUndefined();
    for (const year of [3048, 3052, 3053, 3060]) {
      expect(jaguar(year)?.Experience).toEqual(packageFor(year < 3053 ? 'Distrust Nova Cats' : 'Hate Nova Cats'));
      expect(jaguar(year)?.Tags).toContain('affiliation:clan-smoke-jaguar');
      expect(jaguar(year)?.Overlays?.map(item => item.Id)).toEqual(expect.arrayContaining(['caste:mechwarrior', 'caste:merchant']));
      expect(jaguar(year)?.Citation?.Book).toBe(year < 3053 ? 'book:era-report-3052' : 'book:era-report-3062');
    }
    expect(jaguar(3061)).toBeUndefined();
    expect(jaguar(3062)).toBeUndefined();
  });

  it('selects Nova Cat invasion packages and returns to core rules in 3061', () => {
    const nova = (year: number) => affiliation('invading-clan', year)?.Subaffiliations.find(item => item.Id === 'subaffiliation:clan-nova-cat');
    const early = [
      { Stat: 'attribute:charisma', Quantity: -25 }, { Stat: 'attribute:edge', Quantity: 50 },
      { Stat: 'trait:compulsion', Params: { trigger: 'Distrust Smoke Jaguars' }, Quantity: -100 }, { Stat: 'trait:sixth-sense', Quantity: 100 },
      { Stat: 'skill:interest', Params: { subskill: 'Nova Cat Vision Quest' }, Quantity: 15 }, { Stat: 'skill:protocol', Params: { subskill: 'Nova Cat' }, Quantity: 10 }
    ];
    const late = [
      { Stat: 'attribute:edge', Quantity: 100 }, { Stat: 'trait:enemy', Params: { identity: 'Draconis Combine' }, Quantity: -50 },
      { Stat: 'trait:enemy', Params: { identity: 'Smoke Jaguar' }, Quantity: -50 }, { Stat: 'trait:reputation', Quantity: -80 },
      { Stat: 'trait:sixth-sense', Quantity: 100 }, { Stat: 'skill:interest', Params: { subskill: 'Nova Cat Vision Quest' }, Quantity: 15 },
      { Stat: 'skill:protocol', Params: { subskill: 'Draconis Combine' }, Quantity: 5 }, { Stat: 'skill:protocol', Params: { subskill: 'Nova Cat' }, Quantity: 10 }
    ];
    expect(nova(3047)).toBeUndefined();
    for (const year of [3048, 3052]) expect(requireClan(nova(year)).Experience).toEqual(early);
    for (const year of [3053, 3060]) expect(requireClan(nova(year)).Experience).toEqual(late);
    for (const year of [3061, 3062]) expect(requireClan(nova(year)).Experience).toEqual(requireClan(nova(3076)).Experience);
    for (const year of [3048, 3053, 3061, 3062]) {
      const ids = requireClan(nova(year)).Overlays?.map(item => item.Id);
      expect(ids).toEqual(expect.arrayContaining(['caste:mechwarrior', 'caste:merchant']));
      expect(ids).not.toContain('caste:elemental-advanced');
      expect(ids).not.toContain('caste:aerospace-naval');
      const context = (campaign: number) => ({ registry: rules.tags, tags: [], known: 'all' as const, years: { campaign } });
      expect(evaluate(nova(year)!.Prereq!, context(3100))).toBe(true);
      expect(evaluate(nova(year)!.Prereq!, context(3101))).toBe(false);
    }
    expect(requireClan(nova(3063)).Experience).toEqual(requireClan(nova(3076)).Experience);
    expect(requireClan(nova(3075)).Experience).toEqual(requireClan(nova(3076)).Experience);
  });
});

// ER:3062 p. 154 limits the overrides to character creation in 3053–3062.
describe('Clan campaign packages', () => {
  const clans = (birthYear: number, campaignYear: number) =>
    rules.affiliations(rules.year(birthYear)!, { birthYear, campaignYear })
      .filter(a => a.Id === 'affiliation:invading-clan' || a.Id === 'affiliation:homeworld-clan');

  it.each([3048, 3052, 3053, 3054, 3059, 3060, 3061, 3062])('uses the %i report even for earlier births', campaign => {
    const roster = clans(campaign - 24, campaign).flatMap(a => a.Subaffiliations);
    const clan = (name: string) => roster.find(s => s.Label === name);
    expect(clan('Burrock') !== undefined).toBe(campaign <= 3059);
    expect(clan('Smoke Jaguar') !== undefined).toBe(campaign <= 3060);
    expect(clan('Ghost Bear')?.Citation?.Book).toBe(campaign < 3053 ? 'book:era-report-3052' : 'book:era-report-3062');
    const nova = affiliation('invading-clan', 3076).Subaffiliations.find(s => s.Label === 'Nova Cat')!;
    expect(clan('Nova Cat')?.Experience).toEqual(affiliation('invading-clan', campaign).Subaffiliations.find(s => s.Id === nova.Id)?.Experience);
    if (campaign >= 3061) expect(clan('Nova Cat')?.Experience).toEqual(nova.Experience);
  });

  it.each([3063, 3064, 3069, 3070, 3071, 3074, 3075, 3076, 3077, 3080])('keeps each Clan under one parent in %i without reviving excluded Clans', campaign => {
    const roster = clans(campaign - 21, campaign);
    expect(roster).toHaveLength(2);
    const core = clans(3055, 3076);
    const packages = core.flatMap(a => a.Subaffiliations);
    expect(roster.flatMap(a => a.Subaffiliations.map(s => s.Label)).sort()).toEqual(packages.map(s => s.Label).sort());
    for (const parent of roster) {
      const invading = parent.Id === 'affiliation:invading-clan';
      const names = parent.Subaffiliations.map(s => s.Label);
      const stable = (name: string) => name !== "Hell's Horses" && name !== 'Snow Raven';
      expect(names.filter(stable)).toEqual(core.find(a => a.Id === parent.Id)!.Subaffiliations.map(s => s.Label).filter(stable));
      expect(names.includes("Hell's Horses")).toBe(invading === (campaign >= 3070));
      expect(names.includes('Snow Raven')).toBe(invading === (campaign >= 3075));
      expect(names.includes('Steel Viper')).toBe(!invading);
      for (const sub of parent.Subaffiliations) {
        if (sub.Id !== 'subaffiliation:clan-hells-horses-homeworld')
          expect(sub.Experience).toEqual(packages.find(s => s.Label === sub.Label)!.Experience);
        expect(sub.Overlays?.map(o => o.Id)).toContain('caste:merchant');
        expect(['Burrock', 'Smoke Jaguar']).not.toContain(sub.Label);
      }
    }
  });

  // FM:3085, Inner Sphere Clans: creation after 3080 redirects both origins, even for 3062 births.
  it.each([3080, 3081, 3082, 3083])('routes earlier births to the appropriate Clan parent in %i', campaignYear => {
    const parents = rules.affiliations(rules.year(3062)!, { birthYear: 3062, campaignYear });
    const roster = (id: string) => parents.find(p => p.Id === 'affiliation:' + id)?.Subaffiliations ?? [];
    for (const [name, parent] of [['Ghost Bear', 'ghost-bear-dominion'], ['Snow Raven', 'raven-alliance']]) {
      expect(roster('invading-clan').some(s => s.Label === name)).toBe(campaignYear <= 3080);
      expect(roster(parent).some(s => s.Label === name + ' Clansman')).toBe(campaignYear > 3080);
    }
    const horses = roster('invading-clan').find(s => s.Label === "Hell's Horses")!;
    expect(horses.Experience).toContainEqual({ Stat: 'trait:compulsion', Quantity: -25,
      Params: { trigger: campaignYear <= 3080 ? 'Hate Ghost Bears' : 'Hate Clan Wolf' } });
  });
});

describe('Clan revisions', () => {
  it.each(['diamond-shark', 'jade-falcon', 'wolf'])('uses the core %s package during the invasion eras', id => {
    const clan = (year: number) => affiliation('invading-clan', year)?.Subaffiliations.find(item => item.Id === `subaffiliation:clan-${id}`);
    expect(clan(3047)).toBeUndefined();
    const core = clan(3076)!;
    for (const year of [3048, 3052, 3053, 3062]) {
      expect(clan(year)?.Experience).toEqual(core.Experience);
      expect(clan(year)?.Tags).toEqual(core.Tags);
      expect(clan(year)?.Overlays?.map(item => item.Id)).toEqual(expect.arrayContaining(['caste:mechwarrior', 'caste:merchant']));
    }
    expect(requireClan(clan(3063)).Experience).toEqual(requireClan(clan(3076)).Experience);
    expect(requireClan(clan(3075)).Experience).toEqual(requireClan(clan(3076)).Experience);
    expect(core.Overlays?.map(item => item.Id)).toContain('caste:mechwarrior');
  });

  it('applies the historical Homeworld Hell’s Horses package and cancels the parent hatred', () => {
    const horse = (year: number) => rules.affiliations(rules.year(year)!).find(item => item.Id === 'affiliation:homeworld-clan')?.Subaffiliations.find(item => item.Id === 'subaffiliation:clan-hells-horses-homeworld');
    const expected = [
      { Stat: 'attribute:strength', Quantity: 25 }, { Stat: 'attribute:body', Quantity: 25 },
      { Stat: 'trait:compulsion', Params: { trigger: 'Hate Ghost Bears' }, Quantity: -100 },
      { Stat: 'trait:compulsion', Params: { trigger: 'Hate Invading Clans' }, Quantity: 100 },
      { Stat: 'trait:introvert', Quantity: -30 }, { Stat: 'skill:melee-weapons', Quantity: 10 },
      { Stat: 'skill:navigation', Params: { subskill: 'ground' }, Quantity: 15 },
      { Stat: 'skill:protocol', Params: { subskill: "Hell's Horses" }, Quantity: 15 },
      { Stat: 'skill:survival', Params: { subskill: 'Desert' }, Quantity: 15 }
    ];
    expect(horse(3047)).toBeUndefined();
    for (const year of [3048, 3052, 3053, 3062]) {
      expect(horse(year)?.Experience).toEqual(expected);
      expect(horse(year)?.Tags).toContain('affiliation:clan-hells-horses');
      expect(horse(year)?.Overlays?.map(item => item.Id)).toEqual(expect.arrayContaining(['caste:mechwarrior', 'caste:merchant']));
    }
    const parent = affiliation('homeworld-clan', 3053);
    const awards = [...parent.Experience, ...horse(3053)!.Experience].flatMap(entry => 'Stat' in entry ? [toAward(rules.catalog, entry, entry.Quantity)!] : []);
    const ledger = XpLedger.fromAwards(rules.catalog, awards);
    expect(ledger.xp({ Stat: 'trait:compulsion', Params: { trigger: 'Hate Invading Clans' } })).toBe(0);
    expect(horse(3063)?.Experience).toEqual(expected);
    expect(horse(3069)?.Experience).toEqual(expected);
    expect(horse(3070)).toBeUndefined();
    expect(horse(3076)).toBeUndefined();
    expect(affiliation('invading-clan', 3076).Subaffiliations.find(item => item.Id === 'subaffiliation:clan-hells-horses')?.Tags).toContain('affiliation:clan-hells-horses');
  });

  it('uses the two Homeworld Snow Raven packages during the invasion eras', () => {
    const raven = (year: number) => rules.affiliations(rules.year(year)!).find(item => item.Id === 'affiliation:homeworld-clan')?.Subaffiliations.find(item => item.Id === 'subaffiliation:clan-snow-raven-homeworld');
    expect(raven(3047)).toBeUndefined();
    const early = [
      { Stat: 'attribute:intelligence', Quantity: 25 }, { Stat: 'attribute:charisma', Quantity: 25 },
      { Stat: 'trait:compulsion', Params: { trigger: 'Paranoia' }, Quantity: -50 }, { Stat: 'trait:compulsion', Params: { trigger: 'Raven Pride' }, Quantity: -100 },
      { Stat: 'trait:connections', Quantity: 50 }, { Stat: 'trait:equipped', Quantity: 75 },
      { Stat: 'skill:negotiation', Quantity: 15 }, { Stat: 'skill:protocol', Params: { subskill: 'Snow Raven' }, Quantity: 20 }, { Stat: 'skill:zero-g-operations', Quantity: 15 }
    ];
    const late = [
      { Stat: 'attribute:intelligence', Quantity: 20 }, { Stat: 'attribute:charisma', Quantity: 10 },
      { Stat: 'trait:compulsion', Params: { trigger: 'Paranoia' }, Quantity: -30 }, { Stat: 'trait:compulsion', Params: { trigger: 'Raven Pride' }, Quantity: -75 },
      { Stat: 'trait:connections', Quantity: 50 }, { Stat: 'trait:equipped', Quantity: 55 },
      { Stat: 'skill:negotiation', Quantity: 15 }, { Stat: 'skill:protocol', Params: { subskill: 'Snow Raven' }, Quantity: 15 }, { Stat: 'skill:zero-g-operations', Quantity: 15 }
    ];
    for (const year of [3048, 3052, 3053, 3062]) {
      expect(requireClan(raven(year)).Experience).toEqual(year < 3053 ? early : late);
      expect(requireClan(raven(year)).Tags).toContain('affiliation:clan-snow-raven');
      expect(requireClan(raven(year)).Overlays?.map(item => item.Id)).toEqual(expect.arrayContaining(['caste:mechwarrior', 'caste:merchant']));
      expect(requireClan(raven(year)).Citation?.Book).toBe(year < 3053 ? 'book:era-report-3052' : 'book:era-report-3062');
    }
    expect(raven(3063)?.Experience).toContainEqual({ Stat: 'skill:zero-g-operations', Quantity: 10 });
    expect(raven(3075)).toBeUndefined();
    expect(raven(3076)).toBeUndefined();
    expect(affiliation('invading-clan', 3076).Subaffiliations.find(item => item.Id === 'subaffiliation:clan-snow-raven')?.Tags).toContain('affiliation:clan-snow-raven');
  });
});

describe('core Clan packages', () => {
  it.each(['coyote', 'fire-mandrill', 'goliath-scorpion'])('uses the core %s package throughout the invasion era', id => {
    const clan = (year: number) => affiliation('homeworld-clan', year)?.Subaffiliations.find(item => item.Id === `subaffiliation:clan-${id}`);
    expect(clan(3047)).toBeUndefined();
    const core = clan(3076)!;
    for (const year of [3048, 3052, 3053, 3062]) {
      const historical = clan(year)!;
      expect(historical.Experience).toEqual(core.Experience);
      expect(historical.SecondaryLanguages).toEqual(core.SecondaryLanguages);
      expect(historical.Tags).toEqual(core.Tags);
      expect(historical.Overlays?.map(item => item.Id)).toEqual(expect.arrayContaining(['caste:mechwarrior', 'caste:merchant']));
      expect(historical.Citation?.Book).toBe('book:era-report-3052');
    }
    expect(requireClan(clan(3063)).Experience).toEqual(requireClan(clan(3076)).Experience);
    expect(requireClan(clan(3075)).Experience).toEqual(requireClan(clan(3076)).Experience);
    expect(core.Overlays?.map(item => item.Id)).toContain('caste:mechwarrior');
  });

  it('provides the core Fire Mandrill awards and civilian castes from the core snapshot', () => {
    const mandrill = (year: number) => affiliation('homeworld-clan', year).Subaffiliations.find(item => item.Id === 'subaffiliation:clan-fire-mandrill');
    const attrs = ['strength', 'body', 'dexterity', 'reflexes', 'intelligence', 'charisma', 'edge'].map(id => ({ Stat: `attribute:${id}` }));
    expect(requireClan(mandrill(3075)).Experience).toEqual(requireClan(mandrill(3076)).Experience);
    expect(mandrill(3076)?.Experience).toEqual([
      { Stat: 'attribute:willpower', Quantity: 25 }, { Or: attrs, Quantity: 75 }, { Or: attrs, Quantity: -20 },
      { Stat: 'trait:compulsion', Params: { trigger: 'Fire Mandrill Fanaticism' }, Quantity: -100 },
      { Stat: 'trait:compulsion', Params: { trigger: 'Kindraa Fanaticism' }, Quantity: -100 },
      { Stat: 'trait:enemy', Params: { identity: 'Rival Kindraa' }, Quantity: -25 }, { Stat: 'trait:reputation', Quantity: -25 },
      { Or: [{ Stat: 'trait:combat-sense' }, { Stat: 'trait:exceptional-attribute', Params: { attribute: { Choose: true } } },
        { Stat: 'trait:fast-learner' }, { Stat: 'trait:natural-aptitude', Params: { skill: { Choose: true } } }, { Stat: 'trait:sixth-sense' }], Quantity: 150 },
      { Stat: 'skill:language', Params: { subskill: { Choose: ['Chinese', 'French', 'German', 'Japanese', 'Russian', 'Spanish'] } }, Quantity: 20 },
      { Stat: 'skill:martial-arts', Quantity: 15 }, { Stat: 'skill:protocol', Params: { subskill: 'Fire Mandrill' }, Quantity: 15 },
      { Stat: 'skill:protocol', Params: { subskill: 'Kindraa' }, Quantity: 25 },
      { Pick: { Count: 2, Options: [{ Stat: 'skill:leadership' }, { Stat: 'skill:melee-weapons' }, { Stat: 'skill:negotiation' },
        { Stat: 'skill:perception' }, { Stat: 'skill:tactics', Params: { subskill: { Choose: true } } }] }, Quantity: 10 }
    ]);
    expect(mandrill(3076)?.Tags).toContain('affiliation:clan-fire-mandrill');
    expect(mandrill(3076)?.Overlays?.map(item => item.Id)).toEqual(expect.arrayContaining(['caste:scientist', 'caste:technician', 'caste:merchant', 'caste:laborer']));
    expect(mandrill(3076)?.Overlays?.map(item => item.Id)).toContain('caste:mechwarrior');
    expect(mandrill(3077)).toBeDefined(); // Provisional carry-forward only.
  });

  it('provides the core Goliath Scorpion package and civilian castes from the core snapshot', () => {
    const scorpion = (year: number) => affiliation('homeworld-clan', year).Subaffiliations.find(item => item.Id === 'subaffiliation:clan-goliath-scorpion');
    expect(requireClan(scorpion(3075)).Experience).toEqual(requireClan(scorpion(3076)).Experience);
    expect(scorpion(3076)?.Experience).toEqual([
      { Stat: 'attribute:dexterity', Quantity: 50 }, { Stat: 'attribute:intelligence', Quantity: 50 },
      { Stat: 'attribute:willpower', Quantity: -50 }, { Stat: 'attribute:edge', Quantity: -50 },
      { Stat: 'trait:compulsion', Params: { trigger: 'Necrosia Addiction' }, Quantity: -50 },
      { Stat: 'trait:compulsion', Params: { trigger: 'Nostalgic' }, Quantity: -50 },
      { Stat: 'trait:fit', Quantity: 55 }, { Stat: 'trait:reputation', Quantity: -25 },
      { Or: [
        { Stat: 'trait:exceptional-attribute', Params: { attribute: 'attribute:intelligence' } },
        { Stat: 'trait:natural-aptitude', Params: { skill: 'skill:gunnery', subskill: { Choose: true } } },
        { Stat: 'trait:natural-aptitude', Params: { skill: 'skill:melee-weapons' } },
        { Stat: 'trait:natural-aptitude', Params: { skill: 'skill:interest', subskill: { Choose: true } } }
      ], Quantity: 100 },
      { Stat: 'skill:interest', Params: { subskill: 'Star League History' }, Quantity: 20 },
      { Stat: 'skill:melee-weapons', Quantity: 15 }, { Stat: 'skill:protocol', Params: { subskill: 'Goliath Scorpion' }, Quantity: 10 }
    ]);
    expect(scorpion(3076)?.Tags).toContain('affiliation:clan-goliath-scorpion');
    expect(scorpion(3076)?.Overlays?.map(item => item.Id)).toEqual(expect.arrayContaining(['caste:scientist', 'caste:technician', 'caste:merchant', 'caste:laborer']));
    expect(scorpion(3076)?.Overlays?.map(item => item.Id)).toContain('caste:mechwarrior');
    expect(scorpion(3077)).toBeDefined(); // Provisional carry-forward only.
  });

  it('provides the core Coyote package and civilian castes from the core snapshot', () => {
    const coyote = (year: number) => affiliation('homeworld-clan', year).Subaffiliations.find(item => item.Id === 'subaffiliation:clan-coyote');
    expect(requireClan(coyote(3075)).Experience).toEqual(requireClan(coyote(3076)).Experience);
    expect(coyote(3076)?.Experience).toEqual([
      { Stat: 'attribute:intelligence', Quantity: 100 }, { Stat: 'attribute:willpower', Quantity: -60 }, { Stat: 'attribute:edge', Quantity: 25 },
      { Stat: 'trait:equipped', Quantity: 25 }, { Stat: 'trait:reputation', Quantity: -60 },
      { Or: [{ Stat: 'trait:custom-vehicle' }, { Stat: 'trait:natural-aptitude', Params: { skill: 'skill:computers' } },
        { Stat: 'trait:natural-aptitude', Params: { skill: 'skill:technician', subskill: { Choose: true } } }, { Stat: 'trait:vehicle-level' }], Quantity: 10 },
      { Stat: 'skill:interest', Params: { subskill: 'Coyote Rituals' }, Quantity: 15 },
      { Stat: 'skill:protocol', Params: { subskill: 'Coyote' }, Quantity: 10 },
      { Stat: 'skill:survival', Params: { subskill: { Choose: true } }, Quantity: 10 }
    ]);
    expect(coyote(3076)?.Overlays?.map(item => item.Id)).toEqual(expect.arrayContaining(['caste:scientist', 'caste:technician', 'caste:merchant', 'caste:laborer']));
    expect(coyote(3076)?.Overlays?.map(item => item.Id)).toContain('caste:mechwarrior');
    expect(coyote(3077)).toBeDefined(); // Provisional carry-forward only.
  });
});

describe('Cloud Cobra and Ice Hellion', () => {
  it('provides the core Cloud Cobra package and civilian castes from the core snapshot', () => {
    const cobra = (year: number) => affiliation('homeworld-clan', year)?.Subaffiliations.find(item => item.Id === 'subaffiliation:clan-cloud-cobra');
    expect(cobra(3047)).toBeUndefined();
    expect(requireClan(cobra(3075)).Experience).toEqual(requireClan(cobra(3076)).Experience);
    expect(requireClan(cobra(3076)).Experience).toEqual([
      { Stat: 'attribute:intelligence', Quantity: 50 }, { Stat: 'attribute:willpower', Quantity: 50 },
      { Stat: 'trait:compulsion', Params: { trigger: 'Religious Faith' }, Quantity: -75 },
      { Stat: 'trait:equipped', Quantity: -25 }, { Stat: 'trait:patient', Quantity: 100 }, { Stat: 'trait:reputation', Quantity: -75 },
      { Stat: 'skill:interest', Params: { subskill: { Choose: 'Theology/{}' } }, Quantity: 20 },
      { Stat: 'skill:protocol', Params: { subskill: 'Cloud Cobra' }, Quantity: 20 },
      { Pick: { Count: 1, Options: [{ AnyOf: 'skill', Exclude: ['skill:interest', 'skill:protocol'] }] }, Quantity: 10 }
    ]);
    expect(requireClan(cobra(3076)).Tags).toContain('affiliation:clan-cloud-cobra');
    expect(requireClan(cobra(3076)).Overlays?.map(item => item.Id)).toEqual(expect.arrayContaining(['caste:scientist', 'caste:technician', 'caste:merchant', 'caste:laborer']));
    expect(requireClan(cobra(3076)).Overlays?.map(item => item.Id)).toContain('caste:mechwarrior');
    for (const year of [3048, 3052, 3053, 3062]) {
      expect(requireClan(cobra(year)).Experience).toEqual(requireClan(cobra(3076)).Experience);
      expect(requireClan(cobra(year)).Tags).toContain('affiliation:clan-cloud-cobra');
      expect(requireClan(cobra(year)).Overlays?.map(item => item.Id)).toEqual(expect.arrayContaining(['caste:mechwarrior', 'caste:merchant']));
    }
    expect(requireClan(cobra(3063)).Experience).toEqual(requireClan(cobra(3076)).Experience);
    expect(cobra(3077)).toBeDefined(); // Provisional carry-forward only.
  });

  it('provides the core Ice Hellion package and civilian castes from the core snapshot', () => {
    const hellion = (year: number) => affiliation('homeworld-clan', year)?.Subaffiliations.find(item => item.Id === 'subaffiliation:clan-ice-hellion');
    expect(hellion(3047)).toBeUndefined();
    expect(requireClan(hellion(3075)).Experience).toEqual(requireClan(hellion(3076)).Experience);
    expect(requireClan(hellion(3076)).Experience).toEqual([
      { Stat: 'attribute:dexterity', Quantity: 75 }, { Stat: 'attribute:reflexes', Quantity: 100 },
      { Stat: 'attribute:willpower', Quantity: 50 }, { Stat: 'attribute:charisma', Quantity: -75 },
      { Stat: 'trait:combat-sense', Quantity: 50 }, { Stat: 'trait:impatient', Quantity: -100 },
      { Stat: 'trait:reputation', Quantity: -95 },
      { Stat: 'skill:interest', Params: { subskill: 'Clan Remembrance' }, Quantity: 15 },
      { Stat: 'skill:martial-arts', Quantity: 10 }, { Stat: 'skill:negotiation', Quantity: 15 },
      { Stat: 'skill:protocol', Params: { subskill: 'Ice Hellion' }, Quantity: 10 },
      { Stat: 'skill:swimming', Quantity: 10 }, { Stat: 'skill:survival', Params: { subskill: 'Arctic' }, Quantity: 10 }
    ]);
    expect(requireClan(hellion(3076)).Overlays?.map(item => item.Id)).toEqual(expect.arrayContaining(['caste:scientist', 'caste:technician', 'caste:merchant', 'caste:laborer']));
    expect(requireClan(hellion(3076)).Overlays?.map(item => item.Id)).toContain('caste:mechwarrior');
    for (const year of [3048, 3052, 3053, 3062]) {
      expect(requireClan(hellion(year)).Experience).toEqual(requireClan(hellion(3076)).Experience);
      expect(requireClan(hellion(year)).Overlays?.map(item => item.Id)).toContain('caste:mechwarrior');
    }
    expect(requireClan(hellion(3063)).Experience).toEqual(requireClan(hellion(3076)).Experience);
    expect(hellion(3077)).toBeDefined(); // Provisional carry-forward, not an asserted historical transition.
  });

  it('offers the distinct early and late invasion Steel Viper packages under Invading Clan', () => {
    const viper = (year: number) => rules.affiliations(rules.year(year)!).find(item => item.Id === 'affiliation:invading-clan')?.Subaffiliations.find(item => item.Id === 'subaffiliation:clan-steel-viper-invading');
    expect(viper(3047)).toBeUndefined();
    const early = [
      { Stat: 'attribute:intelligence', Quantity: 75 }, { Stat: 'attribute:willpower', Quantity: 100 }, { Stat: 'attribute:charisma', Quantity: -50 },
      { Stat: 'trait:compulsion', Params: { trigger: 'Clan Honor' }, Quantity: -100 }, { Stat: 'trait:compulsion', Params: { trigger: 'Hate Jade Falcon' }, Quantity: -100 },
      { Stat: 'trait:connections', Quantity: 80 }, { Stat: 'skill:negotiation', Quantity: 10 },
      { Stat: 'skill:protocol', Params: { subskill: 'Steel Viper' }, Quantity: 15 }, { Stat: 'skill:survival', Params: { subskill: { Choose: true } }, Quantity: 20 }
    ];
    for (const year of [3048, 3052]) expect(viper(year)?.Experience).toEqual(early);
    for (const year of [3053, 3062]) {
      expect(viper(year)?.Experience).toEqual([
        ...early.slice(0, 4), { Stat: 'trait:compulsion', Params: { trigger: 'Hate Jade Falcon' }, Quantity: -150 },
        { Stat: 'trait:connections', Quantity: 80 }, { Stat: 'trait:equipped', Quantity: 50 }, ...early.slice(6)
      ]);
      expect(viper(year)?.Overlays?.map(item => item.Id)).toContain('caste:mechwarrior');
    }
    expect(viper(3063)).toBeUndefined();
    expect(affiliation('homeworld-clan', 3062).Subaffiliations.some(item => item.Id === 'subaffiliation:clan-steel-viper')).toBe(false);
  });
});

describe('late invasion', () => {
  it('uses the late-invasion Ghost Bear package only in its stated 3053–3062 window', () => {
    const ghost = (year: number) => rules.affiliations(rules.year(year)!).find(item => item.Id === 'affiliation:invading-clan')?.Subaffiliations.find(item => item.Id === 'subaffiliation:clan-ghost-bear');
    expect(ghost(3047)).toBeUndefined();
    const early = [
      { Stat: 'attribute:strength', Quantity: 25 }, { Stat: 'attribute:body', Quantity: 25 },
      { Stat: 'trait:compulsion', Params: { trigger: "Hate Hell's Horses" }, Quantity: -100 },
      { Stat: 'trait:exceptional-attribute', Params: { attribute: 'attribute:strength' }, Quantity: 50 },
      { Stat: 'trait:patient', Quantity: 80 }, { Stat: 'trait:slow-learner', Quantity: -50 },
      { Stat: 'skill:art', Params: { subskill: { Choose: true } }, Quantity: 10 },
      { Stat: 'skill:protocol', Params: { subskill: 'Ghost Bear' }, Quantity: 10 }
    ];
    for (const year of [3048, 3052]) {
      expect(requireClan(ghost(year)).Experience).toEqual(early);
      expect(requireClan(ghost(year)).Tags).toContain('affiliation:clan-ghost-bear');
      expect(requireClan(ghost(year)).Overlays?.map(item => item.Id)).toEqual(expect.arrayContaining(['caste:mechwarrior', 'caste:merchant']));
      expect(requireClan(ghost(year)).Citation?.Book).toBe('book:era-report-3052');
    }
    expect(requireClan(ghost(3053)).Experience).toEqual([
      { Stat: 'attribute:strength', Quantity: 25 }, { Stat: 'attribute:body', Quantity: 25 },
      { Stat: 'trait:compulsion', Params: { trigger: "Hate Hell's Horses" }, Quantity: -50 },
      { Stat: 'trait:compulsion', Params: { trigger: 'Hate Mercenaries' }, Quantity: -50 },
      { Stat: 'trait:equipped', Quantity: 20 }, { Stat: 'trait:exceptional-attribute', Params: { attribute: 'attribute:strength' }, Quantity: 50 },
      { Stat: 'trait:patient', Quantity: 40 }, { Stat: 'trait:slow-learner', Quantity: -50 }, { Stat: 'trait:wealth', Quantity: 15 },
      { Stat: 'skill:art', Params: { subskill: { Choose: true } }, Quantity: 10 },
      { Stat: 'skill:protocol', Params: { subskill: 'Ghost Bear' }, Quantity: 10 },
      { Stat: 'skill:streetwise', Params: { subskill: 'Rasalhague' }, Quantity: 5 }
    ]);
    expect(requireClan(ghost(3062)).Overlays?.map(item => item.Id)).toContain('caste:elemental');
    expect(requireClan(ghost(3063)).Experience).toEqual(requireClan(ghost(3076)).Experience);
    expect(requireClan(ghost(3076)).Experience).toContainEqual({ Stat: 'trait:slow-learner', Quantity: -50 });
    expect(ghost(3081)).toBeUndefined();
  });

  it('uses the late-invasion Star Adder package only for 3053–3062', () => {
    const adder = (year: number) => rules.affiliations(rules.year(year)!).find(item => item.Id === 'affiliation:homeworld-clan')?.Subaffiliations.find(item => item.Id === 'subaffiliation:clan-star-adder');
    expect(adder(3047)).toBeUndefined();
    const early = [
      { Stat: 'attribute:intelligence', Quantity: 50 }, { Stat: 'attribute:willpower', Quantity: 50 }, { Stat: 'attribute:charisma', Quantity: -50 },
      { Stat: 'trait:combat-sense', Quantity: 50 }, { Stat: 'trait:compulsion', Params: { trigger: 'Clan Honor' }, Quantity: -100 },
      { Stat: 'trait:equipped', Quantity: 25 }, { Stat: 'trait:reputation', Quantity: 20 },
      { Stat: 'skill:leadership', Quantity: 10 }, { Stat: 'skill:perception', Quantity: 10 }, { Stat: 'skill:protocol', Params: { subskill: 'Star Adder' }, Quantity: 10 }
    ];
    for (const year of [3048, 3052]) {
      expect(requireClan(adder(year)).Experience).toEqual(early);
      expect(requireClan(adder(year)).Overlays?.map(item => item.Id)).toEqual(expect.arrayContaining(['caste:mechwarrior', 'caste:merchant']));
      expect(requireClan(adder(year)).Citation?.Book).toBe('book:era-report-3052');
    }
    expect(requireClan(adder(3053)).Experience).toEqual([
      { Stat: 'attribute:intelligence', Quantity: 50 }, { Stat: 'attribute:willpower', Quantity: 75 }, { Stat: 'attribute:charisma', Quantity: -70 },
      { Stat: 'trait:combat-sense', Quantity: 50 }, { Stat: 'trait:compulsion', Params: { trigger: 'Adder Arrogance' }, Quantity: -50 },
      { Stat: 'trait:compulsion', Params: { trigger: 'Clan Honor' }, Quantity: -50 }, { Stat: 'trait:equipped', Quantity: 15 },
      { Stat: 'trait:reputation', Quantity: 25 }, { Stat: 'skill:leadership', Quantity: 10 }, { Stat: 'skill:perception', Quantity: 10 },
      { Stat: 'skill:protocol', Params: { subskill: 'Star Adder' }, Quantity: 10 }
    ]);
    expect(requireClan(adder(3062)).Overlays?.map(item => item.Id)).toContain('caste:aerospace');
    expect(requireClan(adder(3063)).Experience).toEqual(requireClan(adder(3076)).Experience);
    expect(requireClan(adder(3076)).Experience).toEqual([
      { Stat: 'attribute:intelligence', Quantity: 50 }, { Stat: 'attribute:willpower', Quantity: 75 }, { Stat: 'attribute:charisma', Quantity: -70 },
      { Stat: 'trait:combat-sense', Quantity: 50 }, { Stat: 'trait:compulsion', Params: { trigger: 'Clan Honor' }, Quantity: -50 },
      { Stat: 'trait:equipped', Quantity: 25 }, { Stat: 'trait:reputation', Quantity: 25 },
      { Or: [{ Stat: 'trait:compulsion', Params: { trigger: 'Adder Arrogance' } }, { Stat: 'trait:compulsion', Params: { trigger: 'Burrock Forever' } }], Quantity: -60 },
      { Stat: 'skill:leadership', Quantity: 10 }, { Stat: 'skill:perception', Quantity: 10 }, { Stat: 'skill:protocol', Params: { subskill: 'Star Adder' }, Quantity: 10 }
    ]);
    expect(requireClan(adder(3076)).Overlays?.map(item => item.Id)).toContain('caste:merchant');
    expect(requireClan(adder(3077)).Experience).toEqual(requireClan(adder(3076)).Experience);
  });
});

describe('Steel Viper and Clan availability', () => {
  it('uses the full core Steel Viper package from the core snapshot', () => {
    const viper = (year: number) => affiliation('homeworld-clan', year).Subaffiliations.find(item => item.Id === 'subaffiliation:clan-steel-viper');
    expect(requireClan(viper(3075)).Experience).toEqual(requireClan(viper(3076)).Experience);
    expect(viper(3076)?.Experience).toEqual([
      { Stat: 'attribute:intelligence', Quantity: 75 }, { Stat: 'attribute:willpower', Quantity: 100 }, { Stat: 'attribute:charisma', Quantity: -50 },
      { Stat: 'trait:compulsion', Params: { trigger: 'Clan Honor' }, Quantity: -100 },
      { Stat: 'trait:compulsion', Params: { trigger: 'Hate Jade Falcon' }, Quantity: -100 },
      { Stat: 'trait:compulsion', Params: { trigger: 'Hate Snow Raven' }, Quantity: -50 },
      { Stat: 'trait:connections', Quantity: 50 }, { Stat: 'trait:equipped', Quantity: 50 }, { Stat: 'trait:reputation', Quantity: 50 },
      { Stat: 'skill:negotiation', Quantity: 15 }, { Stat: 'skill:protocol', Params: { subskill: 'Steel Viper' }, Quantity: 15 },
      { Stat: 'skill:survival', Params: { subskill: { Choose: true } }, Quantity: 20 }
    ]);
    expect(viper(3076)?.Overlays?.map(item => item.Id)).toContain('caste:merchant');
    expect(viper(3077)?.Experience).toEqual(viper(3076)?.Experience);
  });

  it('offers the matching invasion-era Burrock package through 3059', () => {
    const burrock = (year: number) => rules.affiliations(rules.year(year)!).find(item => item.Id === 'affiliation:homeworld-clan')?.Subaffiliations.find(item => item.Id === 'subaffiliation:clan-burrock');
    const expected = [
      { Stat: 'attribute:intelligence', Quantity: 75 }, { Stat: 'attribute:willpower', Quantity: -65 },
      { Stat: 'trait:compulsion', Params: { trigger: 'Clan Honor' }, Quantity: 50 }, { Stat: 'trait:connections', Quantity: 50 },
      { Stat: 'trait:equipped', Quantity: 25 }, { Stat: 'trait:reputation', Quantity: -100 },
      { Stat: 'skill:negotiation', Quantity: 10 }, { Stat: 'skill:perception', Quantity: 10 },
      { Stat: 'skill:protocol', Params: { subskill: 'Burrock' }, Quantity: 10 }, { Stat: 'skill:streetwise', Params: { subskill: 'Clan' }, Quantity: 10 }
    ];
    expect(burrock(3047)).toBeUndefined();
    for (const year of [3048, 3052, 3053, 3059]) {
      expect(burrock(year)?.Experience).toEqual(expected);
      expect(burrock(year)?.Overlays?.map(item => item.Id)).toEqual(expect.arrayContaining(['caste:mechwarrior', 'caste:merchant']));
    }
    expect(burrock(3052)?.Citation?.Book).toBe('book:era-report-3052');
    expect(burrock(3053)?.Citation?.Book).toBe('book:era-report-3062');
    expect(burrock(3060)).toBeUndefined();
  });
});

describe('Inner Sphere revisions', () => {
  it.each([3104, 3105, 3106, 3107])('offers non-enclave Elstars by birth year %i (ER:3145 p. 189)', birthYear => {
    const choices = rules.affiliations(rules.year(birthYear)!, { birthYear, campaignYear: 3135 });
    const variants = choices.flatMap(a => a.Subaffiliations.filter(s => s.Label.endsWith(' — Elstar')));
    expect(variants.map(s => s.Label).sort()).toEqual(birthYear > 3105 ?
      ['Ghost Bear Clansman — Elstar', 'Jade Falcon — Elstar', 'Wolf — Elstar'] : []);
    for (const variant of variants) {
      expect(variant.Tags).not.toContain('origin:republic-enclave');
      expect(variant.Cost).toBe(choices.find(a => a.Id === variant.Parent)!.Cost + 100);
      for (const xp of [0, 200]) {
        const totals = new XpLedger(rules.catalog).add({ Stat: 'trait:trueborn' }, xp).totals;
        expect(evaluate(variant.Prereq!, { registry: rules.tags, tags: [], known: 'all', stats: { catalog: rules.catalog, totals } })).toBe(xp === 200);
      }
    }
  });

  // ER:3145 pp. 184, 188: Republic enclave warriors take their Clan package instead of Republic regions.
  it.each([33, 34, 35, 36])('offers Republic enclave warriors only at birth in the younger Clan profile at age %i', age => {
    const birthYear = 3135 - age;
    const origins = (entry: number) => rules.affiliations(rules.year(entry)!, { birthYear, campaignYear: 3135 })
      .find(a => a.Id === 'affiliation:invading-clan')!.Subaffiliations;
    const enclave = (s: Subaffiliation) => s.Tags?.includes('origin:republic-enclave');
    expect(origins(birthYear + 1).some(enclave)).toBe(false);
    const choices = origins(birthYear);
    const warriors = choices.filter(enclave);
    expect(warriors.length > 0).toBe(age < 35);
    for (const choice of warriors) {
      const base = choices.find(s => choice.Tags?.includes(s.Id))!;
      expect(choice.Cost).toBe(175);
      expect(choice.Overlays).toEqual(base.Overlays?.filter(o => rules.tags.closure(o.Id).has('caste:warrior')));
      expect(choice.Overlays?.length).toBeGreaterThan(0);
      expect(choice.Experience).toEqual([...base.Experience,
        { Stat: 'attribute:willpower', Quantity: 100 }, { Stat: 'attribute:charisma', Quantity: -50 },
        { Stat: 'trait:citizenship', Quantity: -50 }, { Stat: 'trait:equipped', Quantity: 100 },
        { Stat: 'trait:reputation', Quantity: -100 },
        { Stat: 'skill:protocol', Params: { subskill: 'Republic' }, Quantity: 10 },
        { Stat: 'skill:streetwise', Params: { subskill: 'Republic' }, Quantity: 15 }
      ]);
    }
  });

  // ER:3145 p. 188: Sea Fox alone can hold Property or Extra Income, up to Rank.
  it.each([33, 34, 35, 36])('checks Dark Age Clan holdings at age %i through the selected package', age => {
    const birthYear = 3135 - age;
    const clan = rules.affiliations(rules.year(birthYear)!, { birthYear, campaignYear: 3135 })
      .find(a => a.Id === 'affiliation:invading-clan')!;
    const fox = clan.Subaffiliations.find(s => s.Id === 'subaffiliation:clan-sea-fox');
    expect(!!fox).toBe(age < 35);
    if (!fox) {
      expect(clan.Prereq).toBeUndefined();
      return;
    }
    const horses = clan.Subaffiliations.find(s => s.Label === "Hell's Horses")!;
    for (const Stat of ['trait:property', 'trait:extra-income'] as const) {
      for (const [rank, level] of [[0, 0], [0, 1], [2, 1], [2, 2], [2, 3], [15, 10]]) {
        const totals = new XpLedger(rules.catalog).add({ Stat: 'trait:rank' }, rank * 100).add({ Stat }, level * 100).totals;
        const allowed = (origin: Subaffiliation) => [clan.Prereq, origin.Prereq].every(req => !req || evaluate(req, {
          registry: rules.tags, tags: [clan.Id, origin.Id, ...(origin.Tags ?? [])], known: 'all', stats: { catalog: rules.catalog, totals }
        }));
        expect(allowed(fox)).toBe(level <= rank);
        expect(allowed(horses)).toBe(level === 0);
      }
    }
  });

  it('selects the Inner Sphere Clan Hell’s Horses package by Dark Age campaign age', () => {
    const clan = (birth: number, campaign: number) => rules.affiliations(rules.year(birth)!, { birthYear: birth, campaignYear: campaign }).find(item => item.Id === 'affiliation:invading-clan')!;
    const young = clan(3101, 3135);
    const older = clan(3100, 3135);
    const horses = (parent: typeof young) => parent.Subaffiliations.find(item => item.Id === 'subaffiliation:clan-hells-horses')!;
    expect(young.Cost).toBe(150);
    expect(older.Cost).toBe(75);
    expect(horses(young).Experience).toEqual([
      { Stat: 'attribute:strength', Quantity: 75 }, { Stat: 'attribute:body', Quantity: 75 }, { Stat: 'attribute:willpower', Quantity: -50 },
      { Stat: 'trait:introvert', Quantity: -50 }, { Stat: 'trait:reputation', Quantity: -100 },
      { Stat: 'skill:interest', Params: { subskill: { Choose: true } }, Quantity: 10 },
      { Or: ['German', 'Swedish'].map(subskill => ({ Stat: 'skill:language', Params: { subskill } })), Quantity: 10 },
      { Stat: 'skill:martial-arts', Quantity: 5 }, { Stat: 'skill:melee-weapons', Quantity: 10 },
      { Stat: 'skill:navigation', Params: { subskill: 'ground' }, Quantity: 15 },
      { Stat: 'skill:protocol', Params: { subskill: "Hell's Horses" }, Quantity: 15 },
      { Stat: 'skill:small-arms', Quantity: 10 }, { Stat: 'skill:survival', Params: { subskill: { Choose: true } }, Quantity: 15 },
      { Stat: 'skill:technician', Params: { subskill: 'mechanical' }, Quantity: 10 }
    ]);
    expect(horses(young).Overlays?.map(item => item.Id)).toContain('caste:aerospace');
    expect(horses(young).Overlays?.find(item => item.Id === 'caste:elemental-advanced')?.Experience).toContainEqual({ Stat: 'attribute:strength', Quantity: 175 });
    expect(horses(older).Experience).toContainEqual({ Stat: 'trait:compulsion', Params: { trigger: 'Hate Clan Wolf' }, Quantity: -25 });
    expect(horses(older).Experience).not.toContainEqual({ Stat: 'trait:compulsion', Params: { trigger: 'Hate Ghost Bears' }, Quantity: -25 });
    const fox = young.Subaffiliations.find(item => item.Id === 'subaffiliation:clan-sea-fox')!;
    expect(fox.Tags).toContain('affiliation:clan-sea-fox');
    expect(fox.Overlays?.map(item => item.Id)).not.toContain('caste:elemental-advanced');
    expect(fox.Experience).toContainEqual({ Stat: 'skill:zero-g-operations', Quantity: 20 });
    expect(young.Subaffiliations.some(item => item.Id === 'subaffiliation:clan-diamond-shark')).toBe(false);
    expect(older.Subaffiliations.some(item => item.Id === 'subaffiliation:clan-snow-raven')).toBe(false);
    const oldJade = older.Subaffiliations.find(item => item.Id === 'subaffiliation:clan-jade-falcon')!;
    expect(oldJade.Experience).toContainEqual({ Stat: 'trait:compulsion', Params: { trigger: 'Hate Homeworld Clans' }, Quantity: -25 });
    // Era Report: 3145 p. 188, under age 35.
    const jade = young.Subaffiliations.find(item => item.Id === oldJade.Id)!;
    expect(jade.SecondaryLanguages).toEqual([{ Language: { Stat: 'skill:language', Params: { subskill: 'German' } } }]);
    expect(jade.Experience).toEqual([
      { Stat: 'attribute:reflexes', Quantity: 50 }, { Stat: 'attribute:willpower', Quantity: 100 },
      { Stat: 'attribute:charisma', Quantity: -50 },
      { Stat: 'trait:compulsion', Params: { trigger: 'Falcon Pride' }, Quantity: -100 },
      { Stat: 'trait:compulsion', Params: { trigger: 'Hate Clan Wolf' }, Quantity: -50 },
      { Stat: 'trait:reputation', Quantity: 100 }, { Stat: 'skill:acting', Quantity: 10 },
      { Stat: 'skill:interest', Params: { subskill: 'Clan Remembrance' }, Quantity: 5 },
      { Stat: 'skill:martial-arts', Quantity: 15 }, { Stat: 'skill:melee-weapons', Quantity: 10 },
      { Stat: 'skill:negotiation', Quantity: 10 }, { Stat: 'skill:protocol', Params: { subskill: 'Jade Falcon' }, Quantity: 15 },
      { Stat: 'skill:survival', Params: { subskill: { Choose: true } }, Quantity: 10 }
    ]);
    const wolf = young.Subaffiliations.find(item => item.Id === 'subaffiliation:clan-wolf')!;
    expect(wolf.Experience).toContainEqual({ Pick: { Count: 2, Options: [
      { Stat: 'skill:language', Params: { subskill: { Choose: ['German', 'Swedish'] } } },
      { Stat: 'skill:perception' }, { Stat: 'skill:strategy' },
      { Stat: 'skill:survival', Params: { subskill: { Choose: true } } },
      { Stat: 'skill:tactics', Params: { subskill: { Choose: true } } }
    ] }, Quantity: 15 });
  });
});

describe('naval caste and age profiles', () => {
  it('uses the explicitly stated 3080/3081 Hell’s Horses replacement boundary', () => {
    const horse = (year: number) => affiliation('invading-clan', year).Subaffiliations.find(item => item.Id === 'subaffiliation:clan-hells-horses')!;
    expect(horse(3080).Experience).toContainEqual({ Stat: 'trait:compulsion', Params: { trigger: 'Hate Ghost Bears' }, Quantity: -25 });
    expect(horse(3081).Experience).toContainEqual({ Stat: 'trait:compulsion', Params: { trigger: 'Hate Clan Wolf' }, Quantity: -25 });
  });

  it('limits the Sea Fox naval exception to 3100–3135 and 300 qualifying XP at completion', () => {
    const naval = (campaign: number) => rules.affiliations(rules.year(campaign - 25)!, {
      birthYear: campaign - 25, campaignYear: campaign
    }).find(a => a.Id === 'affiliation:invading-clan')!.Subaffiliations
      .find(s => s.Id === 'subaffiliation:clan-sea-fox')?.Overlays?.find(o => o.Id === 'caste:aerospace-naval');
    expect(naval(3099)).toBeUndefined();
    expect(naval(3100)).toBeDefined();
    expect(naval(3136)).toBeUndefined();
    expect(naval(3145)).toBeUndefined();
    const option = naval(3135)!;
    const raven = affiliation('homeworld-clan', 3052).Subaffiliations.find(s => s.Id === 'subaffiliation:clan-snow-raven-homeworld')!;
    expect(option.Experience).toEqual(raven.Overlays!.find(o => o.Id === 'caste:aerospace-naval')!.Experience);
    const context = { registry: rules.tags, tags: [], known: 'all' as const };
    const check = (ledger: XpLedger) => evaluate(option.Prereq!, { ...context, stats: { catalog: rules.catalog, totals: ledger.totals } });
    expect(evaluate(option.Prereq!, context)).toBeUndefined();
    const pilot = () => new XpLedger(rules.catalog).add({ Stat: 'trait:phenotype', Params: { phenotype: 'aerospace' } }, 0);
    const partial = pilot().add({ Stat: 'trait:connections' }, 100).add({ Stat: 'trait:rank' }, 100)
      .add({ Stat: 'trait:property' }, 99).add({ Stat: 'trait:title' }, 300);
    expect(check(partial)).toBe(false);
    expect(check(partial.add({ Stat: 'trait:property' }, 1))).toBe(true);
    expect(check(pilot().add({ Stat: 'trait:bloodname' }, 300))).toBe(true);
    expect(check(new XpLedger(rules.catalog).add({ Stat: 'trait:rank' }, 300))).toBe(false);
  });

  it('only applies the age profile within the Dark Age campaign window', () => {
    const cost = (birth: number, campaign: number, choice: number) => rules.affiliations(rules.year(choice)!, { birthYear: birth, campaignYear: campaign }).find(item => item.Id === 'affiliation:invading-clan')!.Cost;
    expect(cost(3067, 3099, 3085)).toBe(75);
    expect(cost(3067, 3100, 3085)).toBe(150);
    expect(cost(3067, 3101, 3085)).toBe(150);
    expect(cost(3111, 3145, 3111)).toBe(150);
    expect(cost(3110, 3145, 3110)).toBe(75);
    expect(cost(3111, 3146, 3111)).toBe(75);
  });
});

describe('core Clan parents', () => {
  it('provides the core Clan parent packages and source-backed Blood Spirit and Horses', () => {
    const invading = affiliation('invading-clan', 3076);
    const homeworld = affiliation('homeworld-clan', 3076);
    expect(invading.Cost).toBe(75);
    expect(homeworld.Cost).toBe(50);
    expect(invading.Experience).toContainEqual({ Stat: 'trait:compulsion', Params: { trigger: 'Arrogance' }, Quantity: -50 });
    expect(homeworld.Experience).toContainEqual({ Stat: 'trait:compulsion', Params: { trigger: 'Hate Invading Clans' }, Quantity: -100 });
    const horses = invading.Subaffiliations.find(s => s.Id === 'subaffiliation:clan-hells-horses')!;
    const blood = homeworld.Subaffiliations.find(s => s.Id === 'subaffiliation:clan-blood-spirit')!;
    expect(horses.Tags).toContain('affiliation:clan-hells-horses');
    expect(horses.Overlays?.map(item => item.Id)).toEqual(expect.arrayContaining(['caste:merchant', 'caste:mechwarrior']));
    expect(horses.Overlays?.map(item => item.Id)).not.toContain('caste:mystic');
    expect(blood.Tags).toContain('affiliation:clan-blood-spirit');
    expect(horses.Experience).toContainEqual({ Stat: 'skill:navigation', Params: { subskill: 'ground' }, Quantity: 15 });
    expect(blood.Experience).toContainEqual({ Stat: 'trait:exceptional-attribute', Params: { attribute: 'attribute:willpower' }, Quantity: 200 });
    const ghost = invading.Subaffiliations.find(s => s.Id === 'subaffiliation:clan-ghost-bear')!;
    const raven = invading.Subaffiliations.find(s => s.Id === 'subaffiliation:clan-snow-raven')!;
    expect(ghost.Tags).toContain('affiliation:clan-ghost-bear');
    expect(ghost.Experience).toContainEqual({ Stat: 'trait:slow-learner', Quantity: -50 });
    expect(raven.Tags).toContain('affiliation:clan-snow-raven');
    expect(raven.Experience).toContainEqual({ Stat: 'skill:zero-g-operations', Quantity: 10 });
    const diamond = invading.Subaffiliations.find(s => s.Id === 'subaffiliation:clan-diamond-shark')!;
    expect(diamond.Tags).toContain('affiliation:clan-diamond-shark');
    expect(diamond.Experience).toContainEqual({ Stat: 'trait:wealth', Quantity: 30 });
    const jade = invading.Subaffiliations.find(s => s.Id === 'subaffiliation:clan-jade-falcon')!;
    expect(jade.Experience).toContainEqual({ Stat: 'trait:reputation', Quantity: 100 });
    expect(jade.Experience).toContainEqual({ Stat: 'skill:survival', Params: { subskill: 'Forests' }, Quantity: 10 });
    const wolf = invading.Subaffiliations.find(s => s.Id === 'subaffiliation:clan-wolf')!;
    expect(wolf.Experience).toContainEqual({ Pick: { Count: 2, Options: [
      { Stat: 'skill:interest', Params: { subskill: { Choose: true } } }, { Stat: 'skill:leadership' },
      { Stat: 'skill:negotiation' }, { Stat: 'skill:perception' }, { Stat: 'skill:strategy' }
    ] }, Quantity: 10 });
    const nova = invading.Subaffiliations.find(s => s.Id === 'subaffiliation:clan-nova-cat')!;
    expect(nova.Experience).toContainEqual({ Stat: 'trait:sixth-sense', Quantity: 100 });
    expect(nova.Experience).toContainEqual({ Stat: 'skill:interest', Params: { subskill: 'Nova Cat Vision Quest' }, Quantity: 10 });
    const context = (campaign: number) => ({ registry: rules.tags, tags: [], known: 'all' as const, years: { campaign } });
    expect(evaluate(nova.Prereq!, context(3100))).toBe(true);
    expect(evaluate(nova.Prereq!, context(3101))).toBe(false);
    expect(evaluate(nova.Prereq!, { registry: rules.tags, tags: [], known: 'all' })).toBeUndefined();
    const viper = homeworld.Subaffiliations.find(s => s.Id === 'subaffiliation:clan-steel-viper')!;
    expect(viper.Experience).toContainEqual({ Stat: 'skill:negotiation', Quantity: 15 });
    expect(viper.Experience).toContainEqual({ Stat: 'trait:compulsion', Params: { trigger: 'Hate Jade Falcon' }, Quantity: -100 });
    const adder = homeworld.Subaffiliations.find(s => s.Id === 'subaffiliation:clan-star-adder')!;
    expect(adder.Experience).toContainEqual({ Or: [
      { Stat: 'trait:compulsion', Params: { trigger: 'Adder Arrogance' } },
      { Stat: 'trait:compulsion', Params: { trigger: 'Burrock Forever' } }
    ], Quantity: -60 });
  });

  // FM:3085 p. 235 and the post-Jihad period in Role-Playing Rules.
  it.each([3080, 3081, 3082, 3085])('applies the Nova Cat package in %i', year => {
    const clan = affiliation('invading-clan', year);
    expect(clan.Label).toBe(year > 3080 ? 'Inner Sphere Clans' : 'Invading Clan');
    const nova = clan.Subaffiliations.find(s => s.Label === 'Nova Cat')!;
    expect(nova.Experience).toContainEqual({ Stat: 'attribute:edge', Quantity: year > 3080 ? 125 : 120 });
    expect(nova.Experience).toContainEqual({ Stat: 'trait:sixth-sense', Quantity: 100 });
    expect(nova.Experience).toContainEqual({ Stat: 'skill:interest', Params: { subskill: 'Nova Cat Vision Quest' }, Quantity: 10 });
    expect(nova.Experience).toContainEqual({ Stat: 'skill:language', Params: { subskill: 'Japanese' }, Quantity: year > 3080 ? 15 : 5 });
  });

  // ER:3062 p. 154, FM:3085 p. 235, ER:3145 p. 188: Wolf (in-Exile) starts in 3057, uses FM:3085 from 3081, and transfers to Lyran origins in 3101.
  it('models Wolf (in-Exile) across 3056–3145 boundaries', () => {
    const exile = (year: number) => affiliation('invading-clan', year).Subaffiliations.find(s => s.Id === 'subaffiliation:clan-wolf-in-exile');
    expect(exile(3056)).toBeUndefined();
    expect(exile(3057)?.Label).toBe('Wolf (in-Exile)');
    expect(exile(3057)?.Experience).toContainEqual({ Stat: 'trait:compulsion', Params: { trigger: 'Wolf Pride' }, Quantity: -50 });
    expect(exile(3080)?.Experience).toContainEqual({ Stat: 'trait:compulsion', Params: { trigger: 'Wolf Pride' }, Quantity: -50 });
    const fm3085 = exile(3081)!;
    expect(fm3085.Experience).toEqual([
      { Stat: 'trait:equipped', Quantity: 100 },
      { Stat: 'attribute:intelligence', Quantity: 25 },
      { Stat: 'attribute:willpower', Quantity: 25 },
      { Stat: 'attribute:edge', Quantity: -75 },
      { Stat: 'trait:reputation', Quantity: 25 },
      { Stat: 'trait:enemy', Params: { identity: 'The Clans' }, Quantity: -100 },
      { Stat: 'skill:language', Params: { subskill: { Choose: ['German', 'Swedish'] } }, Quantity: 10 },
      { Stat: 'skill:negotiation', Quantity: 10 },
      { Stat: 'skill:perception', Quantity: 15 },
      { Stat: 'skill:protocol', Params: { subskill: 'Lyran' }, Quantity: 10 },
      { Stat: 'skill:protocol', Params: { subskill: 'Wolf' }, Quantity: 5 }
    ]);
    expect(exile(3100)).toBeDefined();
    for (const year of [3101, 3102, 3145]) expect(exile(year)).toBeUndefined();
  });

  // FM:3085 pp. 241: Homeworld Clans and Deep Periphery are unavailable for Inner Sphere campaigns after 3085.
  it('excludes Homeworld Clans and Deep Periphery in Inner Sphere campaigns after 3085', () => {
    const ids = (campaignYear: number, campaignTheater: 'inner-sphere' | 'outside-inner-sphere') =>
      rules.affiliations(rules.year(3076)!, { birthYear: campaignYear - 25, campaignYear, campaignTheater }).map(a => a.Id);
    expect(ids(3085, 'inner-sphere')).toContain('affiliation:homeworld-clan');
    expect(ids(3086, 'inner-sphere')).not.toContain('affiliation:homeworld-clan');
    expect(ids(3086, 'outside-inner-sphere')).toContain('affiliation:homeworld-clan');

    // Deep Periphery is currently modeled only at 3076; verify theater filter with an extended test world.
    const deepExtended = new Rules({
      ...bundledRules,
      affiliations: {
        ...bundledRules.affiliations,
        Affiliations: bundledRules.affiliations.Affiliations.map(a =>
          a.Id === 'affiliation:deep-periphery' ? { ...a, Timeline: [a.Timeline[0]] } : a),
      },
    });
    const deepIds = (campaignYear: number, campaignTheater: 'inner-sphere' | 'outside-inner-sphere') =>
      deepExtended.affiliations(deepExtended.year(campaignYear)!, { birthYear: campaignYear - 25, campaignYear, campaignTheater }).map(a => a.Id);
    expect(deepIds(3085, 'inner-sphere')).toContain('affiliation:deep-periphery');
    expect(deepIds(3086, 'inner-sphere')).not.toContain('affiliation:deep-periphery');
    expect(deepIds(3086, 'outside-inner-sphere')).toContain('affiliation:deep-periphery');
  });
});

describe('Blood Spirit and successors', () => {
  it('uses the 3053–3062 Blood Spirit package and keeps the intervening years unasserted', () => {
    const home = (year: number) => rules.affiliations(rules.year(year)!).find(item => item.Id === 'affiliation:homeworld-clan');
    const blood = home(3062)!.Subaffiliations.find(item => item.Id === 'subaffiliation:clan-blood-spirit')!;
    expect(blood.Experience).toEqual([
      { Stat: 'attribute:body', Quantity: 25 }, { Stat: 'attribute:willpower', Quantity: 100 }, { Stat: 'attribute:charisma', Quantity: -50 },
      { Stat: 'trait:combat-sense', Quantity: 50 }, { Stat: 'trait:compulsion', Params: { trigger: 'Blood Spirit Fanaticism' }, Quantity: -75 },
      { Stat: 'trait:compulsion', Params: { trigger: 'Hate Clan Burrock' }, Quantity: -25 }, { Stat: 'trait:compulsion', Params: { trigger: 'Hate Star Adder' }, Quantity: -50 },
      { Stat: 'trait:equipped', Quantity: -65 }, { Stat: 'trait:exceptional-attribute', Params: { attribute: 'attribute:willpower' }, Quantity: 150 },
      { Stat: 'trait:introvert', Quantity: -50 }, { Stat: 'skill:interest', Params: { subskill: 'Clan History' }, Quantity: 25 },
      { Stat: 'skill:martial-arts', Quantity: 15 }, { Stat: 'skill:small-arms', Quantity: 15 },
      { Stat: 'skill:protocol', Params: { subskill: 'Blood Spirit' }, Quantity: 10 }
    ]);
    expect(home(3053)!.Subaffiliations.find(item => item.Id === blood.Id)?.Experience).toEqual(blood.Experience);
    const early = [
      { Stat: 'attribute:body', Quantity: 25 }, { Stat: 'attribute:willpower', Quantity: 100 }, { Stat: 'attribute:charisma', Quantity: -50 },
      { Stat: 'trait:compulsion', Params: { trigger: 'Blood Spirit Fanaticism' }, Quantity: -50 }, { Stat: 'trait:equipped', Quantity: -65 },
      { Stat: 'trait:exceptional-attribute', Params: { attribute: 'attribute:willpower' }, Quantity: 100 }, { Stat: 'trait:introvert', Quantity: -50 },
      { Stat: 'skill:interest', Params: { subskill: 'Clan History' }, Quantity: 25 }, { Stat: 'skill:martial-arts', Quantity: 15 },
      { Stat: 'skill:small-arms', Quantity: 15 }, { Stat: 'skill:protocol', Params: { subskill: 'Blood Spirit' }, Quantity: 10 }
    ];
    expect(home(3047)).toBeUndefined();
    for (const year of [3048, 3052]) {
      const entry = home(year)!.Subaffiliations.find(item => item.Id === blood.Id)!;
      expect(entry.Experience).toEqual(early);
      expect(entry.Tags).toContain('affiliation:clan-blood-spirit');
      expect(entry.Overlays?.map(item => item.Id)).toEqual(expect.arrayContaining(['caste:mechwarrior', 'caste:merchant']));
    }
    expect(blood.Overlays?.map(item => item.Id)).toContain('caste:aerospace');
    const fallback = home(3063)!.Subaffiliations.find(item => item.Id === blood.Id)!;
    expect(fallback.Experience).not.toEqual(blood.Experience);
    expect(fallback.Experience).toEqual(home(3076)!.Subaffiliations.find(item => item.Id === blood.Id)!.Experience);
    expect(home(3076)!.Subaffiliations.some(item => item.Id === 'subaffiliation:clan-blood-spirit')).toBe(true);
  });

  it.each([2750, 3076, 3085, 3145])('keeps Swedenese distinct from Swedish in the %i Combine package', year => {
    const languages = affiliation('draconis-combine', year).SecondaryLanguages!;
    expect(languages.map(language => language.Params?.['subskill']).sort()).toEqual(['Arabic', 'English', 'Swedenese']);
  });

  it('uses source-backed Nova Cat district awards', () => {
    const nova = affiliation('draconis-combine', 3143).Subaffiliations.find(s => s.Id === 'subaffiliation:nova-cat-district')!;
    expect(nova.Experience).not.toContainEqual({ Stat: 'skill:interest', Params: { subskill: 'Clan Nova Cat' }, Quantity: 35 });
    expect(nova.Experience).toContainEqual({ Stat: 'skill:protocol', Params: { subskill: 'Nova Cat' }, Quantity: 35 });
    expect(nova.Overlays?.filter(o => o.Tags?.includes('caste:mystic'))).toHaveLength(4);
    const azami = affiliation('draconis-combine', 3145).Subaffiliations.find(s => s.Label === 'Azami')!;
    expect(azami.Experience).toContainEqual({ Stat: 'trait:wealth', Quantity: -25 });
    expect(nova.Citation?.Book).toBe('book:era-report-3145');
  });

  it('selects Federated Suns Dark Age packages at ages 49 and 50', () => {
    const suns = (birth: number, campaign: number) => rules.affiliations(rules.year(birth)!, { birthYear: birth, campaignYear: campaign }).find(a => a.Id === 'affiliation:federated-suns')!;
    const younger = suns(3086, 3135);
    const older = suns(3085, 3135);
    expect(younger.Experience).toEqual(older.Experience);
    expect(younger.Prereq).toEqual(older.Prereq);
    expect(older.Experience).toEqual(affiliation('federated-suns', 3085).Experience);
    const march = (a: typeof younger, id: string) => a.Subaffiliations.find(s => s.Id === `subaffiliation:${id}`)!.Experience;
    expect(march(younger, 'capellan-march')).toContainEqual({ Stat: 'trait:equipped', Quantity: 50 });
    expect(march(older, 'capellan-march')).toContainEqual({ Stat: 'trait:compulsion', Params: { trigger: 'Hatred of Taurian Concordat' }, Quantity: -50 });
    expect(march(younger, 'periphery-march')).toContainEqual({ Stat: 'attribute:edge', Quantity: 100 });
    expect(suns(3051, 3100).Experience).toEqual(affiliation('federated-suns', 3051).Experience);
    expect(suns(3052, 3101).Experience).toEqual(older.Experience);
    expect(suns(3096, 3145).Experience).toEqual(older.Experience);
  });
});

describe('Combine and Capellan profiles', () => {
  it('uses the Combine age cutoff on Dark Age p. 24 while dating districts by campaign', () => {
    const combine = (age: number, campaign: number) => rules.affiliations(rules.year(3076)!, {
      birthYear: campaign - age, campaignYear: campaign
    }).find(a => a.Id === 'affiliation:draconis-combine')!;
    expect(combine(49, 3125).Citation?.Book).toBe('book:era-report-3145');
    expect(combine(50, 3125).Citation).toMatchObject({ Book: 'book:field-manual-3085', Page: 233 });
    const districts = (campaign: number) => combine(70, campaign).Subaffiliations.map(s => s.Id);
    expect(districts(3134)).not.toContain('subaffiliation:dieron-district');
    expect(districts(3135)).toContain('subaffiliation:dieron-district');
    expect(districts(3143)).toContain('subaffiliation:nova-cat-district');
    expect(districts(3144)).not.toContain('subaffiliation:nova-cat-district');
  });

  it('uses the younger Combine package while respecting Nova Cat and Dieron campaign dates', () => {
    const combine = (campaign: number) => rules.affiliations(rules.year(3090)!, { birthYear: 3090, campaignYear: campaign }).find(a => a.Id === 'affiliation:draconis-combine')!;
    const has = (campaign: number, id: string) => combine(campaign).Subaffiliations.some(s => s.Id === `subaffiliation:${id}`);
    expect(combine(3134).Experience).toEqual(affiliation('draconis-combine', 3145).Experience);
    expect(has(3134, 'nova-cat-district')).toBe(true);
    expect(has(3134, 'dieron-district')).toBe(false);
    expect(has(3135, 'dieron-district')).toBe(true);
    const young = (campaign: number) => rules.affiliations(rules.year(campaign - 40)!, { birthYear: campaign - 40, campaignYear: campaign }).find(a => a.Id === 'affiliation:draconis-combine')!;
    expect(young(3143).Subaffiliations.some(s => s.Id === 'subaffiliation:nova-cat-district')).toBe(true);
    expect(young(3144).Subaffiliations.some(s => s.Id === 'subaffiliation:nova-cat-district')).toBe(false);
  });

  it('selects Capellan Dark Age packages by campaign age, not affiliation choice year', () => {
    const capellan = (birth: number, campaign: number, choice: number) => rules.affiliations(rules.year(choice)!, { birthYear: rules.year(birth)!, campaignYear: rules.year(campaign)! }).find(a => a.Id === 'affiliation:capellan-confederation')!;
    expect(capellan(3086, 3135, 3086).Cost).toBe(150);
    expect(capellan(3085, 3135, 3085).Cost).toBe(150);
    expect(capellan(3090, 3134, 3090).Subaffiliations.some(a => a.Id === 'subaffiliation:chesterton-commonality')).toBe(false);
    expect(capellan(3090, 3135, 3090).Subaffiliations.some(a => a.Id === 'subaffiliation:chesterton-commonality')).toBe(true);
    expect(capellan(3048, 3097, 3048).Cost).toBe(100);
  });

  it.each(['capellan-confederation', 'draconis-combine', 'federated-suns'])('retains the core %s parent in 3145', id => {
    const core = affiliation(id, 3076);
    const current = affiliation(id, 3145);
    expect(current.Cost).toBe(150);
    expect(current.Experience).toEqual(core.Experience);
    expect(current.SecondaryLanguages).toEqual(core.SecondaryLanguages);
    expect(current.FlexibleExperience).toEqual(core.FlexibleExperience);
  });

  it.each([3100, 3101, 3102, 3134, 3135, 3136])('uses the unmodified ER:3145 March rules below age 50 in %i', campaignYear => {
    const birthYear = campaignYear - 25;
    const march = rules.affiliations(rules.year(birthYear)!, { birthYear, campaignYear })
      .find(a => a.Id === 'affiliation:federated-suns')!.Subaffiliations.find(s => s.Label === (campaignYear < 3101 ? 'Outback' : 'Periphery March'))!;
    expect(march.Experience.some(a => 'Stat' in a && a.Stat === 'skill:small-arms' && a.Quantity === 10)).toBe(campaignYear >= 3101);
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
});

describe('historical commonalities', () => {
  it('offers St. Ives at the source-specific total costs through 3062', () => {
    const compact = (year: number) => affiliation('capellan-confederation', year).Subaffiliations.find(item => item.Id === 'subaffiliation:st-ives-compact');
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
    const victoria = (year: number) => affiliation('capellan-confederation', year).Subaffiliations.find(item => item.Id === 'subaffiliation:victoria-commonality');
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
      expect(affiliation('capellan-confederation', year).Cost).toBe(cost);
    });

  it('uses the core Capella and Liao awards in 3076', () => {
    const items = affiliation('capellan-confederation', 3076).Subaffiliations;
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

it('resolves the Lyran snapshot and Liao language union (core pp. 54–56)', () => {
  const lyran = affiliation('lyran-alliance', 3076);
  expect(lyran.Cost).toBe(150);
  expect(lyran.Experience).toContainEqual({ Or: [{ Stat: 'trait:combat-paralysis' }, { Stat: 'trait:glass-jaw' }], Quantity: -100 });
  expect(lyran.Subaffiliations.map(a => a.Label)).toEqual(['Alarion Province', 'Bolan Province', 'Coventry Province', 'Donegal Province', 'Skye Province']);
  expect(lyran.Subaffiliations[4].Experience).toContainEqual({ Stat: 'skill:protocol', Params: { subskill: 'Lyran' }, Quantity: -15 });
  expect(affiliation('lyran-alliance', 3075)?.Label).toBe('Lyran Commonwealth');
  expect(affiliation('lyran-alliance', 3077).Label).toBe('Lyran Alliance');
  const liao = affiliation('capellan-confederation', 3076).Subaffiliations.find(a => a.Id === 'subaffiliation:liao-commonality')!;
  expect(liao.Experience).toContainEqual({ Or: ['English', 'French', 'German', 'Hindi', 'Russian', 'Italian', 'Scots Gaelic', 'Swedish']
    .map(subskill => ({ Stat: 'skill:language', Params: { subskill } })), Quantity: 15 });
});

it('checks FedSuns 2750 INT prerequisite against Strategy or Tactics (A12)', () => {
  const fed2750 = affiliation('federated-suns', 2750);
  expect(fed2750.Prereq).toEqual({
    If: [{
      Or: [
        { Stat: 'trait:natural-aptitude', Params: { skill: 'skill:strategy' }, Op: '>', Level: 0 },
        { Stat: 'trait:natural-aptitude', Params: { skill: 'skill:tactics' }, Op: '>', Level: 0 },
      ],
    }],
    Then: [{ Stat: 'attribute:intelligence', Op: '>=', Level: 4 }],
  });
});

// ER:3052 and ER:3062, Federated Commonwealth: any language of the other parent.
it.each([3048, 3049, 3052, 3053, 3054, 3056])('includes primary and secondary cross-parent languages in %i', year => {
  for (const [parent, languages] of [
    ['davion', ['English', 'German', 'Italian', 'Scots Gaelic', 'Swedish']],
    ['lyran', ['English', 'French', 'German', 'Hindi', 'Russian']],
  ] as const) {
    const state = affiliation('federated-commonwealth-' + parent, year);
    expect(state.Subaffiliations[0].Experience).toContainEqual({
      Stat: 'skill:language',
      Params: { subskill: { Choose: [
        'Cantonese', 'English', 'French', 'German', 'Hindi', 'Italian', 'Mandarin Chinese',
        'Russian', 'Scots Gaelic', 'Swedish', 'Vietnamese',
      ] } },
      Quantity: 15,
    });
    expect(state.Experience).toContainEqual({
      Or: languages.map(subskill => ({ Stat: 'skill:language', Params: { subskill } })),
      Quantity: 10,
    });
  }
});

it('offers Federated Commonwealth (Davion) in 3048–3056 with Pro-Davion, Sarna March, and Tamar Pact (A15)', () => {
  expect(affiliation('federated-commonwealth-davion', 3047)).toBeUndefined();
  const early = affiliation('federated-commonwealth-davion', 3052);
  expect(early.Cost).toBe(150);
  expect(early.Experience).toContainEqual({ Stat: 'trait:compulsion', Params: { trigger: 'Pro-Davion' }, Quantity: -25 });
  expect(early.Subaffiliations.map(s => s.Id)).toEqual(['subaffiliation:sarna-march', 'subaffiliation:tamar-pact-fc']);

  const late = affiliation('federated-commonwealth-davion', 3053);
  expect(late.Cost).toBe(125);
  expect(late.Experience).toContainEqual({ Stat: 'trait:compulsion', Params: { trigger: 'Pro-Davion' }, Quantity: -50 });
  expect(late.Subaffiliations.map(s => s.Id)).toEqual(['subaffiliation:sarna-march']);

  expect(affiliation('federated-commonwealth-davion', 3057)).toBeUndefined();
});

it('offers Federated Commonwealth (Lyran) in 3048–3056 with Core Lyran awards, Pro-Steiner, Sarna March, and Tamar Pact (N04)', () => {
  expect(affiliation('federated-commonwealth-lyran', 3047)).toBeUndefined();
  const early = affiliation('federated-commonwealth-lyran', 3052);
  expect(early.Cost).toBe(150);
  expect(early.PrimaryLanguage).toEqual({ Stat: 'skill:language', Params: { subskill: 'German' } });
  expect(early.SecondaryLanguages).toEqual([
    { Stat: 'skill:language', Params: { subskill: 'English' } },
    { Stat: 'skill:language', Params: { subskill: 'Italian' } },
    { Stat: 'skill:language', Params: { subskill: 'Scots Gaelic' } },
    { Stat: 'skill:language', Params: { subskill: 'Swedish' } },
  ]);
  expect(early.Experience).toEqual(expect.arrayContaining([
    { Stat: 'attribute:willpower', Quantity: -50 },
    { Stat: 'attribute:edge', Quantity: -50 },
    { Stat: 'trait:equipped', Quantity: 100 },
    { Stat: 'trait:extra-income', Quantity: 50 },
    { Stat: 'trait:wealth', Quantity: 100 },
    { Stat: 'skill:negotiation', Quantity: 15 },
    { Stat: 'skill:appraisal', Quantity: 10 },
    { Stat: 'skill:protocol', Params: { subskill: 'Lyran' }, Quantity: 15 },
    { Stat: 'trait:compulsion', Params: { trigger: 'Pro-Steiner' }, Quantity: -25 },
    { Stat: 'skill:protocol', Params: { subskill: 'FedSuns' }, Quantity: 15 },
  ]));
  expect(early.Subaffiliations.map(s => s.Label)).toEqual(['Sarna March', 'Tamar Pact']);

  const late = affiliation('federated-commonwealth-lyran', 3053);
  expect(late.Cost).toBe(125);
  expect(late.Experience).toContainEqual({ Stat: 'trait:compulsion', Params: { trigger: 'Pro-Steiner' }, Quantity: -50 });
  expect(late.Experience).toContainEqual({ Stat: 'trait:wealth', Quantity: 100 });
  expect(late.Subaffiliations.map(s => s.Label)).toEqual(['Sarna March']);
  expect(late.Subaffiliations[0].Cost).toBe(150);

  const davionLate = affiliation('federated-commonwealth-davion', 3053);
  expect(davionLate.Subaffiliations.find(s => s.Id === 'subaffiliation:sarna-march')?.Cost).toBe(150);

  expect(affiliation('federated-commonwealth-lyran', 3057)).toBeUndefined();
});

it('resolves Capellan subaffiliation transitions across 3052 and 3057–3062 (A02)', () => {
  const capellan = (year: number) => affiliation('capellan-confederation', year).Subaffiliations;
  const find = (year: number, id: string) => capellan(year).find(s => s.Id === `subaffiliation:${id}`);

  expect(find(3052, 'capella-commonality')?.Experience).toContainEqual({ Stat: 'attribute:edge', Quantity: 50 });
  expect(find(3053, 'capella-commonality')?.Experience).toContainEqual({ Stat: 'attribute:edge', Quantity: 55 });

  expect(find(3052, 'liao-commonality')).toBeUndefined();
  expect(find(3057, 'liao-commonality')?.Experience).toContainEqual({ Stat: 'attribute:intelligence', Quantity: 50 });

  expect(find(3052, 'sian-commonality')?.Experience).toContainEqual({ Stat: 'attribute:willpower', Quantity: 100 });
  expect(find(3053, 'sian-commonality')?.Experience).toContainEqual({ Stat: 'attribute:willpower', Quantity: 85 });

  expect(find(3052, 'victoria-commonality')?.Experience).toContainEqual({ Stat: 'attribute:willpower', Quantity: 35 });
  expect(find(3062, 'victoria-commonality')?.Experience).toContainEqual({ Stat: 'attribute:willpower', Quantity: 35 });
});

it('grants both FedSuns and Lyran module-access tags to Federated Commonwealth in 3048–3056 (A15)', () => {
  expect(affiliation('federated-commonwealth-davion', 3052).Tags).toEqual(
    expect.arrayContaining(['affiliation:federated-suns', 'affiliation:lyran-alliance']),
  );
  expect(affiliation('federated-commonwealth-lyran', 3053).Tags).toEqual(
    expect.arrayContaining(['affiliation:federated-suns', 'affiliation:lyran-alliance']),
  );
});

it('grants FedSuns and Lyran module-access tags to St. Ives Compact in 3048–3062 (A07)', () => {
  const stIves = (year: number) => affiliation('capellan-confederation', year).Subaffiliations.find(s => s.Label === 'St. Ives Compact')!;
  expect(stIves(3052).Tags).toEqual(
    expect.arrayContaining(['affiliation:federated-suns', 'affiliation:lyran-alliance']),
  );
  expect(stIves(3062).Tags).toEqual(
    expect.arrayContaining(['affiliation:federated-suns', 'affiliation:lyran-alliance']),
  );
});
