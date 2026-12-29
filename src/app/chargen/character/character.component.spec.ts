import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bundledRules } from '../../rules-engine/rules-files';
import { SourcedAward, WrapUpStepComponent } from '../stages/wrap-up-step/wrap-up-step.component';
import { AppModule } from '../../app.module';
import { Affiliation } from '../stages/affiliation';
import { Character, Option } from '../../character/character';
import { provideTestRules, testWorld } from '../../rules-engine/testing/fixtures';
import { all, choose, chooseText, one, optionTexts, settle, type } from '../../testing/dom';
import { RngService } from '../../utils/rng.service';
import { CharacterComponent } from './character.component';
import { SavedCharacter } from '../../character/saved';
import { parseSavedCharacter } from '../../character/parse-saved';
import { QueryList } from '@angular/core';
import { Stage3Component } from '../stages/stage3/stage3.component';
import { availableSchools } from '../stages/stage3/schooling';
import { EvaluationContext } from '../../rules-engine/evaluate';
import { availableModules, civilianJobFieldMatches, ModuleStageComponent } from '../stages/module-stage/module-stage.component';
import { applicable } from '../../rules-engine/experience';
import { RulesService } from '../../rules-engine/rules.service';

async function fillChoices(fixture: ComponentFixture<CharacterComponent>, host: Element) {
  for (let i = 0; i < 30; i++) {
    const clanService = host.querySelector<HTMLInputElement>('input.clan-service:not(:checked)');
    if (clanService) {
      clanService.checked = true;
      clanService.dispatchEvent(new Event('change'));
      await settle(fixture);
      continue;
    }
    const input = [...host.querySelectorAll<HTMLInputElement>('input[type="text"]')].find(item => !item.value);
    if (input) { await type(fixture, input, 'Test'); continue; }
    const select = [...host.querySelectorAll<HTMLSelectElement>('select[title="or"], app-stat-choice select')].find(item => item.selectedIndex <= 0 && [...item.options].some((option, index) => index > 0 && !option.disabled));
    if (select) { await choose(fixture, select, [...select.options].findIndex((option, index) => index > 0 && !option.disabled)); continue; }
    break;
  }
}

async function newCharacter() {
  const fixture = TestBed.createComponent(CharacterComponent);
  fixture.componentRef.setInput('character', new Character({ Option: Option.Create }));
  await settle(fixture);
  return fixture;
}

function configureBundledOrigins() {
  TestBed.configureTestingModule({ imports: [AppModule], providers: [
    provideTestRules(bundledRules), { provide: RngService, useValue: { Roll: () => 3 } }
  ] });
}

async function restoreOrigin(primary: string, origin: string, campaign = '3076') {
  const view = await newCharacter();
  await type(view, '#startingYear', campaign, 'change');
  await type(view, '#startingAge', '25', 'change');
  await chooseText(view, 'app-stage0 #aff', primary);
  await chooseText(view, 'app-stage0 #subaff', origin);
  await fillChoices(view, one(view, 'app-stage0'));
  const source = view.componentInstance;
  expect(source.stageZero?.isComplete).toBe(true);
  const loaded = await newCharacter();
  expect(loaded.componentInstance.restore(source.snapshot()!)).toEqual([]);
  await settle(loaded);
  expect(loaded.componentInstance.affiliationExperience).toEqual(source.affiliationExperience);
  return loaded.componentInstance;
}

async function bloodSpiritOrigin(campaign: number, caste: string) {
  const view = await newCharacter();
  await type(view, '#startingYear', String(campaign), 'change');
  await type(view, '#startingAge', '25', 'change');
  one<HTMLInputElement>(view, '#goldenCentury').click();
  await settle(view);
  await chooseText(view, '#aff', 'Homeworld Clan');
  await chooseText(view, '#subaff', 'Blood Spirit');
  await chooseText(view, '#caste', caste);
  await fillChoices(view, one(view, 'app-stage0'));
  return view;
}

describe('Golden Century character persistence: origins and childhood', () => {
  beforeEach(configureBundledOrigins);

  // Golden Century pp. 18–19: Widowmaker uses Wolf; Wolverine and Wolf-in-Exile are unavailable.
  it.each([2800, 2801, 2949, 2950])('offers exactly the 18 Golden Century Clan origins in %i', async campaign => {
    const view = await newCharacter();
    await type(view, '#startingYear', String(campaign), 'change');
    await type(view, '#startingAge', '25', 'change');
    one<HTMLInputElement>(view, '#goldenCentury').click();
    await settle(view);
    await chooseText(view, 'app-stage0 #aff', 'Homeworld Clan');
    expect(optionTexts(one<HTMLSelectElement>(view, 'app-stage0 #subaff')).sort()).toEqual([
      'Blood Spirit', 'Burrock', 'Cloud Cobra', 'Coyote', 'Fire Mandrill', 'Ghost Bear', 'Goliath Scorpion',
      "Hell's Horses", 'Ice Hellion', 'Jade Falcon', 'Mongoose', 'Nova Cat', 'Sea Fox', 'Smoke Jaguar',
      'Snow Raven', 'Star Adder', 'Steel Viper', 'Wolf'
    ]);
  });

  // Golden Century p. 19: childhood exclusions follow the campaign, including after the Pirate change.
  it.each([[2800, 'Dark Caste (Independent/Pirate)'], [2950, 'Warrior (Other)']] as const)(
    'enforces childhood exclusions for %i with %s', async (campaign, caste) => {
      const view = await bloodSpiritOrigin(campaign, caste);
      const childhood = optionTexts(one(view, '#bkg1'));
      expect(childhood).not.toContain('Born Mercenary Brat');
      expect(childhood).not.toContain('Nobility');
      await chooseText(view, '#bkg1', 'Farm');
      const first = one(view, 'app-module-stage');
      await fillChoices(view, first);
      one<HTMLInputElement>(view, 'app-module-stage #accept').click();
      await settle(view);
      await fillChoices(view, first);
      expect(view.componentInstance.stageOne?.isComplete).toBe(true);
      expect(optionTexts(one(view, '#bkg2'))).not.toContain('Mercenary Brat');
      await chooseText(view, '#bkg2', 'Farm');
      const saved = view.componentInstance.snapshot()!;
      const loaded = await newCharacter();
      expect(loaded.componentInstance.restore(saved)).toEqual([]);
      await settle(loaded);
      expect(loaded.componentInstance.stageTwo?.currentModule?.Id).toBe('module-2:farm');
      expect(optionTexts(one(loaded, '#bkg2'))).not.toContain('Mercenary Brat');
      const second = saved.stages.find(s => s.stage === 2);
      if (second?.stage !== 2) throw new Error('Missing Stage 2');
      second.module = 'module-2:mercenary-brat';
      const blocked = await newCharacter();
      expect(blocked.componentInstance.restore(saved)).toContainEqual(expect.stringContaining("the background 'module-2:mercenary-brat' isn't offered"));
      expect(blocked.componentInstance.stageTwo?.currentModule).toBeUndefined();
    });

  it('keeps ordinary childhood choices in the same campaign years', async () => {
    const view = await newCharacter();
    await type(view, '#startingYear', '2950', 'change');
    await type(view, '#startingAge', '25', 'change');
    await chooseText(view, '#aff', 'Capellan Confederation');
    await choose(view, '#subaff', 1);
    await fillChoices(view, one(view, 'app-stage0'));
    expect(optionTexts(one(view, '#bkg1'))).toContain('Nobility');
    await chooseText(view, '#bkg1', 'Farm');
    expect(optionTexts(one(view, '#bkg2'))).toContain('Mercenary Brat');
  });
});

describe('Golden Century character persistence: Dark Caste', () => {
  beforeEach(configureBundledOrigins);

  // Golden Century p. 18; core pp. 53, 63: Clan birth, no caste XP, final Independent/Pirate.
  it.each([2800, 2950])('restores a Dark Caste change without offering Independent at birth in %i', async campaign => {
    const view = await newCharacter();
    await type(view, '#startingYear', String(campaign), 'change');
    await type(view, '#startingAge', '25', 'change');
    one<HTMLInputElement>(view, '#goldenCentury').click();
    await settle(view);
    expect(optionTexts(one<HTMLSelectElement>(view, '#aff'))).toEqual(['Homeworld Clan']);
    await chooseText(view, '#aff', 'Homeworld Clan');
    await chooseText(view, '#subaff', 'Blood Spirit');
    await chooseText(view, '#caste', 'Dark Caste (Independent/Pirate)');
    expect(view.componentInstance.stageZero?.isComplete).toBe(false);
    await fillChoices(view, one(view, 'app-stage0'));
    expect(view.componentInstance.stageZero?.isComplete).toBe(true);
    const parsed = parseSavedCharacter(JSON.stringify(view.componentInstance.snapshot()));
    if ('problems' in parsed) throw new Error(parsed.problems.join());
    const loaded = await newCharacter();
    const character = loaded.componentInstance;
    expect(character.restore(parsed.character)).toEqual([]);
    await settle(loaded);
    const origin = character.stageZero!;
    expect(origin.birthAffiliation?.tags()).toContain('affiliation:clan-blood-spirit');
    expect(origin.birthAffiliation?.overlay).toBeUndefined();
    expect(character.stageOne?.affiliation).toBe(origin.currentAffiliation);
    expect(one(loaded, 'app-stage0').textContent).toContain('25 XP + 25 XP');
    expect(optionTexts(one(loaded, '#bkg1'))).not.toContain('Nobility');
    expect(origin.currentAffiliation?.primary.Id).toBe('affiliation:independent');
    expect(origin.currentAffiliation?.tags()).toEqual(['affiliation:independent', 'subaffiliation:independent-pirate', 'rule:independent-school-exclusions']);
    expect(origin.affReqs).toEqual([{ Strict: true, And: [{ Stat: 'trait:title', Op: '=', Level: 0 }] }]);
    expect(character.affiliationExperience).toEqual(view.componentInstance.affiliationExperience);
    expect(character.affiliationExperience).toEqual(expect.arrayContaining([
      { Stat: 'trait:compulsion', Params: { trigger: 'Distrust of Inner Sphere' }, Quantity: -100 },
      { Stat: 'skill:protocol', Params: { subskill: 'Clan' }, Quantity: 12 },
      { Stat: 'trait:equipped', Quantity: -13 }, { Stat: 'trait:equipped', Quantity: -10 },
      { Stat: 'skill:negotiation', Quantity: 2 }, { Stat: 'skill:perception', Quantity: 7 },
      { Stat: 'skill:language', Params: { subskill: 'Test' }, Quantity: 5 },
      { Stat: 'skill:acting', Quantity: 5 }, { Stat: 'skill:escape-artist', Quantity: 5 },
      { Stat: 'skill:martial-arts', Quantity: 5 }, { Stat: 'skill:martial-arts', Quantity: 7 }
    ]));
    await chooseText(loaded, '#bkg1', 'Farm');
    expect(loaded.nativeElement.querySelector('#changeAff1')).toBeNull();
    await chooseText(loaded, '#caste', 'Warrior (Other)');
    expect(origin.currentAffiliation?.primary.Id).toBe('affiliation:homeworld-clan');
    expect(character.affiliationExperience).toContainEqual({ Stat: 'trait:equipped', Quantity: -25 });
    expect(character.affiliationExperience.some(a => a.Stat === 'skill:acting')).toBe(false);
  });
});

describe('Golden Century character persistence: Stage 3', () => {
  beforeEach(configureBundledOrigins);

  // Golden Century p. 19: Warriors skip Stage 3; other castes cannot take Military or Police/Intelligence schools.
  it.each(['Warrior (Other)', 'Merchant', 'Dark Caste (Independent/Pirate)'])('limits Golden Century Stage 3 for %s', async caste => {
    const view = await bloodSpiritOrigin(2800, caste);
    for (const stage of [1, 2]) {
      const host = all(view, 'app-module-stage')[stage - 1];
      await chooseText(view, '#bkg' + stage, 'Farm');
      await fillChoices(view, host);
      host.querySelector<HTMLInputElement>('#accept')!.click();
      await settle(view);
      await fillChoices(view, host);
    }
    const character = view.componentInstance;
    expect(character.stageTwo?.isComplete).toBe(true);
    const warrior = caste === 'Warrior (Other)';
    expect(character.stage3Offer.available).toBe(!warrior);
    character.stage3Offer.add();
    await settle(view);
    if (warrior) {
      expect(view.nativeElement.querySelector('#bkg3')).toBeNull();
      const saved = character.snapshot()!;
      saved.stages.push({ stage: 3, school: 'school:technical-college', fields: [],
        experience: { or: [], params: [], picks: [], shares: [] }, lifeEvent: saved.stages[1].lifeEvent });
      const blocked = await newCharacter();
      expect(blocked.componentInstance.restore(saved)).toContainEqual(expect.stringContaining('Warrior'));
      expect(blocked.nativeElement.querySelector('#bkg3')).toBeNull();
      return;
    }
    const schools = optionTexts(one(view, '#bkg3'));
    for (const label of ['Military Academy', 'Military Enlistment', 'Family Training', 'Officer Candidate School',
      'Police Academy', 'Intelligence Operative Training']) expect(schools).not.toContain(label);
    await chooseText(view, '#bkg3', 'Technical College');
    const saved = character.snapshot()!;
    const loaded = await newCharacter();
    expect(loaded.componentInstance.restore(saved)).toEqual([]);
    expect(loaded.componentInstance.snapshot()?.stages[2]).toMatchObject({ school: 'school:technical-college' });
    const third = saved.stages[2];
    if (third.stage !== 3) throw new Error('Missing Stage 3');
    third.school = 'school:police-academy';
    const blocked = await newCharacter();
    expect(blocked.componentInstance.restore(saved)).toContainEqual(expect.stringContaining("the school 'school:police-academy' isn't offered"));
  });
});

