import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { AppModule } from '../../../app.module';
import { EvaluationContext } from '../../../rules-engine/evaluate';
import { applicable } from '../../../rules-engine/experience';
import { lifeEventModifiers } from '../../../rules-engine/life-events';
import { bundledRules } from '../../../rules-engine/rules-files';
import { RulesService } from '../../../rules-engine/rules.service';
import { provideTestRules } from '../../../rules-engine/testing/fixtures';
import { fillChoices } from '../../../testing/dom';
import { availableModules } from '../module-stage/module-stage.component';
import { stageContext } from '../stage-model';
import { availableSchools } from '../stage3/schooling';
import { originFixture } from './testing';

async function loadOrigin(primary: string, origin: string, campaign = 3076, age = 25) {
  const view = originFixture(primary, origin, campaign, age);
  const rules = TestBed.inject(RulesService);
  await fillChoices(view);
  const loaded = view.componentInstance;
  expect(loaded.isComplete).toBe(true);
  const currentAffiliation = loaded.currentAffiliation!;
  return {
    currentAffiliation,
    language: loaded.language,
    bindings: currentAffiliation.bindings(),
    affiliationExperience: loaded.affiliationExperience,
    birthTags: loaded.birthAffiliation!.tags(),
    context: stageContext(rules, currentAffiliation, loaded.grantedTags)
  };
}

describe('Rim Worlds Republic origins', () => {
  it.each([
    ['Apollo', 'skill:language', 20, { subskill: 'Portuguese' }],
    ['Erdvynn', 'skill:language', 15, { subskill: 'German' }],
    ['Finmark', 'skill:language', 10, { subskill: 'Finnish' }],
    ['Timbuktu', 'skill:medtech', 20, { subskill: 'general' }]
  ] as const)('loads %s Province (Era Report 2750 p. 153)', async (province, Stat, Quantity, Params) => {
    const stage = await loadOrigin('Rim Worlds Republic', province + ' Province', 2750);
    expect(stage.context.tags).toContain('location:periphery');
    expect(stage.affiliationExperience).toEqual(expect.arrayContaining([
      { Stat, Quantity, Params },
      { Stat: 'attribute:edge', Quantity: -100 },
      { Stat: 'attribute:willpower', Quantity: 100 },
      { Stat: 'trait:compulsion', Params: { trigger: 'Distrust of the Star League' }, Quantity: -25 },
      { Stat: 'trait:equipped', Quantity: -40 }
    ]));
  });
});

describe('Terran Hegemony origins', () => {
  it.each([
    ['Hegemony Citizen', 'trait:connections', 100],
    ['Belter', 'skill:zero-g-operations', 30],
    ['Lunar Citizen', 'attribute:willpower', 40],
    ['Terraformer', 'trait:thick-skinned', 75]
  ] as const)('loads %s (Era Report 2750 p. 152)', async (origin, Stat, Quantity) => {
    const stage = await loadOrigin('Terran Hegemony', origin, 2750);
    expect(stage.affiliationExperience).toEqual(expect.arrayContaining([
      { Stat, Quantity },
      { Stat: 'attribute:edge', Quantity: -150 },
      { Stat: 'skill:language', Params: { subskill: 'English' }, Quantity: 25 }
    ]));
    const context = stage.context;
    expect(context.tags).toEqual(expect.arrayContaining(['affiliation:terran-hegemony', 'origin:terran']));
    const rules = TestBed.inject(RulesService);
    const trained = { ...context, tags: [...context.tags, 'school:police-academy' as const] };
    const covert = (year: number) => availableModules(rules, rules.year(year)!, 4, trained, {}).find(m => m.Id === 'module-4:covert-operations');
    expect(covert(2750)).toBeUndefined();
    // Core Covert Operations: test routing separately from campaign availability.
    expect(applicable(covert(2788)!.Experience, trained)).toContainEqual({ Stat: 'skill:interrogation', Quantity: 75 });
  });
});

