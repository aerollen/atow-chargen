import { TestBed } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { evaluate, EvaluationContext } from '../../../rules-engine/evaluate';
import { applicable } from '../../../rules-engine/experience';
import { lifeEventModifiers } from '../../../rules-engine/life-events';
import { RulesService } from '../../../rules-engine/rules.service';
import { all, choose, chooseText, fillChoices, one, optionTexts, settle, type } from '../../../testing/dom';
import { Affiliation } from '../affiliation';
import { availableModules, ModuleStageComponent } from '../module-stage/module-stage.component';
import { Stage3Component } from '../stage3/stage3.component';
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

describe('Post-Jihad House origins (FM:3085 p. 233)', () => {
  it.each([
    ['Capellan Confederation', 'Sarna Commonality', 'attribute:willpower', 25],
    ['Draconis Combine', 'Azami', 'trait:thick-skinned', 100],
    ['Federated Suns', 'Capellan March', 'trait:equipped', 50]
  ] as const)('restores the older %s package with %s', async (primary, origin, Stat, Quantity) => {
    const view = originFixture(primary, origin, 3136, 50);
    await fillChoices(view);
    const stage = await restoreStageZero(view);
    expect(stage.affiliationExperience).toContainEqual({ Stat, Quantity });
    if (origin === 'Sarna Commonality')
      expect(stage.affiliationExperience).toContainEqual({ Stat: 'skill:language', Params: { subskill: 'English' }, Quantity: 15 });
  });
});