describe('Golden Century character persistence: Battle Language', () => {
  beforeEach(configureBundledOrigins);

  // Era Digest: Golden Century, Goliath Scorpion. Language/Secondary is separate from the birth language.
  it('restores Battle Language XP only for warriors and removes it on a caste change', async () => {
    const view = await newCharacter();
    await type(view, '#startingYear', '2900', 'change');
    one<HTMLInputElement>(view, '#goldenCentury').click();
    await settle(view);
    await chooseText(view, '#aff', 'Homeworld Clan');
    await chooseText(view, '#subaff', 'Goliath Scorpion');
    await chooseText(view, '#caste', 'MechWarrior');
    const battle = 'Goliath Scorpion Battle Language';
    const [trait, language] = all<HTMLSelectElement>(view, 'app-stage0 app-stage0-subaff select[title="or"]');
    expect(optionTexts(language)).toEqual(['Russian', battle]);
    await choose(view, trait, 4);
    await chooseText(view, language, battle);
    await chooseText(view, 'li.lang select[title="or"]', battle);
    await fillChoices(view, one(view, 'app-stage0'));
    expect(view.componentInstance.stageZero?.isComplete).toBe(true);
    const parsed = parseSavedCharacter(JSON.stringify(view.componentInstance.snapshot()));
    if ('problems' in parsed) throw new Error(parsed.problems.join());
    const loaded = await newCharacter();
    const character = loaded.componentInstance;
    expect(character.restore(parsed.character)).toEqual([]);
    await settle(loaded);
    const secondary = (subskill: string) => ({ Stat: 'skill:language', Params: { subskill }, Quantity: 10 });
    expect(character.affiliationExperience).toContainEqual(secondary(battle));
    const birthLanguage = (component: typeof character) => component.stageZero?.language?.Params?.['subskill'];
    expect(birthLanguage(character)).toBe(battle);
    const aptitude = { Stat: 'trait:natural-aptitude', Params: { skill: 'skill:interest', subskill: 'Test' }, Quantity: 50 };
    expect(character.affiliationExperience).toContainEqual(aptitude);
    await chooseText(loaded, '#caste', 'Merchant');
    expect(birthLanguage(character)).not.toBe(battle);
    expect(character.affiliationExperience).not.toContainEqual(secondary(battle));
    expect(character.affiliationExperience).toContainEqual(secondary('Russian'));
    expect(character.affiliationExperience).toContainEqual(aptitude);
    expect(optionTexts(one(loaded, 'li.lang select[title="or"]'))).toEqual(['English', 'Russian']);
    await chooseText(loaded, 'li.lang select[title="or"]', 'English');
    await fillChoices(loaded, one(loaded, 'app-stage0'));
    const civilian = await newCharacter();
    expect(civilian.componentInstance.restore(character.snapshot()!)).toEqual([]);
    await settle(civilian);
    expect(civilian.componentInstance.affiliationExperience).toEqual(character.affiliationExperience);
    expect(birthLanguage(civilian.componentInstance)).toBe('English');
  });
});

function checkClanSkills(loaded: Fixture, [clan, campaign]: ClanAward) {
  if (clan === 'Wolf') {
    const picks = loaded.componentInstance.affiliationExperience.filter(a => a.Quantity === 5 && a.Stat.startsWith('skill:'));
    expect(picks).toEqual(campaign === '2800' ? [
      { Stat: 'skill:interest', Params: { subskill: 'Test' }, Quantity: 5 },
      { Stat: 'skill:leadership', Quantity: 5 }, { Stat: 'skill:negotiation', Quantity: 5 }
    ] : [
      { Stat: 'skill:negotiation', Quantity: 5 }, { Stat: 'skill:perception', Quantity: 5 },
      { Stat: 'skill:strategy', Quantity: 5 }
    ]);
  }
  if (clan === 'Steel Viper') expect(loaded.componentInstance.stageZero?.affReqs).toContainEqual({
    Stat: 'trait:trueborn', Op: '>=', Level: 2
  });
  if (clan === 'Coyote') expect(loaded.componentInstance.affiliationExperience).toContainEqual({
    Stat: 'skill:survival', Params: { subskill: 'Test' }, Quantity: 5
  });
  if (clan === 'Fire Mandrill') expect(loaded.componentInstance.affiliationExperience).toEqual(expect.arrayContaining([
    { Stat: 'attribute:edge', Quantity: -20 },
    { Stat: 'skill:language', Params: { subskill: 'Chinese' }, Quantity: 20 },
    { Stat: 'skill:tactics', Params: { subskill: 'infantry' }, Quantity: 10 }
  ]));
}

function checkClanTraits(loaded: Fixture, [clan, , award]: ClanAward) {
  if (clan === 'Ghost Bear') expect(loaded.componentInstance.affiliationExperience).toContainEqual({
    Stat: 'skill:art', Params: { subskill: 'Test' }, Quantity: 10
  });
  if (clan === 'Smoke Jaguar') {
    const ledger = loaded.componentInstance.ledger;
    const hate = award.Stat === 'trait:compulsion';
    expect(ledger.xp({ Stat: 'trait:compulsion', Params: { trigger: 'Distrust Nova Cats' } })).toBe(-75);
    expect(ledger.xp({ Stat: 'trait:compulsion', Params: { trigger: 'Hate Clan Mongoose' } })).toBe(hate ? -100 : 0);
    expect(ledger.xp({ Stat: 'trait:reputation' })).toBe(hate ? -75 : -175);
  }
  if (clan === 'Jade Falcon') {
    const compulsion = (trigger: string) => loaded.componentInstance.ledger.xp({ Stat: 'trait:compulsion', Params: { trigger } });
    expect(compulsion('Falcon Pride')).toBe(-100);
    expect(compulsion('Hate Clan Wolf')).toBe(-50);
    expect(compulsion('Hate Steel Vipers')).toBe(0);
  }
  if (clan === 'Ice Hellion') {
    const ledger = loaded.componentInstance.ledger;
    expect(ledger.xp({ Stat: 'skill:interest', Params: { subskill: 'Clan Remembrance' } })).toBe(35);
    expect(ledger.xp({ Stat: 'trait:combat-sense' })).toBe(50);
    expect(ledger.xp({ Stat: 'skill:swimming' })).toBe(0);
  }
}

async function chooseClanAwards(view: Fixture, [clan, campaign, award]: ClanAward) {
  if (clan === 'Wolf' && campaign === '2950') {
    const picks = all<HTMLSelectElement>(view, 'app-stage0 app-stage0-subaff app-pick-exp select[title="or"]');
    await chooseText(view, picks[0], 'Negotiation');
    await chooseText(view, picks[1], 'Perception');
    await chooseText(view, picks[2], 'Strategy');
  }
  if (clan === 'Smoke Jaguar') await choose(view, 'app-stage0 app-stage0-subaff select[title="or"]', award.Stat === 'trait:compulsion' ? 1 : 2);
  if (clan === 'Coyote') await choose(view, 'app-stage0 app-stage0-subaff select[title="or"]', 3);
  if (clan === 'Fire Mandrill') {
    const scope = 'app-stage0 app-stage0-subaff';
    const [attribute, trait, skill] = all<HTMLSelectElement>(view, scope + ' select[title="or"]');
    await choose(view, attribute, 7);
    await choose(view, trait, campaign === '2800' ? 5 : 4);
    if (campaign === '2950') await chooseText(view, scope + ' app-or-exp app-stat-choice select', 'Computers');
    await choose(view, skill, 5);
  }
}

  // Era Digest: Golden Century, Homeworld Clan sub-affiliations.
const clanAwards = [
  ['Blood Spirit', '2800', { Stat: 'trait:equipped', Quantity: -25 }],
  ['Blood Spirit', '2950', { Stat: 'trait:equipped', Quantity: -25 }],
  ['Burrock', '2800', { Stat: 'trait:compulsion', Params: { trigger: 'Hate Clan Blood Spirit' }, Quantity: -50 }],
  ['Ghost Bear', '2870', { Stat: 'trait:compulsion', Params: { trigger: 'Hate Clan Wolf' }, Quantity: -100 }],
  ['Ice Hellion', '2800', { Stat: 'skill:survival', Params: { subskill: 'Arctic' }, Quantity: 10 }],
  ['Ice Hellion', '2950', { Stat: 'skill:survival', Params: { subskill: 'Arctic' }, Quantity: 10 }],
  ['Jade Falcon', '2800', { Stat: 'trait:compulsion', Params: { trigger: 'Falcon Pride' }, Quantity: -100 }],
  ['Wolf', '2800', { Stat: 'trait:compulsion', Params: { trigger: 'Wolf Pride' }, Quantity: -100 }],
  ['Wolf', '2950', { Stat: 'skill:protocol', Params: { subskill: 'Wolf' }, Quantity: 10 }],
  ['Steel Viper', '2800', { Stat: 'trait:compulsion', Params: { trigger: 'Clan Honor' }, Quantity: -75 }],
  ['Steel Viper', '2950', { Stat: 'skill:survival', Params: { subskill: 'Test' }, Quantity: 15 }],
  ['Star Adder', '2800', { Stat: 'trait:compulsion', Params: { trigger: 'Clan Honor' }, Quantity: -50 }],
  ['Star Adder', '2950', { Stat: 'skill:leadership', Quantity: 5 }],
  ['Snow Raven', '2800', { Stat: 'trait:compulsion', Params: { trigger: 'Paranoia' }, Quantity: -200 }],
  ['Snow Raven', '2950', { Stat: 'skill:zero-g-operations', Quantity: 15 }],
  ['Smoke Jaguar', '2800', { Stat: 'trait:compulsion', Params: { trigger: 'Hate Clan Mongoose' }, Quantity: -100 }],
  ['Smoke Jaguar', '2950', { Stat: 'trait:reputation', Quantity: -100 }],
  ['Sea Fox', '2800', { Stat: 'attribute:edge', Quantity: -50 }],
  ['Sea Fox', '2950', { Stat: 'skill:protocol', Params: { subskill: 'Diamond Shark' }, Quantity: 10 }],
  ['Nova Cat', '2800', { Stat: 'trait:sixth-sense', Quantity: 100 }],
  ['Nova Cat', '2950', { Stat: 'skill:interest', Params: { subskill: 'Nova Cat Vision Quest' }, Quantity: 15 }],
  ['Mongoose', '2800', { Stat: 'attribute:willpower', Quantity: 10 }],
  ['Mongoose', '2950', { Stat: 'skill:protocol', Params: { subskill: 'Mongoose' }, Quantity: 10 }],
  ['Jade Falcon', '2950', { Stat: 'trait:compulsion', Params: { trigger: 'Hate Clan Wolf' }, Quantity: -50 }],
  ['Ghost Bear', '2922', { Stat: 'trait:compulsion', Params: { trigger: "Hate Hell's Horses" }, Quantity: -200 }],
  ["Hell's Horses", '2921', { Stat: 'trait:compulsion', Params: { trigger: 'Hate Fire Mandrill' }, Quantity: -100 }],
  ["Hell's Horses", '2922', { Stat: 'trait:compulsion', Params: { trigger: 'Hate Ghost Bears' }, Quantity: -200 }],
  ['Cloud Cobra', '2900', { Stat: 'skill:interest', Params: { subskill: 'Theology/Test' }, Quantity: 20 }],
  ['Fire Mandrill', '2800', { Stat: 'trait:sixth-sense', Quantity: 100 }],
  ['Fire Mandrill', '2950', { Stat: 'trait:natural-aptitude', Params: { skill: 'skill:computers' }, Quantity: 100 }],
  ['Coyote', '2950', { Stat: 'trait:natural-aptitude', Params: { skill: 'skill:technician', subskill: 'aeronautics' }, Quantity: 20 }]
] as const;

type ClanCase = typeof clanAwards[number];
type ClanAward = [ClanCase[0], ClanCase[1], ClanCase[2]];


async function chooseClanCaste(view: Fixture, [clan, campaign]: ClanAward) {
  await chooseText(view, 'app-stage0 #aff', 'Homeworld Clan');
  if (clan === 'Wolf') expect(one(view, 'app-stage0').textContent).toContain('Widowmaker');
  await chooseText(view, 'app-stage0 #subaff', clan);
  const advanced = (clan === 'Ghost Bear' || clan === "Hell's Horses") && campaign === '2922';
  const naval = clan === 'Snow Raven' && campaign === '2950';
  if (naval) await chooseText(view, '#birth-phenotype', 'Aerospace');
  await chooseText(view, 'app-stage0 #caste', naval ? 'Aerospace (Naval)' : advanced ? 'Elemental (Advanced)' : 'Warrior (Other)');
  return { advanced, naval };
}

describe('Golden Century character persistence: Clan awards', () => {
  beforeEach(configureBundledOrigins);

  it.each(clanAwards)('restores %s and its core caste in %s', async (...row) => {
    const [, campaign, award] = row;
    const view = await newCharacter();
    await type(view, '#startingYear', campaign, 'change');
    await type(view, '#startingAge', '25', 'change');
    one<HTMLInputElement>(view, '#goldenCentury').click();
    await settle(view);
    const { advanced, naval } = await chooseClanCaste(view, row);
    await chooseClanAwards(view, row);
    await fillChoices(view, one(view, 'app-stage0'));
    const source = view.componentInstance;
    expect(source.stageZero?.isComplete).toBe(true);
    const loaded = await newCharacter();
    const parsed = parseSavedCharacter(JSON.stringify(source.snapshot()));
    if ('problems' in parsed) throw new Error(parsed.problems.join());
    expect(loaded.componentInstance.restore(parsed.character)).toEqual([]);
    await settle(loaded);
    expect(one<HTMLInputElement>(loaded, '#goldenCentury').checked).toBe(true);
    expect(loaded.componentInstance.affiliationExperience).toEqual(source.affiliationExperience);
    expect(source.affiliationExperience).toEqual(expect.arrayContaining([
      { Stat: 'trait:compulsion', Params: { trigger: 'Distrust of Inner Sphere' }, Quantity: -200 },
      award, { Stat: 'trait:reputation', Quantity: naval ? 75 : advanced ? 100 : -75 }
    ]));
    if (naval) expect(loaded.componentInstance.ledger.phenotype.id).toBe('phenotype:aerospace');
    checkClanTraits(loaded, row);
    checkClanSkills(loaded, row);
    if (campaign === '2950') {
      await type(loaded, '#startingYear', '2951', 'change');
      expect(loaded.componentInstance.snapshot()?.vitals.goldenCentury).toBeUndefined();
    } else {
      one<HTMLInputElement>(loaded, '#goldenCentury').click();
      await settle(loaded);
    }
    expect(loaded.componentInstance.stageZero?.currentAffiliation).toBeUndefined();
  });
});