describe('Minor Periphery origins', () => {
  it.each([
    ['Fiefdom of Randis', 'attribute:body', 125],
    ['Franklin Fiefs', 'trait:equipped', -60],
    ['Mica Majority', 'attribute:reflexes', 100],
    ['Niops Association', 'attribute:willpower', -110],
    ['Rim Collection', 'trait:fit', 75]
  ] as const)('loads %s with Minor Periphery restrictions and Companion p. 77 modifier', async (origin, Stat, Quantity) => {
    const stage = await loadOrigin('Minor Periphery', origin);
    const awards = stage.affiliationExperience;
    expect(awards).toContainEqual({ Stat, Quantity });
    expect(awards).toContainEqual({ Stat: 'trait:equipped', Quantity: -150 });
    expect(awards).toContainEqual({ Stat: 'skill:perception', Quantity: 15 });
    expect(awards.filter(a => a.Quantity === 25)).toHaveLength(3);
    if (origin === 'Franklin Fiefs') {
      expect(awards).toContainEqual({ Stat: 'skill:protocol', Params: { subskill: 'Novo Franklin' }, Quantity: 10 });
      expect(awards.some(a => a.Stat === 'skill:medtech' && a.Quantity === 10)).toBe(true);
    }
    const rules = TestBed.inject(RulesService);
    const year = rules.year(3076)!;
    expect(lifeEventModifiers(rules.lifeEventModifiers(year), stage.context, rules.vitals.TargetExperience).map(m => m.value)).toEqual([-1]);
    const modules = (n: number) => availableModules(rules, year, n, stage.context, {}).map(m => m.Id);
    expect(modules(1).includes('module-1:nobility')).toBe(!['Mica Majority', 'Rim Collection'].includes(origin));
    expect(modules(2)).not.toContain('module-2:military-school');
    expect(modules(2)).not.toContain('module-2:preparatory-school');
    const schools = availableSchools(rules.schools(year, stage.context.tags), stage.context, {}).map(s => s.Id);
    expect(schools).not.toContain('school:university');
    expect(schools).not.toContain('school:military-academy');
    expect(schools).toContain('school:military-enlistment');
    const graduate = { ...stage.context, tags: [...stage.context.tags, 'school:university' as const] };
    expect(availableModules(rules, year, 4, graduate, {}).map(m => m.Id)).not.toContain('module-4:postgraduate-studies');
  });
});

describe('Deep Periphery origins', () => {
  it.each([
    ['Hanseatic League', ['German', 'English'], 'Hanseatic', 10],
    ['Castilian Principalities', ['Spanish', 'German'], 'Castilian', 25],
    ['Umayyad Caliphate', ['Arabic', 'English'], 'Umayyad', 20],
    ['JàrnFòlk', ['JàrnFòlk Norse', 'Danish', 'English', 'German', 'Swedish'], 'JàrnFòlk Families', 15]
  ] as const)('loads %s without the Minor Periphery modifier (core p. 58)', async (origin, languages, subskill, Quantity) => {
    const stage = await loadOrigin('Deep Periphery', origin);
    const awards = stage.affiliationExperience;
    expect(awards).toContainEqual({ Stat: 'attribute:willpower', Quantity: 60 });
    expect(awards).toContainEqual({ Stat: 'trait:equipped', Quantity: -80 });
    expect(awards).toContainEqual({ Stat: 'skill:protocol', Params: { subskill }, Quantity });
    if (origin === 'Castilian Principalities') expect(awards).toContainEqual({ Stat: 'attribute:dexterity', Quantity: 25 });
    const rules = TestBed.inject(RulesService);
    const year = rules.year(3076)!;
    expect(lifeEventModifiers(rules.lifeEventModifiers(year), stage.context, rules.vitals.TargetExperience)).toEqual([]);
    expect(stage.currentAffiliation.languages(rules, stage.bindings).map(r => r.Params?.['subskill'])).toEqual(languages);
    const schools = availableSchools(rules.schools(year, stage.context.tags), stage.context, {});
    expect(schools.some(s => s.Id === 'school:university')).toBe(origin !== 'Castilian Principalities' && origin !== 'JàrnFòlk');
    if (origin !== 'JàrnFòlk') return;
    expect(schools.map(s => s.Id)).toEqual(['school:family-training']);
    const fields = schools[0].Levels.flatMap(l => l.Fields.map(f => f.Id));
    expect(fields).toContain('field:cavalry');
    expect(fields).not.toContain('field:mechwarrior');
    expect(fields).not.toContain('field:pilot-battle-armor');
    const afterLeaving = rules.schools(year).find(s => s.Id === 'school:family-training')!;
    expect(afterLeaving.Levels.flatMap(l => l.Fields.map(f => f.Id))).toEqual(expect.arrayContaining(['field:mechwarrior', 'field:pilot-battle-armor']));
    const modules = [1, 2].flatMap(n => availableModules(rules, year, n, stage.context, {}).map(m => m.Id));
    expect(modules).not.toContain('module-1:white-collar');
    expect(modules).not.toContain('module-2:military-school');
    expect(modules).not.toContain('module-2:preparatory-school');
    expect(modules).toContain('module-1:nobility');
  });
});