describe('Terran origins', () => {
  it('requires two distinct languages other than English', async () => {
    const view = originFixture('Terran', 'Lunar Citizen', 3075, 25);
    await fillChoices(view);
    const [first, second] = all<HTMLInputElement>(view, 'app-stage0-aff app-pick-exp input[type="text"]');
    await type(view, first, 'French');
    await type(view, second, 'English');
    expect(view.componentInstance.isComplete).toBe(false);
    await type(view, second, 'french');
    expect(view.componentInstance.isComplete).toBe(false);
    await type(view, second, 'Italian');
    expect(view.componentInstance.isComplete).toBe(true);
  });

  it.each([
    ['Core (Fortress) Republican', -75], ['Outer Prefecture Republican', -25], ['Terran System Republican', -150]
  ] as const)('restores %s with its own attribute and Skill choices', async (origin, Quantity) => {
    const martian = origin === 'Terran System Republican';
    const view = originFixture('Republic of the Sphere', origin, 3145, 25, martian ? 'Martian Citizen' : undefined);
    await fillChoices(view);
    const stage = await restoreStageZero(view);
    expect(stage.affiliationExperience).toContainEqual({ Stat: 'attribute:edge', Quantity });
    if (martian) {
      expect(stage.affiliationExperience).toContainEqual({ Stat: 'trait:equipped', Quantity: 65 });
      expect(stage.affiliationExperience).toContainEqual({ Stat: 'skill:language', Params: { subskill: 'Test' }, Quantity: -10 });
    }
  });

  it.each([
    ["Bannson's Raiders", undefined, 'skill:protocol', 'Mercenary'],
    ["Dragon's Fury", undefined, 'skill:language', 'Japanese'],
    ['Spirit Cats', 'Elemental', 'skill:protocol', 'Nova Cat'],
    ['Highlanders', undefined, 'skill:language', 'Gaelic']
  ] as const)('restores Outer Prefecture and %s together', async (name, caste, Stat, subskill) => {
    const view = originFixture('Republic of the Sphere', 'Outer Prefecture Republican — ' + name, 3145, 25, caste);
    await fillChoices(view);
    if (name === "Bannson's Raiders") {
      // Two open Interests must resolve to different subskills.
      expect(view.componentInstance.isComplete).toBe(false);
      await type(view, all<HTMLInputElement>(view, 'app-stage0-subaff app-pick-exp input[type="text"]').at(-1)!, 'Terra');
    }
    const stage = await restoreStageZero(view);
    expect(stage.birthAffiliation?.tags()).toContain('origin:republic-splinter');
    expect(stage.affiliationExperience).toContainEqual({ Stat: 'attribute:edge', Quantity: -25 });
    expect(stage.affiliationExperience).toContainEqual({ Stat, Params: { subskill }, Quantity: caste ? 5 : 10 });
    if (caste) {
      expect(stage.affiliationExperience).toContainEqual({ Stat: 'attribute:strength', Quantity: 125 });
      expect(stage.affiliationExperience).toContainEqual({ Stat: 'trait:equipped', Quantity: 50 });
    }
  });

  it('requires and restores first-generation Republic membership for a Terran born in 3082', async () => {
    const view = originFixture('Terran', 'Terran Citizen', 3100, 18);
    await type(view, 'app-stage0-aff app-pick-exp input[type="text"]', 'French');
    await fillChoices(view);
    expect(view.componentInstance.isComplete).toBe(false);
    expect(optionTexts(one(view, '#order'))).not.toContain('ComStar');
    await chooseText(view, '#order', 'Republic of the Sphere (First Generation)');
    await fillChoices(view);
    const stage = await restoreStageZero(view);
    expect(stage.birthAffiliation?.primary.Cost).toBe(240);
    expect(stage.currentAffiliation?.primary.Cost).toBe(100);
    expect(stage.affiliationExperience).toContainEqual({ Stat: 'skill:protocol', Params: { subskill: 'Republic' }, Quantity: 10 });
    expect(stage.affiliationExperience.filter(a => a.Params?.['trigger'] === 'Terran Arrogance')).toHaveLength(2);
  });

  // Core p. 62: Martian and Venusian citizens lose 10 XP from one of the two language picks.
  it.each([
    ['Belter', 'skill:zero-g-operations', 15],
    ['Lunar Citizen', 'attribute:strength', -20],
    ['Martian Citizen', 'trait:equipped', 65],
    ['Outer System Citizen', 'attribute:reflexes', 20],
    ['Terran Citizen', 'trait:wealth', 110],
    ['Venusian Citizen', 'trait:thick-skinned', 75]
  ] as const)('restores %s and its language choices', async (origin, Stat, Quantity) => {
    const view = originFixture('Terran', origin, 3075, 25);
    const stage = view.componentInstance;
    const inputs = all<HTMLInputElement>(view, 'app-stage0-aff app-pick-exp input[type="text"]');
    await type(view, inputs[0], 'German');
    await type(view, inputs[1], 'French');
    await fillChoices(view);
    expect(stage.isComplete).toBe(true);
    expect(stage.birthAffiliation!.tags()).toContain('origin:terran');
    const awards = stage.affiliationExperience;
    expect(awards).toContainEqual({ Stat, Quantity });
    for (const subskill of ['German', 'French']) {
      expect(awards).toContainEqual({ Stat: 'skill:language', Params: { subskill }, Quantity: 15 });
    }
    const losses = awards.filter(a => a.Stat === 'skill:language' && a.Quantity < 0);
    expect(losses).toEqual(['Martian Citizen', 'Venusian Citizen'].includes(origin)
      ? [{ Stat: 'skill:language', Params: { subskill: 'German' }, Quantity: -10 }] : []);
    const saved = stage.snapshot();
    stage.clearOrigin();
    await settle(view);
    stage.restore(saved, message => { throw new Error(message); });
    await settle(view);
    expect(stage.isComplete).toBe(true);
    expect(stage.affiliationExperience).toEqual(awards);
  });
});

async function restoreInvasionOrigin(primary: string, origin: string | undefined, birth: number) {
  const view = originFixture(primary, origin, birth + 25, 25);
  await fillChoices(view);
  return restoreStageZero(view);
}

async function restoreStageZero(view: ReturnType<typeof originFixture>) {
  const stage = view.componentInstance;
  expect(stage.isComplete).toBe(true);
  const awards = stage.affiliationExperience;
  const saved = stage.snapshot();
  stage.clearOrigin();
  await settle(view);
  stage.restore(saved, message => { throw new Error(message); });
  await settle(view);
  expect(stage.isComplete).toBe(true);
  expect(stage.affiliationExperience).toEqual(awards);
  return stage;
}