describe('Rim Worlds Republic character persistence', () => {
  beforeEach(configureBundledOrigins);

  it.each([
    ['Apollo', 'skill:language', 20, { subskill: 'Portuguese' }],
    ['Erdvynn', 'skill:language', 15, { subskill: 'German' }],
    ['Finmark', 'skill:language', 10, { subskill: 'Finnish' }],
    ['Timbuktu', 'skill:medtech', 20, { subskill: 'general' }]
  ] as const)('restores %s Province (Era Report 2750 p. 153)', async (province, Stat, Quantity, Params) => {
    const character = await restoreOrigin('Rim Worlds Republic', province + ' Province', '2750');
    expect(character.stageOne!.context.tags).toContain('location:periphery');
    expect(character.affiliationExperience).toEqual(expect.arrayContaining([
      { Stat, Quantity, Params },
      { Stat: 'attribute:edge', Quantity: -100 },
      { Stat: 'attribute:willpower', Quantity: 100 },
      { Stat: 'trait:compulsion', Params: { trigger: 'Distrust of the Star League' }, Quantity: -25 },
      { Stat: 'trait:equipped', Quantity: -40 }
    ]));
  });
});

describe('Terran Hegemony character persistence', () => {
  beforeEach(configureBundledOrigins);

  it.each([
    ['Hegemony Citizen', 'trait:connections', 100],
    ['Belter', 'skill:zero-g-operations', 30],
    ['Lunar Citizen', 'attribute:willpower', 40],
    ['Terraformer', 'trait:thick-skinned', 75]
  ] as const)('restores %s (Era Report 2750 p. 152)', async (origin, Stat, Quantity) => {
    const character = await restoreOrigin('Terran Hegemony', origin, '2750');
    expect(character.affiliationExperience).toEqual(expect.arrayContaining([
      { Stat, Quantity },
      { Stat: 'attribute:edge', Quantity: -150 },
      { Stat: 'skill:language', Params: { subskill: 'English' }, Quantity: 25 }
    ]));
    const context = character.stageOne!.context;
    expect(context.tags).toEqual(expect.arrayContaining(['affiliation:terran-hegemony', 'origin:terran']));
    const rules = TestBed.inject(RulesService);
    const trained = { ...context, tags: [...context.tags, 'school:police-academy' as const] };
    const covert = (year: number) => availableModules(rules, rules.year(year)!, 4, trained, {}).find(m => m.Id === 'module-4:covert-operations');
    expect(covert(2750)).toBeUndefined();
    // Core Covert Operations: test routing separately from campaign availability.
    expect(applicable(covert(2788)!.Experience, trained)).toContainEqual({ Stat: 'skill:interrogation', Quantity: 75 });
  });
});