describe('Major Periphery origins', () => {
  it.each([
    ['Magistracy of Canopus', 'English Greek Romanian Spanish Urdu', [-50],
      { Stat: 'skill:streetwise', Params: { subskill: 'Magistracy of Canopus' }, Quantity: 10 }],
    ['Outworlds Alliance', 'English French Japanese', [-50, -50],
      { Stat: 'trait:exceptional-attribute', Params: { attribute: 'attribute:dexterity' }, Quantity: 100 }],
    ['Taurian Concordat', 'English French Spanish', [-50, 75],
      { Stat: 'trait:compulsion', Params: { trigger: 'Hatred of House Davion' }, Quantity: -100 }]
  ] as const)('loads the Star League %s package (Era Report 2750 p. 153)', async (origin, languages, equipped, award) => {
    const stage = await loadOrigin('Other Periphery States', origin, 2750);
    expect(stage.context.tags).toContain('location:periphery');
    expect(stage.currentAffiliation.languages(TestBed.inject(RulesService), stage.bindings).map(r => r.Params?.['subskill'])).toEqual(languages.split(' '));
    const awards = stage.affiliationExperience;
    expect(awards.filter(a => a.Stat === 'trait:equipped').map(a => a.Quantity)).toEqual(equipped);
    expect(awards).toContainEqual(award);
    if (origin !== 'Magistracy of Canopus') {
      expect(awards).toContainEqual({ Stat: 'skill:language', Params: { subskill: 'French' }, Quantity: 15 });
    }
    if (origin === 'Outworlds Alliance') {
      expect(awards.filter(a => a.Stat === 'skill:piloting')).toEqual([{ Stat: 'skill:piloting', Params: { subskill: 'aerospace' }, Quantity: 20 }]);
    }
  });

  it.each([
    ['Circinus Federation', 'English German Spanish', 'trait:toughness', 300],
    ['Magistracy of Canopus', 'English Greek Romanian Spanish Urdu', 'trait:gregarious', 50],
    ['Marian Hegemony', 'Latin French German Greek Spanish Swedish', 'skill:strategy', 5],
    ['Outworlds Alliance', 'English French Japanese', 'trait:equipped', -55],
    ['Taurian Concordat', 'English French Spanish', 'attribute:willpower', 150]
  ] as const)('loads %s and routes Periphery Covert awards', async (origin, languages, Stat, Quantity) => {
    const stage = await loadOrigin('Major Periphery State', origin);
    expect(stage.affiliationExperience).toContainEqual({ Stat, Quantity });
    expect(stage.affiliationExperience).toContainEqual({ Stat: 'trait:equipped', Quantity: -50 });
    const rules = TestBed.inject(RulesService);
    expect(stage.currentAffiliation.languages(rules, stage.bindings).map(r => r.Params?.['subskill'])).toEqual(languages.split(' '));
    const trained = { ...stage.context, tags: [...stage.context.tags, 'school:police-academy' as const] };
    const covert = availableModules(rules, rules.year(3076)!, 4, trained, {}).find(m => m.Id === 'module-4:covert-operations')!;
    expect(applicable(covert.Experience, trained)).toContainEqual({ Stat: 'skill:interrogation', Quantity: 65 });
    expect(applicable(covert.Experience, { ...trained, tags: [...trained.tags, 'choice:covert-independent-current'] }))
      .not.toContainEqual({ Stat: 'skill:interrogation', Quantity: 65 });
  });

  it('requires Marian Citizenship for non-Slave childhood, two Stage 2 schools and all Stage 3', () => {
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(bundledRules)] });
    const rules = TestBed.inject(RulesService);
    const year = rules.year(3076)!;
    const context = { registry: rules.tags, known: 'all' as const, tags: ['subaffiliation:marian-hegemony', 'location:periphery'] as const };
    const citizen = (level: number): EvaluationContext => ({
      ...context, stats: { catalog: rules.catalog, totals: () => [], level: ref => ref.Stat === 'trait:citizenship' ? level : undefined }
    });
    const modules = (stage: number, level: number) => availableModules(rules, year, stage, citizen(level), {}).map(m => m.Id);
    expect(modules(1, 0)).toEqual(['module-1:slave']);
    expect(modules(1, 2).length).toBeGreaterThan(1);
    const restricted = ['module-2:military-school', 'module-2:preparatory-school'];
    expect(modules(2, 2)).toEqual(expect.arrayContaining(restricted));
    expect(modules(2, 0)).toEqual(modules(2, 2).filter(id => !restricted.includes(id)));
    expect(availableSchools(rules.schools(year), citizen(0), {})).toEqual([]);
    expect(availableSchools(rules.schools(year), citizen(2), {}).length).toBeGreaterThan(0);
  });
});