describe('Free Rasalhague invasion origins', () => {
  it.each([
    [3052, undefined, 'attribute:charisma', 25],
    [3053, 'Free Republic', 'attribute:intelligence', 25],
    [3053, 'Clan War Expatriate', 'trait:wealth', -50],
    [3053, 'Ghost Bear Occupation Zone', 'trait:reputation', -50]
  ] as const)('restores a %i birth (%s) after the invasion', async (birth, origin, Stat, Quantity) => {
    const stage = await restoreInvasionOrigin('Free Rasalhague Republic', origin, birth);
    expect(stage.affiliationExperience).toContainEqual({ Stat, Quantity });
    expect(stage.grantedTags).not.toContain('location:clan');
  });
});

describe('Invasion orders', () => {
  // ER:3062 p. 155: active service is independent of the purchased birth affiliation.
  it('requires and restores a Second Star League member state without replacing birth XP', async () => {
    const view = originFixture('Free Rasalhague Republic', 'Free Republic', 3085, 25);
    await fillChoices(view);
    const stage = view.componentInstance;
    const birthAwards = stage.affiliationExperience;
    expect(optionTexts(one(view, '#aff'))).not.toContain('Second Star League');
    await chooseText(view, '#order', 'Second Star League');
    const order = one(view, 'app-stage0-aff:has(#order)');
    expect(order.textContent).toContain('active duty');
    await type(view, 'app-stage0-aff:has(#order) app-stat-choice input', 'French');
    expect(stage.isComplete).toBe(false);
    await chooseText(view, 'app-stage0-aff:has(#order) app-stat-choice select', 'ComStar');
    await restoreStageZero(view);
    expect(stage.affiliationExperience).toEqual(expect.arrayContaining(birthAwards));
    expect(stage.affiliationExperience).toContainEqual({ Stat: 'skill:language', Params: { subskill: 'French' }, Quantity: 10 });
    expect(stage.affiliationExperience).toContainEqual({ Stat: 'skill:protocol', Params: { subskill: 'ComStar' }, Quantity: 10 });
    expect(stage.affiliationExperience).toContainEqual({ Stat: 'skill:protocol', Params: { subskill: 'SLDF' }, Quantity: 25 });
    const saved = stage.snapshot();
    saved.order!.experience.params[0] = { subskill: 'Word of Blake' };
    stage.clearOrigin();
    await settle(view);
    const issues: string[] = [];
    stage.restore(saved, issue => issues.push(issue));
    await settle(view);
    expect(issues.join()).toContain("'Word of Blake' is no longer offered");
    expect(stage.isComplete).toBe(false);
  });

  it.each([
    [3052, 'ComStar', 'trait:in-for-life', -100],
    [3053, 'ComStar', 'attribute:intelligence', 30],
    [3053, 'Word of Blake', 'trait:connections', 100]
  ] as const)('restores a %i birth with %s', async (birth, order, Stat, Quantity) => {
    const view = originFixture('Free Rasalhague Republic', birth === 3052 ? undefined : 'Free Republic', birth + 25, 25);
    await fillChoices(view);
    const stage = view.componentInstance;
    const birthAwards = stage.affiliationExperience;
    expect(optionTexts(one(view, '#aff'))).not.toContain(order);
    expect(optionTexts(one(view, '#order')).includes('Word of Blake')).toBe(birth >= 3053);
    await chooseText(view, '#order', order);
    await fillChoices(view);
    await restoreStageZero(view);
    expect(stage.affiliationExperience).toEqual(expect.arrayContaining(birthAwards));
    expect(stage.affiliationExperience).toContainEqual({ Stat, Quantity });
    expect(stage.currentAffiliation?.primary.Label).toBe(order);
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
    const academy = availableSchools(rules.schools(rules.year(2741)!, context.tags), context, {})
      .find(s => s.Id === 'school:police-academy')!;
    const trained = { ...context, years: { campaign: 2750 }, tags: [...context.tags, academy.Id] };
    const covert = (ctx: EvaluationContext) => availableModules(rules, rules.year(2744)!, 4, ctx, {})
      .find(m => m.Id === 'module-4:covert-operations');
    expect(covert({ ...context, years: trained.years })).toBeUndefined();
    expect(applicable(covert(trained)!.Experience, trained)).toContainEqual({ Stat: 'skill:interrogation', Quantity: 75 });
  });
});