describe('Minor Periphery character persistence', () => {
  beforeEach(configureBundledOrigins);

  it.each([
    ['Fiefdom of Randis', 'attribute:body', 125],
    ['Franklin Fiefs', 'trait:equipped', -60],
    ['Mica Majority', 'attribute:reflexes', 100],
    ['Niops Association', 'attribute:willpower', -110],
    ['Rim Collection', 'trait:fit', 75]
  ] as const)('restores %s with Minor Periphery restrictions and Companion p. 77 modifier', async (origin, Stat, Quantity) => {
    const character = await restoreOrigin('Minor Periphery', origin);
    const awards = character.affiliationExperience;
    expect(awards).toContainEqual({ Stat, Quantity });
    expect(awards).toContainEqual({ Stat: 'trait:equipped', Quantity: -150 });
    expect(awards).toContainEqual({ Stat: 'skill:perception', Quantity: 15 });
    expect(awards.filter(a => a.Quantity === 25)).toHaveLength(3);
    if (origin === 'Franklin Fiefs') {
      expect(awards).toContainEqual({ Stat: 'skill:protocol', Params: { subskill: 'Novo Franklin' }, Quantity: 10 });
      expect(awards.some(a => a.Stat === 'skill:medtech' && a.Quantity === 10)).toBe(true);
    }
    const stage = character.stageOne!;
    const rules = TestBed.inject(RulesService);
    const year = rules.year(3076)!;
    expect(character.modifiersFor(year, stage.currentAffiliation, stage).map(m => m.value)).toEqual([-1]);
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

describe('Deep Periphery character persistence', () => {
  beforeEach(configureBundledOrigins);

  it.each([
    ['Hanseatic League', ['German', 'English'], 'Hanseatic', 10],
    ['Castilian Principalities', ['Spanish', 'German'], 'Castilian', 25],
    ['Umayyad Caliphate', ['Arabic', 'English'], 'Umayyad', 20],
    ['JàrnFòlk', ['JàrnFòlk Norse', 'Danish', 'English', 'German', 'Swedish'], 'JàrnFòlk Families', 15]
  ] as const)('restores %s without the Minor Periphery modifier (core p. 58)', async (origin, languages, subskill, Quantity) => {
    const character = await restoreOrigin('Deep Periphery', origin);
    const awards = character.affiliationExperience;
    expect(awards).toContainEqual({ Stat: 'attribute:willpower', Quantity: 60 });
    expect(awards).toContainEqual({ Stat: 'trait:equipped', Quantity: -80 });
    expect(awards).toContainEqual({ Stat: 'skill:protocol', Params: { subskill }, Quantity });
    if (origin === 'Castilian Principalities') expect(awards).toContainEqual({ Stat: 'attribute:dexterity', Quantity: 25 });
    const stage = character.stageOne!;
    const rules = TestBed.inject(RulesService);
    const year = rules.year(3076)!;
    expect(character.modifiersFor(year, stage.currentAffiliation, stage)).toEqual([]);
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

describe('Major Periphery character persistence', () => {
  beforeEach(configureBundledOrigins);

  it.each([
    ['Magistracy of Canopus', 'English Greek Romanian Spanish Urdu', [-50],
      { Stat: 'skill:streetwise', Params: { subskill: 'Magistracy of Canopus' }, Quantity: 10 }],
    ['Outworlds Alliance', 'English French Japanese', [-50, -50],
      { Stat: 'trait:exceptional-attribute', Params: { attribute: 'attribute:dexterity' }, Quantity: 100 }],
    ['Taurian Concordat', 'English French Spanish', [-50, 75],
      { Stat: 'trait:compulsion', Params: { trigger: 'Hatred of House Davion' }, Quantity: -100 }]
  ] as const)('restores the Star League %s package (Era Report 2750 p. 153)', async (origin, languages, equipped, award) => {
    const character = await restoreOrigin('Other Periphery States', origin, '2750');
    const stage = character.stageOne!;
    expect(stage.context.tags).toContain('location:periphery');
    expect(stage.currentAffiliation.languages(TestBed.inject(RulesService), stage.bindings).map(r => r.Params?.['subskill'])).toEqual(languages.split(' '));
    const awards = character.affiliationExperience;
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
  ] as const)('restores %s and routes Periphery Covert awards', async (origin, languages, Stat, Quantity) => {
    const character = await restoreOrigin('Major Periphery State', origin);
    expect(character.affiliationExperience).toContainEqual({ Stat, Quantity });
    expect(character.affiliationExperience).toContainEqual({ Stat: 'trait:equipped', Quantity: -50 });
    const stage = character.stageOne!;
    const rules = TestBed.inject(RulesService);
    expect(stage.currentAffiliation.languages(rules, stage.bindings).map(r => r.Params?.['subskill'])).toEqual(languages.split(' '));
    const trained = { ...stage.context, tags: [...stage.context.tags, 'school:police-academy' as const] };
    const covert = availableModules(rules, rules.year(3076)!, 4, trained, {}).find(m => m.Id === 'module-4:covert-operations')!;
    expect(applicable(covert.Experience, trained)).toContainEqual({ Stat: 'skill:interrogation', Quantity: 65 });
    expect(applicable(covert.Experience, { ...trained, tags: [...trained.tags, 'choice:covert-independent-current'] }))
      .not.toContainEqual({ Stat: 'skill:interrogation', Quantity: 65 });
  });

  it('requires Marian Citizenship for non-Slave childhood, two Stage 2 schools and all Stage 3', () => {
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

describe('Lyran Commonwealth character persistence', () => {
  beforeEach(configureBundledOrigins);

  it.each([
    ['Alarion and Furillo Provinces', { Stat: 'skill:career', Params: { subskill: 'Test' }, Quantity: 15 }],
    ['Coventry Province', { Stat: 'attribute:willpower', Quantity: 75 }],
    ['District of Donegal', { Stat: 'attribute:strength', Quantity: -15 }],
    ['Federation of Skye', { Stat: 'skill:protocol', Params: { subskill: 'Star League' }, Quantity: 15 }],
    ['Tamar Pact', { Stat: 'skill:language', Params: { subskill: 'Japanese' }, Quantity: 15 }]
  ] as const)('restores %s (Era Report 2750 p. 152)', async (origin, award) => {
    const character = await restoreOrigin('Lyran Commonwealth', origin, '2750');
    const awards = character.affiliationExperience;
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

describe('Free Worlds League character persistence', () => {
  beforeEach(configureBundledOrigins);

  it.each([
    ['Marik Commonwealth', { Stat: 'trait:equipped', Quantity: 50 }],
    ['Principality of Regulus', { Stat: 'skill:interest', Params: { subskill: 'Regulan History' }, Quantity: 15 }],
    ['Duchy of Oriente', { Stat: 'trait:gregarious', Quantity: 30 }],
    ['Stewart Commonwealth', { Stat: 'skill:melee-weapons', Quantity: 15 }],
    ['Other Free Worlds League Worlds', { Stat: 'skill:appraisal', Quantity: 15 }]
  ] as const)('restores %s (Era Report 2750 p. 151)', async (origin, award) => {
    const character = await restoreOrigin('Free Worlds League', origin, '2750');
    expect(character.birthContext?.context.tags).not.toContain('rule:fwl-implant-penalty');
    expect(character.affiliationExperience).toEqual(expect.arrayContaining([
      award,
      { Stat: 'skill:language', Params: { subskill: 'Greek' }, Quantity: 10 },
      { Stat: 'skill:protocol', Params: { subskill: 'Free Worlds League' }, Quantity: 25 }
    ]));
  });

  it.each(['Marik Commonwealth', 'Principality of Regulus', 'Duchy of Oriente', 'Duchy of Andurien', 'Other FWL Worlds'])('restores %s and routes Covert Operations (core p. 56)', async origin => {
    const character = await restoreOrigin('Free Worlds League', origin, '3079');
    expect(character.birthContext?.context.tags).toContain('rule:fwl-implant-penalty');
    expect(character.affiliationExperience).toContainEqual({ Stat: 'skill:language', Params: { subskill: 'Greek' }, Quantity: 15 });
    const stage = character.stageOne!;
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

describe('Order character persistence', () => {
  beforeEach(() => TestBed.configureTestingModule({ imports: [AppModule], providers: [
    provideTestRules(bundledRules), { provide: RngService, useValue: { Roll: () => 3 } }
  ] }));

  it.each(['ComStar', 'Word of Blake'])('keeps the full birth package with %s (core p. 64)', async order => {
    const view = await newCharacter();
    await type(view, '#startingYear', '3081', 'change');
    await type(view, '#startingAge', '24', 'change');
    expect(optionTexts(one(view, 'app-stage0 #aff'))).not.toContain(order);
    await chooseText(view, 'app-stage0 #aff', 'Federated Suns');
    await chooseText(view, 'app-stage0 #subaff', 'Crucis March');
    await fillChoices(view, one(view, 'app-stage0'));
    const birth = view.componentInstance.affiliationExperience;
    await chooseText(view, '#order', order);
    await fillChoices(view, one(view, 'app-stage0'));
    const source = view.componentInstance;
    expect(source.stageZero?.isComplete).toBe(true);
    expect(source.affiliationExperience).toEqual(expect.arrayContaining(birth));
    expect(source.stageZero?.languages).toContainEqual({ Stat: 'skill:language', Params: { subskill: { Choose: true } } });
    expect(source.affiliationExperience).toContainEqual({ Stat: 'trait:rank', Quantity: 50 });
    const parsed = parseSavedCharacter(JSON.stringify(source.snapshot()));
    if ('problems' in parsed) throw Error(parsed.problems.join('; '));
    const loaded = await newCharacter();
    expect(loaded.componentInstance.restore(parsed.character)).toEqual([]);
    await settle(loaded);
    expect(loaded.componentInstance.stageZero?.currentAffiliation?.primary.Label).toBe(order);
    expect(loaded.componentInstance.affiliationExperience).toEqual(source.affiliationExperience);
  });

  it.each(['Rasalhague Native', 'Rasalhague Expatriate'])('charges %s once on joining ComStar after childhood', async origin => {
    const view = await newCharacter();
    await type(view, '#startingYear', '3098', 'change');
    await type(view, '#startingAge', '22', 'change');
    await chooseText(view, 'app-stage0 #aff', 'Ghost Bear Dominion');
    await chooseText(view, 'app-stage0 #subaff', origin);
    await fillChoices(view, one(view, 'app-stage0'));
    const source = view.componentInstance;
    const birth = source.affiliationExperience;
    await chooseText(view, '#bkg1', 'Farm');
    one<HTMLInputElement>(view, '#changeAff1').click();
    await settle(view);
    await chooseText(view, 'app-module-stage app-newaff #aff', 'ComStar');
    await fillChoices(view, one(view, 'app-module-stage app-newaff'));
    const joined = source.affiliationExperience;
    const order = source.stageOne!.currentAffiliation;
    const rules = TestBed.inject(RulesService);
    const context = source.stageTwo!.context;
    expect(order.primary.Id).toBe('affiliation:comstar');
    expect(context.tags).toContain('rule:comstar-no-military');
    const realLife = availableModules(rules, rules.year(3092)!, 4, context, {});
    expect(realLife.some(m => m.Id === 'module-4:comstar-word-of-blake-service')).toBe(true);
    expect(realLife.some(m => m.Id === 'module-4:tour-of-duty')).toBe(false);
    expect(joined.slice(0, birth.length)).toEqual(birth);
    expect(joined).toContainEqual({ Stat: 'trait:reputation', Quantity: -250 });
    expect(joined.at(-1)).toEqual({ Stat: 'trait:reputation', Quantity: -100 });
    one<HTMLInputElement>(view, '#external-service').click();
    await settle(view);
    expect(source.affiliationExperience).toEqual(joined);
    const loaded = await newCharacter();
    expect(loaded.componentInstance.restore(source.snapshot()!)).toEqual([]);
    await settle(loaded);
    expect(loaded.componentInstance.affiliationExperience).toEqual(joined);
  });
});

describe('Independent character persistence', () => {
  it.each([
    ['Antallos', 'English'], ['Astrokaszy', 'Arabic'], ['Generic', 'Test'], ['Mercenary', 'English'],
    ['Pirate', 'Test'], ['Spacer', 'English'], ['Tortuga', 'English']
  ])('restores %s picks and language (core p. 63)', async (origin, language) => {
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(bundledRules), { provide: RngService, useValue: { Roll: () => 3 } }] });
    const view = await newCharacter();
    await type(view, '#startingYear', '3100', 'change');
    await type(view, '#startingAge', '24', 'change');
    await chooseText(view, 'app-stage0 #aff', 'Independent');
    await chooseText(view, 'app-stage0 #subaff', origin);
    await fillChoices(view, one(view, 'app-stage0'));
    const source = view.componentInstance;
    expect(source.stageZero?.isComplete).toBe(true);
    expect(source.stageZero?.language?.Params?.['subskill']).toBe(language);
    const modules = [...source.stageOne!.modules, ...source.stageTwo!.modules].map(m => m.Id);
    expect(modules.includes('module-1:born-mercenary-brat')).toBe(origin === 'Mercenary');
    if (['Antallos', 'Pirate', 'Tortuga'].includes(origin)) {
      for (const id of ['module-1:nobility', 'module-2:preparatory-school', 'module-2:military-school'])
        expect(modules).not.toContain(id);
    }
    const saved = source.snapshot()!;
    const loaded = await newCharacter();
    expect(loaded.componentInstance.restore(saved)).toEqual([]);
    await settle(loaded);
    expect(loaded.componentInstance.stageZero?.isComplete).toBe(true);
    expect(loaded.componentInstance.stageZero?.language).toEqual(source.stageZero?.language);
    expect(loaded.componentInstance.affiliationExperience).toEqual(source.affiliationExperience);
  });
});

it.each([3134, 3135, 3136])('restores TankWarrior Cavalry training and aptitude in %i', async campaign => {
  TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(bundledRules)] });
  const view = await newCharacter();
  await type(view, '#startingYear', String(campaign), 'change');
  await type(view, '#startingAge', '24', 'change');
  await chooseText(view, '#aff', 'Inner Sphere Clans');
  await chooseText(view, '#subaff', "Hell's Horses");
  await chooseText(view, '#caste', 'TankWarrior');
  await fillChoices(view, one(view, 'app-stage0'));
  await chooseText(view, '#bkg1', 'Trueborn Crèche');
  await choose(view, 'app-module-stage select[title="or"]', 3);
  const first = one(view, 'app-module-stage');
  await fillChoices(view, first);
  one<HTMLInputElement>(view, 'app-module-stage #accept').click();
  await settle(view);
  await fillChoices(view, first);
  expect(view.componentInstance.stageOne?.isComplete).toBe(true);
  await chooseText(view, '#bkg2', 'Trueborn Sibko');
  await chooseText(view, '#bkgopt2', 'Cavalry');
  const second = all(view, 'app-module-stage')[1];
  await fillChoices(view, second);
  second.querySelector<HTMLInputElement>('#accept')!.click();
  await settle(view);
  await fillChoices(view, second);
  expect(view.componentInstance.stageTwo?.isComplete).toBe(true);
  const loaded = await newCharacter();
  expect(loaded.componentInstance.restore(view.componentInstance.snapshot()!)).toEqual([]);
  await settle(loaded);
  const character = loaded.componentInstance;
  expect(character.snapshot()).toEqual(view.componentInstance.snapshot()!);
  const stage = character.stageTwo!;
  expect(stage.nextStage).toBe(4);
  expect(stage.currentCost).toBe(1600);
  expect(stage.fieldRebate).toBe(110);
  const cavalry = stage.acquiredFieldGroups.find(group => group.id === 'field:clan-cavalry')!;
  expect(cavalry.skills.map(s => s.Quantity)).toEqual([50, 50, 50, 50, 50]);
  expect(character.ledger.phenotype.id).toBe('phenotype:mechwarrior');
  expect(character.ledger.phenotype.fieldAptitudeField).toBe('field:clan-cavalry');
  for (const skill of cavalry.skills) expect(character.aptitudeModifier(skill)).toBe(campaign < 3135 ? 0 : -1);
  expect(character.aptitudeModifier({ Stat: 'skill:gunnery', Params: { subskill: 'mech' }, Quantity: 10 })).toBe(0);
  expect(character.aptitudeModifier({ Stat: 'skill:gunnery', Params: { subskill: 'sea' }, Quantity: 10 })).toBe(0);
}, 30000);

async function chooseGhostBearPilot(view: Fixture, campaign: number) {
  await type(view, '#startingYear', String(campaign), 'change');
  await type(view, '#startingAge', '24', 'change');

  if (campaign < 2951) {
    one<HTMLInputElement>(view, '#goldenCentury').click();
    await settle(view);
  }
  await chooseText(view, 'app-stage0 #aff', campaign < 2951 ? 'Homeworld Clan' : 'Rasalhague Dominion');
  await chooseText(view, 'app-stage0 #subaff', campaign < 2951 ? 'Ghost Bear' : 'Ghost Bear Clansman');
  await chooseText(view, 'app-stage0 #caste', 'Aerospace');
  await fillChoices(view, one(view, 'app-stage0'));
  await chooseText(view, '#bkg1', 'Trueborn Crèche');
  const phenotype = one<HTMLSelectElement>(view, 'app-module-stage select[title="or"]');
  await choose(view, phenotype, 3);
  if (campaign === 2925) {
    const first = one(view, 'app-module-stage');
    await fillChoices(view, first);
    one<HTMLInputElement>(view, 'app-module-stage #accept').click();
    await settle(view);
    await fillChoices(view, first);
    expect(view.componentInstance.stageOne?.isComplete).toBe(true);
  }
  await chooseText(view, '#bkg2', 'Trueborn Sibko');
  await chooseText(view, '#bkgopt2', 'Aerospace');
}

describe('Dominion origins', () => {
  it.each([2924, 2925, 2926, 3145])('substitutes one Fighter Pilot skill for Ghost Bear MechWarrior aptitude in %i', async campaign => {
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(bundledRules)] });
    const view = await newCharacter();
    const component = view.componentInstance;
    await chooseGhostBearPilot(view, campaign);

    const reqs = JSON.stringify(component.stageTwo!.reqs);
    expect(reqs).toContain('mechwarrior');
    expect(JSON.stringify(component.stageTwo!.optionReq)).toContain('mechwarrior');
    expect(component.ledger.phenotype.id).toBe('phenotype:mechwarrior');
    // Golden Century Phenotypes: no Field Aptitude through birth year 2900.
    if (campaign - 24 <= 2900) {
      expect(component.ghostBearPilotSkills).toBeUndefined();
      expect(component.aptitudeModifier({ Stat: 'skill:gunnery', Params: { subskill: 'aerospace' }, Quantity: 80 })).toBe(0);
      return;
    }
    expect(component.ghostBearPilotSkills).toHaveLength(5);

    await choose(view, one(view, '#pilot-aptitude'), 1);
    expect(component.ghostBearPilotSkill).toBe(component.ghostBearPilotSkills![0].key);
    expect(component.aptitudeModifier({ Stat: 'skill:gunnery', Params: { subskill: 'aerospace' }, Quantity: 80 })).toBe(-1);
    expect(component.aptitudeModifier({ Stat: 'skill:piloting', Params: { subskill: 'aerospace' }, Quantity: 80 })).toBe(0);
    expect(component.aptitudeModifier({ Stat: 'skill:gunnery', Params: { subskill: 'mech' }, Quantity: 80 })).toBe(0);
    expect(component.snapshot()?.ghostBearPilotSkill).toBe(component.ghostBearPilotSkills![0].key);
    if (campaign === 2925) {
      const loaded = await newCharacter();
      const saved = parseSavedCharacter(JSON.stringify(component.snapshot()));
      if ('problems' in saved) throw new Error(saved.problems.join());
      expect(loaded.componentInstance.restore(saved.character)).toEqual([]);
      await settle(loaded);
      expect(loaded.componentInstance.ghostBearPilotSkill).toBe(component.ghostBearPilotSkill);
      expect(loaded.componentInstance.aptitudeModifier({ Stat: 'skill:gunnery', Params: { subskill: 'aerospace' }, Quantity: 80 })).toBe(-1);
    }
  });

  it('restores a Rasalhague native with both primary languages and no caste', async () => {
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(bundledRules), { provide: RngService, useValue: { Roll: () => 3 } }] });
    const view = await newCharacter();
    await type(view, '#startingYear', '3145', 'change');
    await type(view, '#startingAge', '24', 'change');
    await chooseText(view, 'app-stage0 #aff', 'Rasalhague Dominion');
    await chooseText(view, 'app-stage0 #subaff', 'Rasalhague Native');
    await fillChoices(view, one(view, 'app-stage0'));
    expect(view.componentInstance.stageZero?.isComplete).toBe(true);
    one<HTMLInputElement>(view, '#external-service').click();
    await settle(view);
    expect(view.componentInstance.character.joinedExternalService).toBe(true);
    expect(view.componentInstance.affiliationExperience.filter(a => a.Stat === 'trait:reputation' && a.Quantity === -100)).toHaveLength(1);
    const saved = view.componentInstance.snapshot()!;
    const loaded = await newCharacter();
    expect(loaded.componentInstance.restore(saved)).toEqual([]);
    await settle(loaded);
    expect(loaded.componentInstance.character.joinedExternalService).toBe(true);
    expect(loaded.componentInstance.snapshot()).toEqual(saved);
    expect(loaded.componentInstance.affiliationExperience).toEqual(view.componentInstance.affiliationExperience);
    const birth = loaded.componentInstance.stageZero!.currentAffiliation!;
    expect(birth.overlay).toBeUndefined();
    expect(birth.languages(TestBed.inject(RulesService), {}).map(r => r.Params?.['subskill']))
      .toEqual(['English', 'Swedish', 'German', 'Japanese', 'Swedenese']);
  });
});

describe('Free Rasalhague character persistence', () => {
  async function completeChildhood(fixture: ComponentFixture<CharacterComponent>, dominion: boolean) {
    expect(optionTexts(one(fixture, '#bkg1')).includes('Nobility')).toBe(!dominion);
    for (const stage of [1, 2]) {
      const host = all(fixture, 'app-module-stage')[stage - 1];
      if (stage === 2) expect(fixture.componentInstance.stageTwo!.modules.some(m => m.Id === 'module-2:clan-apprenticeship')).toBe(dominion);
      await chooseText(fixture, host.querySelector<HTMLSelectElement>('#bkg' + stage)!, 'Farm');
      await fillChoices(fixture, host);
      host.querySelector<HTMLInputElement>('#accept')!.click();
      await settle(fixture);
      await fillChoices(fixture, host);
    }
  }

  it.each(['Ghost Bear Dominion', 'Clan War Expatriate'])('restores %s and resolves both faction packages', async origin => {
    let die = 0;
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(bundledRules), { provide: RngService, useValue: { Roll: () => (die++ % 2) + 3 } }] });
    const fixture = await newCharacter();
    await type(fixture, '#startingYear', '3100', 'change');
    await type(fixture, '#startingAge', '24', 'change');
    await chooseText(fixture, 'app-stage0 #aff', 'Free Rasalhague Republic');
    await chooseText(fixture, 'app-stage0 #subaff', origin);
    await fillChoices(fixture, one(fixture, 'app-stage0'));
    expect(fixture.componentInstance.stageZero!.grantedTags).not.toContain('location:clan');
    await completeChildhood(fixture, origin === 'Ghost Bear Dominion');
    fixture.componentInstance.stage4Offer.add();
    await settle(fixture);
    await chooseText(fixture, '#bkg4', 'Guerilla Insurgent');
    const saved = fixture.componentInstance.snapshot()!;
    const awards = structuredClone(fixture.componentInstance.Experience);
    const total = fixture.componentInstance.TotalExp;
    const parsed = parseSavedCharacter(JSON.stringify(saved));
    if ('problems' in parsed) throw Error(parsed.problems.join('; '));
    const loaded = await newCharacter();
    expect(loaded.componentInstance.restore(parsed.character)).toEqual([]);
    await settle(loaded);
    expect(loaded.componentInstance.snapshot()).toEqual(saved);
    expect(loaded.componentInstance.Experience).toEqual(awards);
    expect(loaded.componentInstance.TotalExp).toEqual(total);
    const stage = loaded.componentInstance.realLife!.last as ModuleStageComponent;
    expect(stage.moduleExperience).toContainEqual({ Stat: 'trait:prosthetic', Quantity: 50 });
    const rules = TestBed.inject(RulesService);
    const options = (context: typeof stage.context) => availableModules(rules, rules.year(3092)!, 4, context, {});
    expect(options(stage.context).some(m => m.Id === 'module-4:covert-operations')).toBe(false);
    const trained = { ...stage.context, tags: [...stage.context.tags, 'school:police-academy' as const] };
    const covert = options(trained).find(m => m.Id === 'module-4:covert-operations')!;
    expect(applicable(covert.Experience, trained)).toContainEqual({ Stat: 'trait:alternative-id', Quantity: 35 });
    // Core p. 63: later mercenary service does not change birth affiliation.
    const penalty = { Stat: 'trait:reputation', Quantity: -100 };
    expect(loaded.componentInstance.affiliationExperience).not.toContainEqual(penalty);
    one<HTMLInputElement>(loaded, '#external-service').click();
    await settle(loaded);
    expect(loaded.componentInstance.affiliationExperience).toContainEqual(penalty);
  }, 30000);
});

async function startSibko(caste: string) {
  const fixture = await newCharacter();
  await type(fixture, '#startingYear', '3100', 'change');
  await type(fixture, '#startingAge', '24', 'change');
  await chooseText(fixture, 'app-stage0 #aff', 'Inner Sphere Clans');
  await chooseText(fixture, 'app-stage0 #subaff', "Hell's Horses");
  await chooseText(fixture, 'app-stage0 #caste', caste);
  const fill = (host: Element) => fillChoices(fixture, host);
  await fill(one(fixture, 'app-stage0'));
  await settle(fixture);
  expect(fixture.componentInstance.stageZero?.currentAffiliation?.primary.Id).toBe('affiliation:invading-clan');
  expect(fixture.componentInstance.stageZero?.isComplete).toBe(true);
  await chooseText(fixture, 'app-module-stage #bkg1', 'Farm');
  const first = all(fixture, 'app-module-stage')[0];
  await fill(first);
  one<HTMLInputElement>(fixture, 'app-module-stage #accept').click();
  await settle(fixture);
  await fill(first);
  expect(fixture.componentInstance.stageOne?.isComplete).toBe(true);
  const second = all(fixture, 'app-module-stage')[1];
  await chooseText(fixture, second.querySelector<HTMLSelectElement>('#bkg2')!, 'Freeborn Sibko');
  await chooseText(fixture, second.querySelector<HTMLSelectElement>('#bkgopt2')!, 'Cavalry');
  await fill(second);
  second.querySelector<HTMLInputElement>('#accept')!.click();
  await settle(fixture);
  await fill(second);
  expect(fixture.componentInstance.stageTwo?.isComplete).toBe(true);
  expect(fixture.componentInstance.stageTwo?.fieldRebate).toBe(86);
  expect(fixture.componentInstance.stageTwo?.acquiredFieldGroups.map(group => group.id)).toContain('field:clan-cavalry');
  fixture.componentInstance.stage4Offer.add();
  await settle(fixture);
  return fixture;
}

describe('bundled Sibko career character persistence', () => {
  it('restores Cloister picks from both Basic Training and Cavalry', async () => {
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(bundledRules)] });
    const fixture = await startSibko('Warrior (Other)');
    const host = all(fixture, 'app-module-stage')[2];
    await chooseText(fixture, host.querySelector<HTMLSelectElement>('#bkg4')!, 'Cloister Training');
    await fillChoices(fixture, host);
    const stage = fixture.componentInstance.realLife!.last as ModuleStageComponent;
    const picks = [{ option: 'skill:martial-arts' }, { option: 'skill:artillery' },
      { option: 'skill:driving', params: { subskill: 'ground' } }];
    stage.exp!.pickChoices.last.restore(picks, message => { throw new Error(message); });
    await settle(fixture);
    expect(stage.clanWarriorPicksSatisfied).toBe(true);
    const saved = parseSavedCharacter(JSON.stringify(fixture.componentInstance.snapshot()));
    if (!('character' in saved)) throw new Error(saved.problems.join());
    const loaded = TestBed.createComponent(CharacterComponent);
    loaded.componentRef.setInput('character', new Character({ Option: Option.Create }));
    await settle(loaded);
    expect(loaded.componentInstance.restore(saved.character)).toEqual([]);
    await settle(loaded);
    const restored = loaded.componentInstance.realLife!.last as ModuleStageComponent;
    expect(restored.modulePickFields).toHaveLength(1);
    expect(restored.exp!.pickChoices.last.snapshot()).toEqual(picks);
    expect(restored.exp!.pickChoices.last.experience).toEqual([
      { Stat: 'skill:martial-arts', Quantity: 25 }, { Stat: 'skill:artillery', Quantity: 25 },
      { Stat: 'skill:driving', Params: { subskill: 'ground' }, Quantity: 25 }
    ]);
  }, 30000);
});

// TODO: if other specs need these helpers, move them (newCharacter, roundTrip,
// chooseModule, acceptModule, addModule, addSchool, solarisRules) to a shared testing
// file next to ../../testing/dom. Kept here for now so the whole flow is in one place.

type Fixture = ComponentFixture<CharacterComponent>;
type Pick = { option: string; params?: Record<string, string> };
const SLOW = 60000;

const validPicks: Pick[] = [
  { option: 'skill:artillery' }, { option: 'skill:driving', params: { subskill: 'ground' } },
  { option: 'skill:gunnery', params: { subskill: 'ground' } }, { option: 'skill:sensor-operations' }
];
const tourPicks = validPicks.slice(0, 2);
const solarisPicks: Pick[] = [...validPicks, { option: 'skill:martial-arts' }, { option: 'skill:melee-weapons' }];
const insiderPicks: Pick[] = [
  { option: 'skill:protocol', params: { subskill: 'Solaris VII' } },
  ...['administration', 'leadership', 'negotiation', 'training', 'sensor-operations'].map(id => ({ option: `skill:${id}` }))
];
const traderPicks: Pick[] = [
  { option: 'skill:streetwise', params: { subskill: 'Solaris VII' } },
  { option: 'skill:technician', params: { subskill: 'jets' } },
  ...['administration', 'appraisal', 'negotiation'].map(id => ({ option: `skill:${id}` }))
];
const toPick = (skill: { Stat: string; Params?: unknown }): Pick =>
  ({ option: skill.Stat, ...(skill.Params ? { params: skill.Params as Record<string, string> } : {}) });
const throwIssue = (message: string) => { throw new Error(message); };
let merchantCareer: SavedCharacter | undefined;

async function startMerchant() {
  if (!merchantCareer) {
    const fixture = await startSibko('Merchant');
    merchantCareer = structuredClone(fixture.componentInstance.snapshot()!);
    return fixture;
  }
  const fixture = await newCharacter();
  expect(fixture.componentInstance.restore(structuredClone(merchantCareer))).toEqual([]);
  await settle(fixture);
  return fixture;
}

// Bundled rules, adjusted so the Solaris paths fit inside the campaign cutoff.
function solarisRules() {
  const files = structuredClone(bundledRules);
  const module = (id: string) => files.modules.Modules.find(item => item.Id === id)!;
  const farm = module('module-1:farm').Timeline[0];
  if (!('Add' in farm)) throw new Error('missing Farm module');
  farm.Add.Tags = [...(farm.Add.Tags ?? []), 'residence:solaris-vii'];
  for (const id of ['module-4:solaris-insider', 'module-4:to-serve-and-protect'])
    for (const event of module(id).Timeline) if ('Add' in event) event.Add.Duration = 2;
  return files;
}

// Save -> JSON -> parse -> restore into a fresh component; nothing may change.
async function roundTrip(fixture: Fixture) {
  return restoreSnapshot(fixture.componentInstance.snapshot()!);
}

async function restoreSnapshot(saved: SavedCharacter) {
  const parsed = parseSavedCharacter(JSON.stringify(saved));
  if (!('character' in parsed)) throw new Error(parsed.problems.join());
  const loaded = await newCharacter();
  expect(loaded.componentInstance.restore(parsed.character)).toEqual([]);
  await settle(loaded);
  expect(loaded.componentInstance.snapshot()).toEqual(saved);
  return { saved, loaded, last: loaded.componentInstance.realLife!.last as ModuleStageComponent };
}

// startSibko() already adds one empty stage-4 slot; this is its host element.
const lastHost = (fixture: Fixture) => all(fixture, 'app-module-stage').at(-1)!;

async function chooseModule(fixture: Fixture, host: Element, background: string, option?: string) {
  await chooseText(fixture, host.querySelector<HTMLSelectElement>('#bkg4')!, background);
  if (option) await chooseText(fixture, host.querySelector<HTMLSelectElement>('#bkgopt4')!, option);
}

async function acceptModule(fixture: Fixture, host: Element) {
  await fillChoices(fixture, host);
  host.querySelector<HTMLInputElement>('#accept')!.click();
  await settle(fixture);
  await fillChoices(fixture, host);
  return fixture.componentInstance.realLife!.last as ModuleStageComponent;
}

// Adds ANOTHER stage-4 module after the existing ones.
async function addModule(fixture: Fixture, background: string, option?: string) {
  fixture.componentInstance.stage4Offer.add();
  await settle(fixture);
  const host = lastHost(fixture);
  await chooseModule(fixture, host, background, option);
  return host;
}

async function addSchool(fixture: Fixture, school: string, field: string) {
  fixture.componentInstance.stage3Offer.add();
  await settle(fixture);
  const host = one(fixture, 'app-stage3');
  await chooseText(fixture, host.querySelector<HTMLSelectElement>('#bkg3')!, school);
  await chooseText(fixture, host.querySelector<HTMLSelectElement>('#field-0')!, field);
  await fillChoices(fixture, host);
  host.querySelector<HTMLInputElement>('#accept')!.click();
  await settle(fixture);
  await fillChoices(fixture, host);
  return fixture.componentInstance.realLife!.last as Stage3Component;
}

function configureCareer() {
    let die = 0;
    TestBed.configureTestingModule({
      imports: [AppModule],
      providers: [provideTestRules(solarisRules()), { provide: RngService, useValue: { Roll: () => (die++ % 2) + 3 } }]
    });
}

describe('Sibko career Field picks', () => {
  beforeEach(configureCareer);

  it('Civilian Job: only offers skills the Sibko Field grants; restores picks', async () => {
    const fixture = await startMerchant();
    const host = lastHost(fixture);
    await chooseModule(fixture, host, 'Civilian Job');
    const job = await acceptModule(fixture, host);
    expect(job.civilianJobFieldSatisfied).toBe(true);
    expect(job.exp!.pickChoices.last.pickers.first.options.map(ref => ref.Stat)).not.toContain('skill:negotiation');
    job.exp!.pickChoices.last.restore(validPicks, throwIssue);
    await settle(fixture);
    expect(job.civilianJobFieldSatisfied).toBe(true);
    expect(job.isComplete).toBe(true);

    const { last } = await roundTrip(fixture);
    expect(last.isComplete).toBe(true);
    expect(last.civilianJobFieldSatisfied).toBe(true);
    expect(last.careerFieldSkills).toEqual(job.careerFieldSkills);
    expect(last.previousTags).toContain('module-2:freeborn-sibko');
    expect(last.exp!.pickChoices.last.snapshot()).toEqual(validPicks);
  }, SLOW);

  it('Clan Warrior Washout: restores skill losses and hides skills the Field blocks', async () => {
    const fixture = await startMerchant();
    const host = lastHost(fixture);
    await chooseModule(fixture, host, 'Clan Warrior Washout', 'Merchant Caste');
    await fillChoices(fixture, host);
    const washout = fixture.componentInstance.realLife!.last as ModuleStageComponent;
    washout.exp!.pickChoices.last.restore(tourPicks, throwIssue);
    await settle(fixture);

    const { last } = await roundTrip(fixture);
    const losses = last.exp!.pickChoices.last;
    expect(losses.snapshot()).toEqual(tourPicks);
    expect(losses.experience).toEqual([
      { Stat: 'skill:artillery', Quantity: -30 },
      { Stat: 'skill:driving', Params: { subskill: 'ground' }, Quantity: -30 }
    ]);
    expect(losses.pickers.first.options.map(skill => skill.Stat)).not.toContain('skill:martial-arts');
  }, SLOW);
});

describe('Sibko career service', () => {
  beforeEach(configureCareer);

  describe('Tour of Duty', () => {
    async function buildTour(count?: number) {
      const fixture = await startMerchant();
      const host = lastHost(fixture);
      await chooseModule(fixture, host, 'Tour of Duty', 'Clan Tour');
      if (count !== undefined) {
        (fixture.componentInstance.realLife!.last as ModuleStageComponent).changeTourSkillCount(count);
        await settle(fixture);
      }
      const tour = await acceptModule(fixture, host);
      tour.optionalexp!.pickChoices.last.restore(tourPicks, throwIssue);
      await settle(fixture);
      expect(tour.tourSkillPicksSatisfied).toBe(count === tourPicks.length);
      expect(tour.isComplete).toBe(count === tourPicks.length);
      return fixture;
    }

    it('restores the skill count and picks', async () => {
      const fixture = await buildTour(2);
      const { last } = await roundTrip(fixture);
      expect(last.effectiveTourSkillCount).toBe(2);
      expect(last.tourSkillPicksSatisfied).toBe(true);
    }, SLOW);

    it('restores partial picks at the default Tour skill count', async () => {
      const fixture = await buildTour();
      const { last } = await roundTrip(fixture);
      expect(last.effectiveTourSkillCount).toBe(10);
      expect(last.optionalexp!.pickChoices.last.snapshot().slice(0, 2)).toEqual(tourPicks);
      expect(last.isComplete).toBe(false);
    }, SLOW);
  });

  describe('Solaris VII Games taken twice', () => {
    it('charges In For Life on the repeat and persists it', async () => {
      const fixture = await startMerchant();
      const host = lastHost(fixture);
      await chooseModule(fixture, host, 'Solaris VII Games');
      const first = await acceptModule(fixture, host);
      first.exp!.pickChoices.last.restore(solarisPicks, throwIssue);
      await settle(fixture);
      expect(first.solarisFieldPicksSatisfied).toBe(true);
      expect(first.clanServiceConfirmed).toBe(true);
      expect(first.isComplete).toBe(true);

      const repeat = await acceptModule(fixture, await addModule(fixture, 'Solaris VII Games'));
      repeat.exp!.pickChoices.last.restore(solarisPicks, throwIssue);
      await settle(fixture);
      expect(repeat.moduleExperience).toContainEqual({ Stat: 'trait:in-for-life', Quantity: -150 });
      expect(repeat.isComplete).toBe(true);
      const { last } = await roundTrip(fixture);
      expect(last.moduleExperience).toContainEqual({ Stat: 'trait:in-for-life', Quantity: -150 });
      expect(last.moduleExperience).toContainEqual({
        Set: { Options: [{ AnyOf: 'attribute' }, { AnyOf: 'trait' }, { AnyOf: 'skill' }] }, Quantity: 125
      });
      expect(last.solarisFieldPicksSatisfied).toBe(true);
    }, SLOW);
  });
});

describe('Sibko career Solaris Insider', () => {
  beforeEach(configureCareer);

  it('Solaris Insider: restores picks', async () => {
    const fixture = await startMerchant();
    const host = lastHost(fixture);
    await chooseModule(fixture, host, 'Solaris Insider');
    const insider = await acceptModule(fixture, host);
    insider.exp!.pickChoices.last.restore(insiderPicks, throwIssue);
    await settle(fixture);
    expect(insider.insiderFieldPicksSatisfied).toBe(true);
    expect(insider.isComplete).toBe(true);

    const { last } = await roundTrip(fixture);
    expect(last.insiderFieldPicksSatisfied).toBe(true);
    expect(last.exp!.pickChoices.last.experience[0]).toEqual({
      Stat: 'skill:protocol', Params: { subskill: 'Solaris VII' }, Quantity: 25
    });
  }, SLOW);

  // TODO(performance): assess whether the school-to-career variants can share a shorter
  // setup without losing their distinct field sources, awards, and restored choices.
  it('Solaris Insider after a Stage 3 Internship: picks come from the Internship skills', async () => {
    const fixture = await startMerchant();
    const host = lastHost(fixture);
    await chooseModule(fixture, host, 'Solaris Insider');
    const first = await acceptModule(fixture, host);
    first.exp!.pickChoices.last.restore(insiderPicks, throwIssue);
    await settle(fixture);

    const school = await addSchool(fixture, 'Solaris Internship', 'Communications');
    expect(school.isComplete).toBe(true);
    expect(school.internshipFieldSkills).toHaveLength(6);

    const repeat = await acceptModule(fixture, await addModule(fixture, 'Solaris Insider'));
    expect(repeat.moduleExperience).toContainEqual({ Stat: 'trait:in-for-life', Quantity: -100 });
    const picks = school.internshipFieldSkills.map(toPick);
    const picker = repeat.exp!.pickChoices.last;
    expect(picker.pickers.first.options.map(skill => skill.Stat)).toEqual(picks.map(pick => pick.option));
    picker.restore(picks, throwIssue);
    await settle(fixture);
    expect(repeat.insiderFieldPicksSatisfied).toBe(true);
    expect(repeat.isComplete).toBe(true);

    const { last } = await roundTrip(fixture);
    expect(last.moduleExperience).toContainEqual({ Stat: 'trait:in-for-life', Quantity: -100 });
    expect(last.insiderFieldPicksSatisfied).toBe(true);
    expect(last.exp!.pickChoices.last.experience).toEqual(
      school.internshipFieldSkills.map(skill => ({ ...skill, Quantity: 25 })));
  }, SLOW);
});

describe('Sibko career police and merchant picks', () => {
  beforeEach(configureCareer);

  it('To Serve and Protect after Police Academy: picks come from the Academy Field', async () => {
    // into a fresh component, THEN the Police Academy and To Serve and Protect.
    const first = await startMerchant();
    const insiderHost = lastHost(first);
    await chooseModule(first, insiderHost, 'Solaris Insider');
    const insider = await acceptModule(first, insiderHost);
    insider.exp!.pickChoices.last.restore(insiderPicks, throwIssue);
    await settle(first);
    expect(insider.insiderFieldPicksSatisfied).toBe(true);

    const fixture = await newCharacter();
    expect(fixture.componentInstance.restore(first.componentInstance.snapshot()!)).toEqual([]);
    await settle(fixture);

    const school = await addSchool(fixture, 'Police Academy', 'Police Officer');
    expect(school.isComplete).toBe(true);
    const skills = school.acquiredFieldSkills[0];
    expect(skills.length).toBeGreaterThanOrEqual(4);

    const host = await addModule(fixture, 'To Serve and Protect');
    await choose(fixture, host.querySelector<HTMLSelectElement>('#bkgopt4')!, 1);
    const serve = await acceptModule(fixture, host);

    const picks = skills.slice(0, 4).map(toPick);
    const picker = serve.exp!.pickChoices.last;
    // The picker pre-selects defaults; clear them so restore() starts blank.
    picker.selections = Array(4).fill(-1);
    picker.pickers.forEach(p => { p.selectedIndex = 0; });
    fixture.detectChanges(false);
    picker.restore(picks, throwIssue);
    await settle(fixture);
    expect(serve.policeFieldPicksSatisfied).toBe(true);
    expect(serve.isComplete).toBe(true);

    const { last } = await roundTrip(fixture);
    expect(last.policeFieldPicksSatisfied).toBe(true);
  }, SLOW);

  it('Merchant (Free Trader): restores optional skill picks at 20 XP each', async () => {
    const fixture = await startMerchant();
    const host = lastHost(fixture);
    await chooseModule(fixture, host, 'Merchant', 'Free Trader');
    const trader = await acceptModule(fixture, host);
    trader.optionalexp!.pickChoices.last.restore(traderPicks, throwIssue);
    await settle(fixture);
    expect(trader.isComplete).toBe(true);

    const { last } = await roundTrip(fixture);
    expect(last.optionalexp!.pickChoices.last.snapshot()).toEqual(traderPicks);
    expect(last.optionalexp!.pickChoices.last.experience.map(skill => skill.Quantity)).toEqual([20, 20, 20, 20, 20]);
  }, SLOW);
});

describe('resolved core experience', () => {
  it('carries an earlier module Field to Civilian Job without using later Fields', () => {
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(bundledRules)] });
    const character = TestBed.createComponent(CharacterComponent).componentInstance;
    const sibko = TestBed.createComponent(ModuleStageComponent).componentInstance;
    const civilian = TestBed.createComponent(ModuleStageComponent).componentInstance;
    const later = TestBed.createComponent(ModuleStageComponent).componentInstance;
    const skills = [
      { Stat: 'skill:artillery' as const, Quantity: 50 },
      { Stat: 'skill:sensor-operations' as const, Quantity: 50 },
      { Stat: 'skill:gunnery' as const, Params: { subskill: 'land' }, Quantity: 50 },
      { Stat: 'skill:driving' as const, Params: { subskill: 'tracked' }, Quantity: 50 }
    ];
    vi.spyOn(sibko, 'acquiredFieldGroups', 'get').mockReturnValue([{ id: 'field:clan-cavalry', skills }]);
    vi.spyOn(civilian, 'acquiredFieldGroups', 'get').mockReturnValue([]);
    vi.spyOn(later, 'acquiredFieldGroups', 'get').mockReturnValue([{ id: 'field:infantry', skills: [{ Stat: 'skill:small-arms', Quantity: 50 }] }]);
    Object.assign(character, { stageTwo: sibko });
    const realLife = new QueryList<ModuleStageComponent>();
    realLife.reset([civilian, later]);
    character.realLife = realLife;
    expect(character.careerFieldIdsThrough(sibko)).toEqual(['field:clan-cavalry']);
    const fields = character.careerFieldsThrough(sibko);
    expect(civilianJobFieldMatches(skills.map(skill => ({ ...skill, Quantity: 20 })), fields)).toBe(true);
    expect(civilianJobFieldMatches([...skills.slice(0, 3), { Stat: 'skill:small-arms', Quantity: 20 }], fields)).toBe(false);
  });

  it('adds field rebates to the wrap-up pool without changing awarded skill XP', () => {
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(bundledRules)] });
    const component = TestBed.createComponent(CharacterComponent).componentInstance;
    const stage = TestBed.createComponent(Stage3Component).componentInstance;
    vi.spyOn(stage, 'fieldRebate', 'get').mockReturnValue(12);
    const realLife = new QueryList<Stage3Component>();
    realLife.reset([stage]);
    component.realLife = realLife;
    vi.spyOn(component as unknown as { baseAwards: SourcedAward[] }, 'baseAwards', 'get')
      .mockReturnValue([{ Stat: 'skill:running', Quantity: 60, source: 'Stage 3' }]);
    expect(component.ledger.total).toBe(60);
    expect(component.wrapUpState.xpPool).toBe(4952);
    component.onWrapUpAdjustments([{ Stat: 'skill:running', Quantity: 12, source: 'Wrap-up adjustment' }]);
    expect(component.wrapUpState.xpPool).toBe(4940);
  });

  it('exposes the field aptitude modifier for matching character skills', () => {
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(bundledRules)] });
    const component = TestBed.createComponent(CharacterComponent).componentInstance;
    Object.assign(component, { vitals: { age: { yearOfBirth: 3076, startingYear: 3096 } } });
    const raw: SourcedAward[] = [{ Stat: 'trait:phenotype', Params: { phenotype: 'elemental' }, Quantity: 0, source: 'Birth' }];
    vi.spyOn(component as unknown as { baseAwards: SourcedAward[] }, 'baseAwards', 'get').mockReturnValue(raw);
    expect(component.aptitudeModifier({ Stat: 'skill:small-arms', Quantity: 20 })).toBe(-1);
    expect(component.aptitudeModifier({ Stat: 'skill:negotiation', Quantity: 20 })).toBe(0);
    raw[0].Params = { phenotype: 'aerospace' };
    expect(component.aptitudeUnresolved).toBe(false);
    expect(component.aptitudeModifier({ Stat: 'skill:sensor-operations', Quantity: 20 })).toBe(-1);
    expect(component.aptitudeModifier({ Stat: 'skill:small-arms', Quantity: 20 })).toBe(0);
  });
});