describe('Lyran Commonwealth origins', () => {
  it.each([
    ['Alarion and Furillo Provinces', { Stat: 'skill:career', Params: { subskill: 'Test' }, Quantity: 15 }],
    ['Coventry Province', { Stat: 'attribute:willpower', Quantity: 75 }],
    ['District of Donegal', { Stat: 'attribute:strength', Quantity: -15 }],
    ['Federation of Skye', { Stat: 'skill:protocol', Params: { subskill: 'Star League' }, Quantity: 15 }],
    ['Tamar Pact', { Stat: 'skill:language', Params: { subskill: 'Japanese' }, Quantity: 15 }]
  ] as const)('loads %s (Era Report 2750 p. 152)', async (origin, award) => {
    const stage = await loadOrigin('Lyran Commonwealth', origin, 2750);
    const awards = stage.affiliationExperience;
    expect(awards).toEqual(expect.arrayContaining([
      award,
      { Stat: 'trait:wealth', Quantity: 50 },
      { Stat: 'skill:language', Params: { subskill: 'German' }, Quantity: 10 },
      { Stat: 'skill:protocol', Params: { subskill: 'Lyran Commonwealth' }, Quantity: 10 }
    ]));
    if (origin === 'Alarion and Furillo Provinces') {
      expect(awards).toContainEqual({ Stat: 'trait:natural-aptitude', Params: { skill: 'skill:survival', subskill: 'Test' }, Quantity: 50 });
      expect(awards.some(a => a.Stat === 'skill:language' && a.Quantity === 15)).toBe(false);
    }
    if (origin === 'Federation of Skye') {
      expect(awards).toContainEqual({ Stat: 'skill:protocol', Params: { subskill: 'Lyran Commonwealth' }, Quantity: -15 });
    }
  });
});

describe('Free Worlds League origins', () => {
  it.each([
    ['Marik Commonwealth', { Stat: 'trait:equipped', Quantity: 50 }],
    ['Principality of Regulus', { Stat: 'skill:interest', Params: { subskill: 'Regulan History' }, Quantity: 15 }],
    ['Duchy of Oriente', { Stat: 'trait:gregarious', Quantity: 30 }],
    ['Stewart Commonwealth', { Stat: 'skill:melee-weapons', Quantity: 15 }],
    ['Other Free Worlds League Worlds', { Stat: 'skill:appraisal', Quantity: 15 }]
  ] as const)('loads %s (Era Report 2750 p. 151)', async (origin, award) => {
    const stage = await loadOrigin('Free Worlds League', origin, 2750);
    expect(stage.birthTags).not.toContain('rule:fwl-implant-penalty');
    expect(stage.affiliationExperience).toEqual(expect.arrayContaining([
      award,
      { Stat: 'skill:language', Params: { subskill: 'Greek' }, Quantity: 10 },
      { Stat: 'skill:protocol', Params: { subskill: 'Free Worlds League' }, Quantity: 25 }
    ]));
  });

  it.each(['Marik Commonwealth', 'Principality of Regulus', 'Duchy of Oriente', 'Duchy of Andurien', 'Other FWL Worlds'])('loads %s and routes Covert Operations (core p. 56)', async origin => {
    const stage = await loadOrigin('Free Worlds League', origin, 3079);
    expect(stage.birthTags).toContain('rule:fwl-implant-penalty');
    expect(stage.affiliationExperience).toContainEqual({ Stat: 'skill:language', Params: { subskill: 'Greek' }, Quantity: 15 });
    const rules = TestBed.inject(RulesService);
    const year = rules.year(3076)!;
    expect(availableModules(rules, year, 4, stage.context, {}).some(m => m.Id === 'module-4:covert-operations')).toBe(false);
    const trained = { ...stage.context, tags: [...stage.context.tags, 'school:police-academy' as const] };
    const covert = availableModules(rules, year, 4, trained, {}).find(m => m.Id === 'module-4:covert-operations')!;
    const awards = applicable(covert.Experience, trained);
    expect(awards).toContainEqual({ Stat: 'skill:investigation', Quantity: 40 });
    expect(awards).toContainEqual({ Stat: 'trait:tech-empathy', Quantity: 50 });
    expect(awards).not.toContainEqual({ Stat: 'skill:investigation', Quantity: 65 });
  });
});

describe('Independent origins', () => {
  it.each([
    ['Antallos', 'English'], ['Astrokaszy', 'Arabic'], ['Generic', 'Test'], ['Mercenary', 'English'],
    ['Pirate', 'Test'], ['Spacer', 'English'], ['Tortuga', 'English']
  ])('loads %s picks and language (core p. 63)', async (origin, language) => {
    const stage = await loadOrigin('Independent', origin, 3100, 24);
    expect(stage.language?.Params?.['subskill']).toBe(language);
    const rules = TestBed.inject(RulesService);
    const modules = [1, 2].flatMap(n => availableModules(rules, rules.year(3076)!, n, stage.context, stage.bindings).map(m => m.Id));
    expect(modules.includes('module-1:born-mercenary-brat')).toBe(origin === 'Mercenary');
    if (['Antallos', 'Pirate', 'Tortuga'].includes(origin)) {
      for (const id of ['module-1:nobility', 'module-2:preparatory-school', 'module-2:military-school'])
        expect(modules).not.toContain(id);
    }
  });
});