async function selectTraining(affiliation: Affiliation, region: string, campaign: number) {
  const rules = TestBed.inject(RulesService);
  const school = TestBed.createComponent(Stage3Component);
  school.componentRef.setInput('affiliation', affiliation);
  school.componentRef.setInput('birthYear', rules.year(campaign - 25));
  school.componentRef.setInput('campaignYear', campaign);
  school.componentRef.setInput('startingYear', new BehaviorSubject(rules.year(campaign - 9)));
  await settle(school);
  const family = region === 'JàrnFòlk';
  const schools = optionTexts(one(school, '#bkg3'));
  expect(schools.includes('Police Academy')).toBe(!family);
  if (affiliation.primary.Label === 'ComStar') expect(schools.includes('Military Academy')).toBe(campaign - 25 <= 3081);
  await chooseText(school, '#bkg3', family ? 'Family Training' : 'Police Academy');
  await chooseText(school, '#field-0', family ? 'Basic Training' : 'Police Officer');
  if (family || region === 'Marian Hegemony') {
    const trait = family ? 'trait:connections' : 'trait:citizenship';
    const minimum = family ? 1 : 2;
    const qualifies = (level: number) => evaluate(school.componentInstance.currentSchool!.Prereq!, {
      ...school.componentInstance.context,
      stats: { catalog: rules.catalog, totals: () => [], level: ref => ref.Stat === trait ? level : 0 }
    });
    expect(qualifies(minimum - 1)).toBe(false);
    expect(qualifies(minimum)).toBe(true);
  }
  school.componentInstance.restore(school.componentInstance.snapshot(), issue => { throw new Error(issue); });
  expect(school.componentInstance.grantedTags).toContain(family ? 'field:basic-training' : 'field:police-officer');
  return school.componentInstance.grantedTags;
}