describe('biology and trait XP', () => {
  it('retains raw purchases when phenotype and cap-trait rules are edited', () => {
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(bundledRules)] });
    const component = TestBed.createComponent(CharacterComponent).componentInstance;
    const raw: SourcedAward[] = [{ Stat: 'trait:phenotype', Params: { phenotype: 'elemental' }, Quantity: 0, source: 'Birth' }, { Stat: 'attribute:strength', Quantity: 600, source: 'Stage 1' }, { Stat: 'trait:exceptional-attribute', Params: { attribute: 'attribute:strength' }, Quantity: 199, source: 'Stage 1' }];
    vi.spyOn(component as unknown as { baseAwards: SourcedAward[] }, 'baseAwards', 'get').mockReturnValue(raw);
    component.onWrapUpAdjustments([{ Stat: 'attribute:strength', Quantity: 75, source: 'Wrap-up adjustment' }]);
    expect(component.ledger.attributeState('attribute:strength')).toMatchObject({ effective: 8, effectiveMax: 9 });
    raw[2].Quantity = 200;
    expect(component.ledger.attributeState('attribute:strength')).toMatchObject({ effective: 8, effectiveMax: 10 });
    raw[0].Params = { phenotype: 'aerospace' };
    expect(component.ledger.attributeState('attribute:strength')).toMatchObject({ purchased: 6, effective: 5, effectiveMax: 8 });
    expect(component.ledger.xp({ Stat: 'attribute:strength' })).toBe(675);
  });

  it('keeps biology birth-bound across campaign and later affiliation edits, but resolves birth edits', () => {
    const files = structuredClone(bundledRules);
    files.catalog.Phenotypes!.Entities.push({ Id: 'phenotype:custom', Timeline: [
      { From: 3000, Add: { Label: 'Custom', Eligibility: { Tag: 'location:clan' }, Attributes: { 'attribute:strength': { Modifier: 1, Minimum: 1, Maximum: 8 } } } },
      { From: 3060, Set: { Attributes: { 'attribute:strength': { Modifier: 2, Minimum: 1, Maximum: 9 } } } },
      { From: 3070, Remove: true }
    ] });
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(files)] });
    const component = TestBed.createComponent(CharacterComponent).componentInstance;
    const vitals = { yearOfBirth: 3059, startingYear: 3075 };
    const origin = { birthAffiliation: new Affiliation({ Id: 'affiliation:clan-wolf', Tags: ['location:clan'] } as never), experience: [] };
    const stageOne = { currentAffiliation: origin.birthAffiliation, grantedTags: [], experience: [] };
    Object.assign(component, { vitals: { age: vitals }, stageZero: origin, stageOne });
    const raw: SourcedAward[] = [{ Stat: 'trait:phenotype', Params: { phenotype: 'custom' }, Quantity: 0, source: 'Birth' }, { Stat: 'attribute:strength', Quantity: 600, source: 'Stage 1' }];
    vi.spyOn(component as unknown as { baseAwards: SourcedAward[] }, 'baseAwards', 'get').mockReturnValue(raw);
    component.onWrapUpAdjustments([{ Stat: 'attribute:strength', Quantity: 25, source: 'Wrap-up adjustment' }]);
    expect(component.ledger.level({ Stat: 'attribute:strength' })).toBe(7);
    vitals.startingYear = 3090;
    stageOne.currentAffiliation = new Affiliation({ Id: 'affiliation:other', Tags: [] } as never);
    expect(component.ledger.level({ Stat: 'attribute:strength' })).toBe(7);
    expect(component.ledger.phenotype.problems).toEqual([]);
    vitals.yearOfBirth = 3060;
    expect(component.ledger.level({ Stat: 'attribute:strength' })).toBe(8);
    expect(component.ledger.xp({ Stat: 'attribute:strength' })).toBe(625);
    origin.birthAffiliation.primary.Tags = [];
    expect(component.ledger.phenotype.problems.join()).toContain('not eligible');
  });

  it('shares resolved Illiterate state across the ledger and wrap-up and can restore it', async () => {
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(bundledRules)] });
    const fixture = TestBed.createComponent(CharacterComponent);
    const component = fixture.componentInstance;
    const language = { Stat: 'skill:language' as const, Params: { subskill: 'English' }, Quantity: 131, source: 'Stage 1' };
    const base: SourcedAward[] = [language, { Stat: 'trait:illiterate', Quantity: -100, source: 'Stage 1' }];
    vi.spyOn(component as unknown as { baseAwards: SourcedAward[] }, 'baseAwards', 'get').mockReturnValue(base);
    expect(component.ledger.level(language)).toBe(3);
    expect(component.wrapUpState.xpPool).toBe(4969);
    component.onWrapUpAdjustments([{ ...language, Quantity: 1, source: 'Wrap-up adjustment' }]);
    expect(component.ledger.xp({ Stat: 'trait:illiterate' })).toBe(0);
    expect(component.ledger.xp(language)).toBe(132);
    expect(component.wrapUpState.xpPool).toBe(4868);
    component.onWrapUpAdjustments([]);
    expect(component.ledger.xp({ Stat: 'trait:illiterate' })).toBe(-100);
    expect(component.wrapUpState.xpPool).toBe(4969);
  });

  it('returns positive negative-trait XP to the pool exactly once', () => {
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(bundledRules)] });
    const component = TestBed.createComponent(CharacterComponent).componentInstance;
    vi.spyOn(component as unknown as { baseAwards: SourcedAward[] }, 'baseAwards', 'get')
      .mockReturnValue([{ Stat: 'trait:bloodmark', Quantity: 50, source: 'Stage 1' }]);
    expect(component.wrapUpState.xpPool).toBe(5000);
    expect(component.ledger.xp({ Stat: 'trait:bloodmark' })).toBe(0);
  });
});