describe('Covert Operations training paths', () => {
  // Core Higher Education: Family Training is Military; Police Academy is Intelligence/Police.
  it.each([
    ['Terran Hegemony', 'Belter', 2750, 75],
    ['Terran', 'Lunar Citizen', 3076, 75],
    ['Capellan Confederation', 'Capella Commonality', 3076, 50],
    ['Draconis Combine', 'Pesht District', 3076, 60],
    ['Federated Suns', 'Crucis March', 3076, 65],
    ['Free Worlds League', 'Marik Commonwealth', 3076, 35],
    ['Lyran Alliance', 'Coventry Province', 3076, 50],
    // Both Republic origins use the 3076 birth package.
    ['Free Rasalhague Republic', 'Ghost Bear Dominion', 3101, 25],
    ['Free Rasalhague Republic', 'Clan War Expatriate', 3101, 25],
    ['Word of Blake', 'Crucis March', 3088, 75],
    ['ComStar', 'Crucis March', 3076, 75],
    ['ComStar', 'Crucis March', 3106, 75],
    ['ComStar', 'Crucis March', 3107, 75],
    ['ComStar', 'Crucis March', 3108, 75],
    ['Minor Periphery', 'Franklin Fiefs', 3076, 65],
    ['Major Periphery State', 'Marian Hegemony', 3076, 65],
    ['Deep Periphery', 'Castilian Principalities', 3076, 65],
    ['Deep Periphery', 'JàrnFòlk', 3076, 65]
  ] as const)('restores %s awards after training for a %s origin in %i', async (primary, region, campaign, Quantity) => {
    const order = primary === 'ComStar' || primary === 'Word of Blake';
    const birth = originFixture(order ? 'Federated Suns' : primary, region, campaign, 25);
    if (primary === 'Terran') await type(birth, 'app-stage0-aff app-pick-exp input[type="text"]', 'French');
    await fillChoices(birth);
    if (order) {
      await chooseText(birth, '#order', primary);
      await fillChoices(birth);
    }
    expect(birth.componentInstance.isComplete).toBe(true);
    if (primary === 'ComStar' && campaign - 25 > 3081) {
      const stage = await restoreStageZero(birth);
      const rules = TestBed.inject(RulesService);
      expect(availableModules(rules, rules.year(campaign - 15)!, 2, stageContext(rules, stage.currentAffiliation, stage.grantedTags), {}).map(m => m.Id)).toContain('module-2:military-school');
      expect(stage.affiliationExperience).toContainEqual({ Stat: 'trait:equipped', Quantity: 120 });
      expect(stage.affiliationExperience).toContainEqual({ Stat: 'skill:protocol', Params: { subskill: 'Test' }, Quantity: 15 });
    }
    const affiliation = birth.componentInstance.currentAffiliation!;
    expect(affiliation.primary.Label).toBe(primary);
    const rules = TestBed.inject(RulesService);
    const issues: string[] = [];
    const training = await selectTraining(affiliation, region, campaign);
    const work = TestBed.createComponent(ModuleStageComponent);
    work.componentRef.setInput('affiliation', affiliation);
    work.componentRef.setInput('birthYear', rules.year(campaign - 25));
    work.componentRef.setInput('campaignYear', campaign);
    work.componentRef.setInput('stage', 4);
    work.componentRef.setInput('startingYear', new BehaviorSubject(rules.year(campaign - 6)));
    await settle(work);
    expect(optionTexts(one(work, '#bkg4'))).not.toContain('Covert Operations');
    work.componentRef.setInput('priorTags', training);
    await settle(work);
    await chooseText(work, '#bkg4', 'Covert Operations');
    const investigation = primary === 'Federated Suns' || primary === 'Lyran Alliance';
    const award = { Stat: investigation ? 'skill:investigation' : 'skill:interrogation', Quantity };
    expect(work.componentInstance.moduleExperience).toContainEqual(award);
    work.componentInstance.restore(work.componentInstance.snapshot(), issue => issues.push(issue));
    expect(issues).toEqual([]);
    expect(work.componentInstance.moduleExperience).toContainEqual(award);
    if (primary === 'Free Rasalhague Republic') expect(work.componentInstance.moduleExperience).toContainEqual({
      Stat: 'trait:compulsion', Params: { trigger: 'Rasalhague Pride' }, Quantity: -75
    });
    if (order) expect(work.componentInstance.moduleExperience).not.toContainEqual({ Stat: 'skill:investigation', Quantity: 65 });
    work.componentInstance.changeCovertIndependent(true);
    await settle(work);
    expect(work.componentInstance.moduleExperience).not.toContainEqual(award);
  });
});

describe('Minor Periphery origins', () => {
  // ER:3145 p. 191; Dark Age p. 26 uses FM:3085 for characters aged 50+.
  it.each([
    ['Fiefdom of Randis', 'skill:martial-arts', 10],
    ['Franklin Fiefs', 'trait:equipped', -55],
    ['Lothian League', 'trait:thick-skinned', 80],
    ['Mica Majority', 'skill:negotiation', 15],
    ['Niops Association', 'trait:equipped', 175],
    ['Rim Collection', 'trait:fit', 50],
    ['Rim Territories', 'attribute:willpower', 30],
    ['The Barrens', 'attribute:willpower', 100]
  ] as const)('restores the younger %s package', async (origin, Stat, Quantity) => {
    const view = originFixture('Minor Periphery', origin, 3145, 49);
    await fillChoices(view);
    const stage = await restoreStageZero(view);
    expect(stage.affiliationExperience).toContainEqual({ Stat, Quantity });
    if (origin === 'The Barrens') expect(stage.languages.map(l => l.Params?.['subskill']))
      .toEqual(['English', 'German', 'Japanese', 'Spanish', 'Swedish']);
  });

  // ER:3145 p. 192 adds Sea Fox obligations to the core p. 61 Warrior (Other) caste.
  it.each(['No military training', 'Warrior (Other)'] as const)('restores Chainelane: %s', async path => {
    const view = originFixture('Minor Periphery', 'Chainelane Isles', 3145, 25, path);
    await fillChoices(view);
    const stage = await restoreStageZero(view);
    const rules = TestBed.inject(RulesService);
    const year = rules.year(3130)!;
    const context = stageContext(rules, stage.currentAffiliation, stage.grantedTags);
    const choices = availableModules(rules, year, 2, context, {}).map(m => m.Id);
    const awards = stage.affiliationExperience;
    expect(awards).toContainEqual({ Stat: 'attribute:willpower', Quantity: 25 });
    if (path === 'No military training') {
      expect(choices).not.toContain('module-2:freeborn-sibko');
      expect(choices).toContain('module-2:high-school');
      expect(availableSchools(rules.schools(year, context.tags), context, {}).some(s => s.Tags?.includes('class:warrior'))).toBe(false);
      expect(awards.some(a => a.Stat === 'trait:in-for-life')).toBe(false);
      return;
    }
    expect(context.tags).toContain('caste:warrior-other');
    expect(choices).toEqual(['module-2:freeborn-sibko']);
    expect(awards).toContainEqual({ Stat: 'attribute:body', Quantity: 75 });
    expect(awards).toContainEqual({ Stat: 'trait:equipped', Quantity: 125 });
    expect(awards).toContainEqual({ Stat: 'trait:in-for-life', Quantity: -300 });
    expect(awards.filter(a => a.Stat === 'trait:reputation').reduce((sum, a) => sum + a.Quantity, 0)).toBe(-175);
  });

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
  it.each([[3135, 49, -10], [3135, 50, -25], [3136, 49, 0]])('restores Canopus in %i at age %i', async (campaign, age, illiterate) => {
    const view = originFixture('Major Periphery State', 'Magistracy of Canopus', campaign, age);
    await fillChoices(view);
    const stage = await restoreStageZero(view);
    expect(stage.affiliationExperience.filter(e => e.Stat === 'trait:illiterate'))
      .toEqual(illiterate ? [{ Stat: 'trait:illiterate', Quantity: illiterate }] : []);
  });

  it.each([
    [3052, 'Elysian Fields', 'attribute:edge', 75],
    [3052, 'Greater Valkyrate', 'trait:toughness', 250],
    [3052, 'Oberon Confederation', 'trait:wealth', -25],
    [3053, 'Magistracy of Canopus', 'attribute:willpower', 10],
    [3053, 'Marian Hegemony', 'trait:connections', 20],
    [3081, 'Magistracy of Canopus', 'trait:reputation', -100],
    [3081, 'Calderon Protectorate', 'trait:reputation', 35],
    [3081, 'Filtvelt Coalition', 'attribute:body', 100],
    [3081, 'Fronc Reaches', 'trait:thick-skinned', 20],
    [3081, 'Marian Hegemony', 'trait:connections', 30],
    [3081, 'Taurian Concordat', 'attribute:willpower', 200],
    [3081, 'Circinus Federation', 'trait:toughness', 300]
  ] as const)('restores a %i birth in %s', async (birth, origin, Stat, Quantity) => {
    const view = originFixture('Major Periphery State', origin, birth + 18, 18);
    await fillChoices(view);
    const stage = await restoreStageZero(view);
    expect(stage.affiliationExperience).toContainEqual({ Stat, Quantity });
    const languages = stage.languages.map(language => language.Params?.['subskill']);
    if (origin === 'Marian Hegemony') expect(languages).toEqual(birth === 3053
      ? ['English', 'French', 'German', 'Greek', 'Latin', 'Spanish', 'Swedish']
      : ['Latin', 'English', 'French', 'German', 'Greek', 'Spanish', 'Swedish']);
    if (origin === 'Greater Valkyrate') expect(languages).toEqual(['English', { Choose: true }]);
    if (origin === 'Elysian Fields') expect(languages).toEqual(['English', 'German', 'Japanese', 'Swedish', 'Swedenese']);
  });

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
    const stage = await loadOrigin('Major Periphery State', origin, 3088);
    expect(stage.affiliationExperience).toContainEqual({ Stat, Quantity });
    expect(stage.affiliationExperience).toContainEqual({ Stat: 'trait:equipped', Quantity: -50 });
    const rules = TestBed.inject(RulesService);
    expect(stage.currentAffiliation.languages(rules, stage.bindings).map(r => r.Params?.['subskill'])).toEqual(languages.split(' '));
    const training = await selectTraining(stage.currentAffiliation, origin, 3088);
    const trained = { ...stage.context, tags: [...stage.context.tags, ...training] };
    const covert = availableModules(rules, rules.year(3085)!, 4, trained, {}).find(m => m.Id === 'module-4:covert-operations')!;
    expect(applicable(covert.Experience, trained)).toContainEqual({ Stat: 'skill:interrogation', Quantity: 65 });
    expect(applicable(covert.Experience, { ...trained, tags: [...trained.tags, 'choice:covert-independent-current'] }))
      .not.toContainEqual({ Stat: 'skill:interrogation', Quantity: 65 });
  });

  it.each([3076, 3145])('requires Marian Citizenship for non-Slave childhood, two Stage 2 schools and all Stage 3 in %i', async campaign => {
    const { context } = await loadOrigin('Major Periphery State', 'Marian Hegemony', campaign);
    const rules = TestBed.inject(RulesService);
    const year = rules.year(campaign)!;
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

it.each([34, 35])('restores one Outworlds Native combat or medical choice at age %i', async age => {
  const view = originFixture('Raven Alliance', 'Outworlds Native', 3145, age);
  await fillChoices(view);
  const stage = await restoreStageZero(view);
  expect(stage.affiliationExperience).toContainEqual({ Stat: 'trait:g-tolerance', Quantity: 100 });
  expect(stage.affiliationExperience).toContainEqual({ Stat: 'skill:martial-arts', Quantity: age < 35 ? 10 : 15 });
});

it('restores the FM:3085 expatriate Streetwise choice', async () => {
  const view = originFixture('Ghost Bear Dominion', 'Rasalhague Expatriate', 3098, 22);
  await fillChoices(view);
  const stage = await restoreStageZero(view);
  expect(stage.affiliationExperience).toContainEqual({ Stat: 'skill:streetwise', Params: { subskill: 'Lyran' }, Quantity: 10 });
});

describe('Post-Jihad Inner Sphere Clans', () => {
  it('restores Elstar awards and requires different Attributes', async () => {
    const view = originFixture('Inner Sphere Clans', 'Jade Falcon — Elstar', 3135, 25, 'Warrior (Other)');
    await fillChoices(view);
    expect(view.componentInstance.isComplete).toBe(false);
    const picks = all<HTMLSelectElement>(view, 'app-stage0-subaff app-pick-exp select[title="or"]');
    await choose(view, picks.at(-5)!, 2);
    const stage = await restoreStageZero(view);
    expect(stage.affiliationExperience).toContainEqual({ Stat: 'trait:unattractive', Quantity: -50 });
    expect(stage.birthAffiliation?.subaffiliation?.Cost).toBe(250);
  });

  it('restores Republic enclave warrior awards alongside the original Clan and caste', async () => {
    const view = originFixture('Inner Sphere Clans', 'Sea Fox — Republic enclave', 3135, 25, 'Warrior (Other)');
    await fillChoices(view);
    const stage = await restoreStageZero(view);
    expect(stage.birthAffiliation?.tags()).toEqual(expect.arrayContaining([
      'subaffiliation:clan-sea-fox', 'affiliation:clan-sea-fox', 'origin:republic-enclave', 'caste:warrior-other'
    ]));
    expect(stage.affiliationExperience).toContainEqual({ Stat: 'skill:streetwise', Params: { subskill: 'Republic' }, Quantity: 15 });
    expect(stage.affiliationExperience).toContainEqual({ Stat: 'skill:zero-g-operations', Quantity: 20 });
    expect(stage.birthAffiliation?.subaffiliation?.Cost).toBe(175);
  });

  it.each([['Nova Cat', 'trait:sixth-sense'], ['Wolf (in-Exile)', 'trait:equipped']] as const)('restores %s', async (origin, Stat) => {
    const view = originFixture('Inner Sphere Clans', origin, 3085, 25, 'Warrior (Other)');
    await fillChoices(view);
    const stage = await restoreStageZero(view);
    expect(stage.affiliationExperience).toContainEqual({ Stat, Quantity: 100 });
  });
});

describe('Lyran Commonwealth origins', () => {
  it.each([49, 50, 51])('restores Buena at age %i', async age => {
    const view = originFixture('Lyran Commonwealth', 'Buena Province', 3145, age);
    await fillChoices(view);
    const stage = await restoreStageZero(view);
    expect(stage.affiliationExperience).toContainEqual({ Stat: 'attribute:charisma', Quantity: age < 50 ? -25 : -50 });
  });

  it('restores English and the selected caste for Exiled Wolf', async () => {
    const view = originFixture('Lyran Commonwealth', 'Exiled Wolf', 3135, 25, 'Warrior (Other)');
    await fillChoices(view);
    const stage = await restoreStageZero(view);
    expect(stage.language?.Params?.['subskill']).toBe('English');
    expect(stage.affiliationExperience).toContainEqual({ Stat: 'trait:enemy', Params: { identity: 'The Clans' }, Quantity: -100 });
    expect(stage.affiliationExperience).toContainEqual({ Stat: 'attribute:body', Quantity: 75 });
  });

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

describe('Former League origins', () => {
  it.each([
    ['Rim Commonality', 'trait:toughness', 75], ['Duchy of Andurien', 'trait:combat-sense', 100],
    ['Tamarind-Abbey District', 'attribute:willpower', 75], ['Regulan Fiefs', 'attribute:willpower', 100],
    ['Marik-Stewart Commonwealth', 'trait:wealth', 100], ['Oriente Protectorate', 'attribute:edge', 100],
    ['Unaligned Former League Worlds', 'skill:appraisal', 15]
  ] as const)('restores %s', async (origin, Stat, Quantity) => {
    const view = originFixture('Former Free Worlds League', origin, 3145, 51);
    await fillChoices(view);
    const stage = await restoreStageZero(view);
    expect(stage.affiliationExperience).toContainEqual({ Stat, Quantity });
  });
});

describe('Dark Age League origins', () => {
  it.each([
    ['Free Worlds League', 'Marik-Stewart Commonwealth', 'trait:connections', 50],
    ['Free Worlds League', 'Oriente Protectorate', 'trait:patient', 50],
    ['Free Worlds League', 'Rim Commonality', 'trait:toughness', 50],
    ['Free Worlds League', 'Tamarind-Abbey District', 'attribute:charisma', 25],
    ['Free Worlds League', 'Other League Worlds', 'skill:appraisal', 15],
    ['Former Free Worlds States', 'Duchy of Andurien', 'attribute:intelligence', 25],
    ['Former Free Worlds States', 'Regulan Fiefs', 'trait:gregarious', 75],
    ['Former Free Worlds States', 'Unaligned Former League Worlds', 'skill:appraisal', 15]
  ] as const)('restores %s / %s', async (parent, origin, Stat, Quantity) => {
    const view = originFixture(parent, origin, 3145, 49);
    await fillChoices(view);
    const stage = await restoreStageZero(view);
    expect(stage.affiliationExperience).toContainEqual({ Stat, Quantity });
  });
});

describe('Independent origins', () => {
  it('restores the Dark Age Mercenary origin for an older character', async () => {
    const view = originFixture('Independent', 'Mercenary', 3101, 51);
    await fillChoices(view);
    const stage = await restoreStageZero(view);
    expect(stage.affiliationExperience).toContainEqual({ Stat: 'trait:rank', Quantity: 20 });
  });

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