/*
 * Walks a character through the test setting: born in 80 (starting in 100 at
 * age 20), to the northern realm's coast, through two childhood stages and
 * into a real-life stage. The dice always make a life event without XP.
 */
{
  let fixture: ComponentFixture<CharacterComponent>;
  let component: CharacterComponent;

  const stage = (index: number) => all(fixture, 'app-module-stage, app-stage3')[index];
  const select = (host: Element, selector: string) => host.querySelector<HTMLSelectElement>(selector)!;
  const acceptLifeEvent = async (host: Element) => {
    host.querySelector<HTMLInputElement>('#accept')!.click();
    await settle(fixture);
  };

  const finishStageZero = async () => {
    await chooseText(fixture, 'app-stage0 #aff', 'North');
    await chooseText(fixture, 'app-stage0 #subaff', 'Coast');
    await choose(fixture, 'app-stage0 li.lang select[title="or"]', 1);
  };

  const finishChildhood = async () => {
    await finishStageZero();
    await chooseText(fixture, select(stage(0), '#bkg1'), 'Manor');
    await acceptLifeEvent(stage(0));
    await chooseText(fixture, select(stage(1), '#bkg2'), 'Schooling');
    await choose(fixture, select(stage(1), 'select[title="or"]'), 2);
    await acceptLifeEvent(stage(1));
  };

  const setCampaignYear = (year: number) => type(fixture, '#startingYear', String(year), 'change');

  async function setupCharacter() {
    let die = 0;
    TestBed.configureTestingModule({
      imports: [AppModule],
      providers: [
        provideTestRules({ ...testWorld, defaults: {
          ...testWorld.defaults, Vitals: { ...testWorld.defaults.Vitals, MinimumAge: 12, LatestYear: 3077 }
        } }),
        { provide: RngService, useValue: { Roll: () => (die++ % 2) + 3 } }
      ]
    });
    fixture = await newCharacter();
    component = fixture.componentInstance;
  }

  const load = async (saved: SavedCharacter) => {
    const second = await newCharacter();
    const problems = second.componentInstance.restore(saved);
    await settle(second);
    return { loaded: second.componentInstance, problems };
  };

  describe('experience', () => {
    beforeEach(setupCharacter);

    it('starts with the XP every character gets and what every character must meet', () => {
      expect(component.TotalExp).toBe(25);
      expect(component.Experience).toEqual([{ Stat: 'attribute:might', Quantity: 25 }]);
      expect(component.ReqsForDisplay).toEqual([
        { Stat: 'attribute:might', Op: '>=', Level: 1 },
        { Stat: 'attribute:wit', Op: '>=', Level: 1 }
      ]);
      expect(all(fixture, 'app-module-stage').length).toBe(0);
    });

    it('keeps summary visibility independent for XP and requirements across panel toggles', () => {
      const xp = one<HTMLInputElement>(fixture, '#showExp');
      xp.click();
      fixture.detectChanges();
      expect(all(fixture, '.experience-item')).toHaveLength(0);
      expect(all(fixture, '.req-item')).toHaveLength(2);

      component.summary.toggle();
      fixture.detectChanges();
      expect(one(fixture, '#character-summary-panel').hidden).toBe(true);
      one(fixture, '[aria-controls="character-summary-panel"]').click();
      one(fixture, '#showReqs').click();
      fixture.detectChanges();
      expect(one(fixture, '#character-summary-panel').hidden).toBe(false);
      expect(xp.checked).toBe(false);
      expect(all(fixture, '.req-item')).toHaveLength(0);
      xp.click();
      fixture.detectChanges();
      expect(all(fixture, '.experience-item')).toHaveLength(1);
      expect(component.TotalExp).toBe(25);
    });

    it('shows the target label and EXP amount without attribute calculations', () => {
      const items = all(fixture, '.experience-item');
      expect(items.length).toBeGreaterThan(0);
      expect(one(fixture, '.experience-label').textContent).toBe('Might');
      expect(one(fixture, '.experience-amount').textContent).toBe('+25 EXP');
      expect(items.every(item => item.children.length === 2)).toBe(true);
    });

    it('persists wrap-up adjustments in character experience and wrap-up state', () => {
      component.onWrapUpAdjustments([{ Stat: 'attribute:might', Quantity: 75, source: 'requirements' }]);

      expect(component.Experience).toEqual([{ Stat: 'attribute:might', Quantity: 100 }]);
      expect(component.ledger.xp({ Stat: 'attribute:might' })).toBe(100);
      expect(component.wrapUpState.xpPool).toBe(4900);
    });

    it('round-trips an optional trait purchase and can undo it after loading', async () => {
      await finishStageZero();
      const originalPool = component.wrapUpState.xpPool;
      const wrapup = TestBed.createComponent(WrapUpStepComponent);
      const bind = (owner: CharacterComponent) => {
        const state = owner.wrapUpState;
        wrapup.componentRef.setInput('BaseAwards', state.baseAwards);
        wrapup.componentRef.setInput('Adjustments', state.adjustments);
        wrapup.componentRef.setInput('XpPool', state.xpPool);
        wrapup.componentRef.setInput('Reqs', []);
        wrapup.detectChanges();
      };
      // A persisted partial trait supplies the existing row being improved.
      component.onWrapUpAdjustments([{ Stat: 'trait:fortune', Quantity: 25, source: 'Requirements' }]);
      bind(component);
      const purchase = vi.fn();
      wrapup.componentInstance.adjustmentsChange.subscribe(purchase);
      wrapup.componentInstance.TraitSummaries.find(item => item.ref.Stat === 'trait:fortune')!.increase.run();
      component.onWrapUpAdjustments(purchase.mock.lastCall![0]);
      await settle(fixture);
      const saved = component.snapshot()!;
      const parsed = parseSavedCharacter(JSON.stringify(saved));
      if (!('character' in parsed)) throw new Error(parsed.problems.join());
      const loaded = TestBed.createComponent(CharacterComponent);
      loaded.componentRef.setInput('character', new Character({ Option: Option.Create }));
      await settle(loaded);
      expect(loaded.componentInstance.restore(parsed.character)).toEqual([]);
      await settle(loaded);
      expect(loaded.componentInstance.snapshot()).toEqual(saved);
      bind(loaded.componentInstance);
      wrapup.componentInstance.TraitSummaries.find(item => item.ref.Stat === 'trait:fortune')!.decrease.run();
      loaded.componentInstance.onWrapUpAdjustments(purchase.mock.lastCall![0]);
      expect(loaded.componentInstance.ledger.xp({ Stat: 'trait:fortune' })).toBe(25);
      expect(loaded.componentInstance.wrapUpState.xpPool).toBe(originalPool - 25);
      expect(purchase.mock.lastCall![0]).toEqual([{ Stat: 'trait:fortune', Quantity: 25, source: 'Requirements' }]);
    });
  });

  describe('childhood and life events', () => {
    beforeEach(setupCharacter);

    it('recalculates the wrap-up pool when target experience changes', async () => {
      const target = one<HTMLInputElement>(fixture, '#targetExperience');
      target.valueAsNumber = 8000;
      target.dispatchEvent(new Event('change'));
      await settle(fixture);

      expect(component.wrapUpState.xpPool).toBe(7975);
      await finishStageZero();
      expect(component.stageOne!.lifeEventModifiers).toContainEqual({ label: 'Experienced', value: -3 });
    });

    it('clears wrap-up adjustments when the character experience changes', async () => {
      component.onWrapUpAdjustments([{ Stat: 'attribute:might', Quantity: 75, source: 'requirements' }]);
      expect(component.Experience).toEqual([{ Stat: 'attribute:might', Quantity: 100 }]);

      await finishStageZero();

      expect(component.Experience.find(award => award.Stat === 'attribute:might')).toEqual({
        Stat: 'attribute:might', Quantity: 125
      });
    });

    it('adds up the XP of stage 0 and shows stage 1 once it is complete', async () => {
      await chooseText(fixture, 'app-stage0 #aff', 'North');
      expect(stage(0).hidden).toBe(true);
      await chooseText(fixture, 'app-stage0 #subaff', 'Coast');
      await choose(fixture, 'app-stage0 li.lang select[title="or"]', 1);
      expect(stage(0).hidden).toBe(false);
      expect(component.TotalExp).toBe(175);
      expect(component.Experience).toEqual([
        { Stat: 'attribute:might', Quantity: 125 },
        { Stat: 'skill:lore', Params: { subskill: 'north' }, Quantity: 20 },
        { Stat: 'skill:running', Quantity: 10 },
        { Stat: 'skill:language', Params: { language: 'Northern' }, Quantity: 20 }
      ]);
      expect(optionTexts(select(stage(0), '#bkg1'))).toEqual(['Farm', 'Manor', 'Harbour']);
    });

    it('passes tags forward, so later stages offer what earlier choices allow', async () => {
      await finishStageZero();
      await chooseText(fixture, select(stage(0), '#bkg1'), 'Manor');
      expect(optionTexts(select(stage(1), '#bkg2'))).toEqual(['Schooling', 'Job']);
      await chooseText(fixture, select(stage(0), '#bkg1'), 'Farm');
      expect(optionTexts(select(stage(1), '#bkg2'))).toEqual(['Schooling']);
    });

    it.each([50, -50])('keeps a signed %i XP life event out of the spending pool', async amount => {
      await finishStageZero();
      await chooseText(fixture, select(stage(0), '#bkg1'), 'Manor');
      const before = component.wrapUpState.xpPool;
      const total = component.TotalExp;
      const event = component.stageOne!.rle!;
      event.restore({
        roll: amount > 0 ? 12 : 2, rerolls: 0, applyModifiers: false, accepted: true, modifiers: [],
        shares: amount > 0 ? [
          { pick: { option: 'skill:running' }, quantity: 25 },
          { pick: { option: 'attribute:might' }, quantity: 25 }
        ] : [{ pick: { option: 'attribute:might' }, quantity: amount }]
      }, message => { throw new Error(message); });
      await settle(fixture);
      expect(component.TotalExp).toBe(total + amount);
      expect(component.wrapUpState.xpPool).toBe(before);
    });

    it('suggests life-event modifiers through the current stage', async () => {
      await finishStageZero();
      expect(component.stageOne!.lifeEventModifiers).toEqual([]);
      await chooseText(fixture, select(stage(0), '#bkg1'), 'Manor');
      expect(component.stageOne!.lifeEventModifiers).toEqual([{ label: 'Privileged upbringing', value: 1 }]);
      expect(stage(0).querySelector('.modifier-list')?.textContent).toContain('Privileged upbringing (+1)');
    });

    it('does not apply a later repeat penalty to an earlier roll', async () => {
      await type(fixture, '#startingAge', '28', 'change');
      await finishChildhood();
      for (const index of [2, 3]) {
        component.stage4Offer.add();
        await settle(fixture);
        await chooseText(fixture, select(stage(index), '#bkg4'), 'Job');
        await chooseText(fixture, select(stage(index), '#bkgopt4'), 'Night shift');
        await acceptLifeEvent(stage(index));
      }
      expect(stage(2).querySelector('.modifier-list')?.textContent).not.toContain('Repeated stage 4');
      expect(stage(3).querySelector('.modifier-list')?.textContent).toContain('Repeated stage 4 (-1)');
    });
  });

  describe('real-life stages', () => {
    beforeEach(setupCharacter);

    it('adds real-life stages after childhood, one at a time', async () => {
      await finishChildhood();
      expect(component.stageTwo?.affYear).toBe(92);
      expect(component.canAddRealLifeStage).toBe(true);
      one<HTMLInputElement>(fixture, 'input[title="AddStage4"]').click();
      await settle(fixture);
      expect(component.RealLife.map(entry => entry.stage)).toEqual([4]);
      expect(stage(2).querySelector('.stage-timeline')?.textContent).toContain('Start year: 92');
      expect(one<HTMLInputElement>(fixture, 'input[title="AddStage3"]').disabled).toBe(true);

      await chooseText(fixture, select(stage(2), '#bkg4'), 'Job');
      await chooseText(fixture, select(stage(2), '#bkgopt4'), 'Night shift');
      await acceptLifeEvent(stage(2));
      expect(one<HTMLInputElement>(fixture, 'input[title="AddStage3"]').disabled).toBe(false);
      expect(component.grantedTags).toEqual([
        'module-1:manor', 'upbringing:privileged', 'stage:1', 'module-2:schooling', 'stage:2', 'module-4:job', 'stage:4'
      ]);
      expect(component.TotalExp).toBe(175 + 50 + 25 + 30 + 10);

      one<HTMLInputElement>(fixture, 'input[title="Remove"]').click();
      await settle(fixture);
      expect(component.RealLife).toEqual([]);
    });

    it('drops the real-life stages when stage 2 changes', async () => {
      await finishChildhood();
      one<HTMLInputElement>(fixture, 'input[title="AddStage3"]').click();
      await settle(fixture);
      expect(all(fixture, 'app-stage3').length).toBe(1);
      await chooseText(fixture, select(stage(1), '#bkg2'), 'Job');
      expect(component.RealLife).toEqual([]);
    });

    it('offers only the real-life stage types that fit', async () => {
      await finishChildhood();
      await setCampaignYear(95);
      expect(all(fixture, 'input[title="AddStage3"]')).toHaveLength(1);
      expect(all(fixture, 'input[title="AddStage4"]')).toHaveLength(0);
      component.stage4Offer.add();
      expect(component.RealLife).toHaveLength(0);
    });

    it('requires a specified next stage before allowing wrap-up', async () => {
      await finishChildhood();
      vi.spyOn(component.stageTwo!, 'nextStage', 'get').mockReturnValue(4);
      expect(component.stage3Offer.available).toBe(false);
      const offer = component.stage4Offer;
      expect(offer.available).toBe(true);
      await setCampaignYear(93);
      expect(offer.available).toBe(false);
      offer.add();
      expect(component.RealLife).toHaveLength(0);
      expect(component.readyForWrapupStep).toBe(false);
    });

    it('reports a saved stage that violates the required sequence', async () => {
      await finishChildhood();
      const saved = component.snapshot()!;
      saved.stages.push({ stage: 3, school: 'school:academy', fields: [], experience: { or: [], params: [], picks: [], shares: [] }, lifeEvent: { roll: 7, rerolls: 0, applyModifiers: true, accepted: false, modifiers: [], shares: [] } });
      vi.spyOn(component.stageTwo!, 'nextStage', 'get').mockReturnValue(4);
      expect(component.restore(saved).join()).toContain('Stage 4 must immediately follow');
      expect(component.RealLife).toEqual([]);
    });
  });

  describe('wrap-up eligibility', () => {
    beforeEach(setupCharacter);

    it('offers Wrap-up after childhood even when another stage fits', async () => {
      await setCampaignYear(3076);
      await type(fixture, '#startingAge', '17', 'change');
      await finishChildhood();
      expect(component.canAddRealLifeStage).toBe(true);
      expect(component.readyForWrapupStep).toBe(true);
      one<HTMLInputElement>(fixture, 'input[title="Wrapup"]').click();
      await settle(fixture);
      expect(component.tabs.wrapup.active).toBe(true);
    });
  });

  describe('training and eligibility', () => {
    beforeEach(setupCharacter);

    it('requires an explicit officer choice for Officer Training and restores the selected track', async () => {
      await setCampaignYear(3076);
      await type(fixture, '#startingAge', '13', 'change');
      await finishChildhood();
      const tags = vi.spyOn(component.stageTwo!, 'grantedTags', 'get').mockReturnValue(['field:officer-training']);
      vi.spyOn(component, 'rankLevel', 'get').mockReturnValue(4);
      component.tabs.stages.select();
      await settle(fixture);
      expect(component.readyForWrapupStep).toBe(false);
      await chooseText(fixture, '#rank-track', 'Enlisted');
      expect(component.rank.grade).toBe('E4');
      expect(component.readyForWrapupStep).toBe(false);
      await chooseText(fixture, '#rank-track', 'Officer');
      expect(component.rank.grade).toBe('O1');
      expect(component.readyForWrapupStep).toBe(true);
      expect(component.grantedTags).toContain('rank:officer');
      const saved = component.snapshot()!;
      expect(saved.rankTrack).toBe('officer');
      await chooseText(fixture, '#rank-track', 'Enlisted');
      expect(component.character.rankTrack).toBe('enlisted');
      expect(component.restore(saved)).toEqual([]);
      expect(component.character.rankTrack).toBe('officer');
      const original = component.character;
      component.character = new Character({ Option: Option.Create });
      expect(component.grantedTags).not.toContain('rank:officer');
      component.character = original;
      expect(component.grantedTags).toContain('rank:officer');
      tags.mockReturnValue([]);
      expect(component.readyForWrapupStep).toBe(false);
    });

    it('opens Wrap-up when time remains but no eligible next stage fits', async () => {
      await setCampaignYear(3076);
      await type(fixture, '#startingAge', '13', 'change');
      await finishChildhood();
      expect(component.stageTwo?.affYear).toBe(3075);
      expect(all(fixture, 'input[title="AddStage3"], input[title="AddStage4"]')).toHaveLength(0);
      one<HTMLInputElement>(fixture, 'input[title="Wrapup"]').click();
      await settle(fixture);
      expect(component.tabs.wrapup.active).toBe(true);
      const tabs = all(fixture, '.river-tab');
      tabs[0].click();
      await settle(fixture);
      expect(tabs.map(tab => tab.getAttribute('aria-selected'))).toEqual(['true', 'false']);
      expect(one<HTMLInputElement>(fixture, 'input[title="Wrapup"]').disabled).toBe(true);
      tabs[1].click();
      await settle(fixture);
      expect(tabs.map(tab => tab.getAttribute('aria-selected'))).toEqual(['false', 'true']);
      component.resetRealLife();
      expect(all(fixture, '.river-tab')).toHaveLength(0);
      expect(component.tabs.stages.active).toBe(true);
    });

    it('rejects a job ending in 3077, then accepts it when it ends at the 3076 cutoff', async () => {
      await setCampaignYear(3076);
      await type(fixture, '#startingAge', '16', 'change');
      await finishChildhood();
      expect(component.stageTwo?.affYear).toBe(3072);
      expect(all(fixture, 'input[title="AddStage3"]')).toHaveLength(1);
      expect(all(fixture, 'input[title="AddStage4"]')).toHaveLength(0);
      component.stage4Offer.add();
      expect(component.RealLife).toHaveLength(0);

      await type(fixture, '#startingAge', '17', 'change');
      expect(component.stageTwo?.affYear).toBe(3071);
      one<HTMLInputElement>(fixture, 'input[title="AddStage4"]').click();
      await settle(fixture);
      await chooseText(fixture, select(stage(2), '#bkg4'), 'Job');
      await chooseText(fixture, select(stage(2), '#bkgopt4'), 'Night shift');
      await acceptLifeEvent(stage(2));
      expect(component.latestStage?.affYear).toBe(3076);
      expect(all(fixture, 'input[title="AddStage3"], input[title="AddStage4"]')).toHaveLength(0);
      one<HTMLInputElement>(fixture, 'input[title="Wrapup"]').click();
      await settle(fixture);
      expect(component.tabs.wrapup.active).toBe(true);
      expect(component.Experience).toContainEqual({ Stat: 'trait:fortune', Quantity: 10 });
    });
  });

  describe('affiliations and stage labels', () => {
    beforeEach(setupCharacter);

    it('halves both affiliations’ XP when the character changes affiliation in stage 2', async () => {
      await finishStageZero();
      await chooseText(fixture, select(stage(0), '#bkg1'), 'Farm');
      await acceptLifeEvent(stage(0));
      await chooseText(fixture, select(stage(1), '#bkg2'), 'Schooling');
      stage(1).querySelector<HTMLInputElement>('#changeAff2')!.dispatchEvent(new Event('change'));
      await settle(fixture);
      await chooseText(fixture, select(stage(1), 'app-newaff #aff'), 'South');
      expect(component.affiliationExperience).toEqual([
        { Stat: 'attribute:might', Quantity: 50 },
        { Stat: 'skill:lore', Params: { subskill: 'north' }, Quantity: 10 },
        { Stat: 'skill:running', Quantity: 5 },
        { Stat: 'attribute:wit', Quantity: 25 }
      ]);
      expect(component.currentAffiliation?.primary.Id).toBe('affiliation:south');
      expect(component.ReqsForDisplay).toContainEqual({ Stat: 'attribute:wit', Op: '>=', Level: 2 });
    });

    it('gives the new affiliation’s XP in place of the first one’s on a change in stage 1, as the rule files set', async () => {
      await finishStageZero();
      await chooseText(fixture, select(stage(0), '#bkg1'), 'Farm');
      stage(0).querySelector<HTMLInputElement>('#changeAff1')!.dispatchEvent(new Event('change'));
      await settle(fixture);
      await chooseText(fixture, select(stage(0), 'app-newaff #aff'), 'South');
      expect(component.affiliationExperience).toEqual([{ Stat: 'attribute:wit', Quantity: 50 }]);
    });

    it('titles each stage from the rule files', async () => {
      await finishStageZero();
      expect(one(fixture, 'app-stage0 h1').textContent).toContain('Stage 0 - Arrival');
      expect(stage(0).querySelector('h1')!.textContent).toContain('Stage 1 - Small Years');
      expect(stage(0).textContent).toContain('Pick where the character grew up.');
      await chooseText(fixture, select(stage(0), '#bkg1'), 'Farm');
      await acceptLifeEvent(stage(0));
      expect(stage(1).querySelector('h1')!.textContent).toContain('Stage 2 - Growing Up');
    });
  });

  describe('saving and loading', () => {
    beforeEach(setupCharacter);

    it('persists raw wrap-up XP adjustments without duplicating them on reload', async () => {
      await finishChildhood();
      component.onWrapUpAdjustments([{ Stat: 'attribute:might', Quantity: 125, source: 'Wrap-up adjustment' }]);
      fixture.detectChanges();
      await settle(fixture);
      const saved = component.snapshot()!;
      const parsed = parseSavedCharacter(JSON.stringify(saved));
      if (!('character' in parsed)) throw new Error(parsed.problems.join());
      const { loaded, problems } = await load(parsed.character);
      expect(problems).toEqual([]);
      expect(loaded.TotalExp).toBe(component.TotalExp);
      expect(loaded.snapshot()).toEqual(saved);
    });

    it('keeps an overlong saved module editable without allowing Wrap-up', async () => {
      await finishChildhood();
      component.stage4Offer.add();
      await settle(fixture);
      await chooseText(fixture, select(stage(2), '#bkg4'), 'Job');
      await chooseText(fixture, select(stage(2), '#bkgopt4'), 'Night shift');
      await acceptLifeEvent(stage(2));
      const saved = component.snapshot()!;
      saved.vitals.startingYear = 93;
      saved.vitals.startingAge = 13;
      const { loaded, problems } = await load(saved);
      expect(loaded.snapshot()?.stages[2]).toMatchObject(saved.stages[2]);
      expect(loaded.readyForWrapupStep).toBe(false);
      expect(problems.join(' ')).toContain('campaign start year');
    });

    it('saves every choice by its ID and loads them into a new form', async () => {
      await finishChildhood();
      one<HTMLInputElement>(fixture, 'input[title="AddStage4"]').click();
      await settle(fixture);
      await chooseText(fixture, select(stage(2), '#bkg4'), 'Job');
      await chooseText(fixture, select(stage(2), '#bkgopt4'), 'Night shift');
      await acceptLifeEvent(stage(2));

      const saved = component.snapshot()!;
      expect(saved.stage0.affiliation).toMatchObject({ affiliation: 'affiliation:north' });
      expect(saved.stages.map(entry => entry.stage)).toEqual([1, 2, 4]);
      const parsed = parseSavedCharacter(JSON.stringify(saved));
      expect(parsed).toEqual({ character: saved });

      const { loaded, problems } = await load(saved);
      expect(problems).toEqual([]);
      expect(loaded.snapshot()).toEqual(saved);
      expect(loaded.TotalExp).toBe(component.TotalExp);
      expect(loaded.Experience).toEqual(component.Experience);
      expect(loaded.grantedTags).toEqual(component.grantedTags);
      expect(loaded.ReqsForDisplay).toEqual(component.ReqsForDisplay);
      expect(loaded.RealLife.map(entry => entry.stage)).toEqual([4]);
    });

    it('loads a change of affiliation', async () => {
      await finishStageZero();
      await chooseText(fixture, select(stage(0), '#bkg1'), 'Farm');
      stage(0).querySelector<HTMLInputElement>('#changeAff1')!.dispatchEvent(new Event('change'));
      await settle(fixture);
      await chooseText(fixture, select(stage(0), 'app-newaff #aff'), 'South');
      const saved = component.snapshot()!;
      expect(saved.stages[0].newAffiliation?.affiliation).toBe('affiliation:south');

      const { loaded, problems } = await load(saved);
      expect(problems).toEqual([]);
      expect(loaded.snapshot()).toEqual(saved);
      expect(loaded.affiliationExperience).toEqual(component.affiliationExperience);
    });

    it('reports a choice the rules no longer offer, and stops at that stage', async () => {
      await finishChildhood();
      const saved = component.snapshot()!;
      const [first, second] = saved.stages;
      if (first.stage === 3) throw new Error('Stage 1 is a module stage');
      const changed: SavedCharacter = { ...saved, stages: [{ ...first, module: 'module-1:castle' }, second] };
      const { loaded, problems } = await load(changed);
      expect(problems).toEqual([
        "Stage 1 - Small Years: the background 'module-1:castle' isn't offered",
        'The remaining 1 stage(s) couldn\u2019t be loaded, since the one before isn\u2019t complete.'
      ]);
      expect(loaded.stageOne?.hasSelection).toBe(false);
    });
  });
}

describe('birth phenotype persistence', () => {
  it('reloads raw purchased XP and zero-XP identity without applying the modifier or refund twice', async () => {
    const files = structuredClone(testWorld);
    files.catalog.Stats.push({ Id: 'trait:phenotype', Label: 'Phenotype', Levels: [0], Params: { phenotype: { Entities: 'phenotypes' } } });
    files.catalog.Phenotypes = { Default: 'human', Selection: { Stat: 'trait:phenotype', Param: 'phenotype' }, Entities: [
      { Id: 'phenotype:human', Timeline: [{ From: 0, Add: { Label: 'Human', Attributes: { 'attribute:might': { Modifier: 0, Minimum: 1, Maximum: 8 } } } }] },
      { Id: 'phenotype:custom', Timeline: [{ From: 0, Add: { Label: 'Custom', Attributes: { 'attribute:might': { Modifier: 2, Minimum: 1, Maximum: 9 } } } }] }
    ] };
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(files)] });
    const first = TestBed.createComponent(CharacterComponent);
    first.componentRef.setInput('character', new Character({ Option: Option.Create }));
    await settle(first);
    await chooseText(first, 'app-stage0 #aff', 'North');
    await chooseText(first, 'app-stage0 #subaff', 'Coast');
    await chooseText(first, 'app-stage0 li.lang select', 'Northern');
    await chooseText(first, '#birth-phenotype', 'Custom');
    first.componentInstance.onWrapUpAdjustments([{ Stat: 'attribute:might', Quantity: 75, source: 'Wrap-up adjustment' }]);
    await settle(first);
    const saved = first.componentInstance.snapshot()!;
    expect(saved.stage0.phenotype).toBe('custom');
    expect(saved.adjustments).toEqual([{ Stat: 'attribute:might', Quantity: 75, source: 'Wrap-up adjustment' }]);
    const parsed = parseSavedCharacter(JSON.stringify(saved));
    if (!('character' in parsed)) throw new Error(parsed.problems.join());
    const second = TestBed.createComponent(CharacterComponent);
    second.componentRef.setInput('character', new Character({ Option: Option.Create }));
    await settle(second);
    expect(second.componentInstance.restore(parsed.character)).toEqual([]);
    await settle(second);
    expect(second.componentInstance.snapshot()).toMatchObject({ stage0: saved.stage0, adjustments: saved.adjustments });
    expect(second.componentInstance.ledger.attributeState('attribute:might')).toMatchObject({ purchased: 2, modifier: 2, effective: 4 });
    expect(second.componentInstance.wrapUpState.xpPool).toBe(first.componentInstance.wrapUpState.xpPool);
  });
});
