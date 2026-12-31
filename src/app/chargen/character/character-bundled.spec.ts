import { EMPTY_EXPERIENCE, SAVED_FORMAT, SAVED_VERSION, SavedCharacter, SavedModuleStage } from '../../character/saved';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bundledRules } from '../../rules-engine/rules-files';
import { SourcedAward } from '../stages/wrap-up-step/wrap-up-step.component';
import { AppModule } from '../../app.module';
import { provideTestRules } from '../../rules-engine/testing/fixtures';
import { all, choose, chooseText, fillChoices, one, optionTexts, settle, type } from '../../testing/dom';
import { RngService } from '../../utils/rng.service';
import { CharacterComponent } from './character.component';
import { parseSavedCharacter } from '../../character/parse-saved';
import { availableModules, ModuleStageComponent } from '../stages/module-stage/module-stage.component';
import { applicable } from '../../rules-engine/experience';
import { RulesService } from '../../rules-engine/rules.service';
import { newCharacter } from './testing';

type Fixture = ComponentFixture<CharacterComponent>;

function configureBundledOrigins() {
  TestBed.configureTestingModule({ imports: [AppModule], providers: [
    provideTestRules(bundledRules), { provide: RngService, useValue: { Roll: () => 3 } }
  ] });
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

function farmChildhood(campaign: number, caste: string, module: 'module-2:farm' | 'module-2:mercenary-brat'): SavedCharacter {
  const pirate = caste === 'Dark Caste (Independent/Pirate)';
  const lifeEvent = { roll: 6, rerolls: 0, applyModifiers: true, accepted: false, modifiers: [], shares: [] };
  const second: SavedModuleStage = {
    stage: 2, module, experience: EMPTY_EXPERIENCE, lifeEvent
  };
  return {
    format: SAVED_FORMAT, version: SAVED_VERSION,
    vitals: { name: '', startingYear: campaign, startingAge: 25, goldenCentury: true, targetExperience: 5000 },
    stage0: {
      affiliation: {
        affiliation: 'affiliation:homeworld-clan', subaffiliation: 'subaffiliation:clan-blood-spirit',
        experience: EMPTY_EXPERIENCE, subaffiliationExperience: EMPTY_EXPERIENCE,
        overlay: pirate ? 'subaffiliation:independent-pirate' : 'caste:warrior-other',
        overlayExperience: pirate ? {
          ...EMPTY_EXPERIENCE, params: [{ subskill: 'Test' }],
          picks: [['skill:acting', 'skill:escape-artist', 'skill:martial-arts'].map(option => ({ option }))]
        } : EMPTY_EXPERIENCE
      },
      language: { option: 'skill:language{subskill=English}' }
    },
    stages: [{
      stage: 1, module: 'module-1:farm',
      experience: {
        ...EMPTY_EXPERIENCE, or: [{ option: 'skill:animal-handling{subskill=herding}' }],
        picks: [
          [{ params: { subskill: 'Test' } }, { params: { subskill: 'Test' } }],
          ['strength', 'body', 'dexterity', 'reflexes'].map(stat => ({ option: 'attribute:' + stat }))
        ]
      },
      lifeEvent: {
        ...lifeEvent, accepted: true,
        modifiers: [{ label: 'Low-Class Life', value: -1 },
          ...pirate ? [] : [{ label: 'Minor Periphery State or Homeworld Clan', value: -1 }]],
        shares: [{ pick: { option: 'attribute:strength' }, quantity: pirate ? -25 : -50 }]
      }
    }, second]
  };
}

describe('Golden Century character persistence: origins and childhood', () => {
  beforeEach(configureBundledOrigins);

  // Golden Century p. 19: childhood exclusions follow the campaign, including after the Pirate change.
  it.each([[2800, 'Dark Caste (Independent/Pirate)'], [2950, 'Warrior (Other)']] as const)(
    'enforces childhood exclusions for %i with %s', async (campaign, caste) => {
      const view = await newCharacter();
      const character = view.componentInstance;
      const saved = farmChildhood(campaign, caste, 'module-2:mercenary-brat');
      expect(character.restore(saved)).toContainEqual(expect.stringContaining("the background 'module-2:mercenary-brat' isn't offered"));
      await settle(view);
      expect(character.stageTwo?.currentModule).toBeUndefined();
      expect(character.stageOne?.isComplete).toBe(true);
      const childhood = optionTexts(one(view, '#bkg1'));
      expect(childhood).not.toContain('Born Mercenary Brat');
      expect(childhood).not.toContain('Nobility');
      expect(optionTexts(one(view, '#bkg2'))).not.toContain('Mercenary Brat');

      expect(character.restore(farmChildhood(campaign, caste, 'module-2:farm'))).toEqual([]);
      await settle(view);
      expect(character.stageTwo?.currentModule?.Id).toBe('module-2:farm');
      expect(optionTexts(one(view, '#bkg2'))).not.toContain('Mercenary Brat');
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

async function bloodSpiritFarmChildhood(caste: string) {
  const saved = farmChildhood(2800, caste, 'module-2:farm');
  saved.stages[1] = {
    stage: 2, module: 'module-2:farm',
    experience: {
      or: [{ option: 'skill:animal-handling{subskill=herding}' }],
      params: [{ subskill: 'Test' }, { subskill: 'Test' }], picks: [],
      shares: [{ pick: { option: 'attribute:strength' }, quantity: 115 }]
    },
    lifeEvent: {
      ...saved.stages[0].lifeEvent,
      shares: [{ pick: { option: 'attribute:strength' }, quantity: caste === 'Warrior (Other)' ? -100 : -50 }]
    }
  };
  const view = await newCharacter();
  expect(view.componentInstance.restore(saved)).toEqual([]);
  expect(view.componentInstance.stageTwo?.isComplete).toBe(true);
  return view;
}

describe('Golden Century character persistence: Stage 4', () => {
  beforeEach(configureBundledOrigins);

  // Golden Century p. 19: flexible XP and saved purchases cannot bypass the training ban.
  it('excludes ProtoMech training from flexible XP and reports unavailable saved skills', async () => {
    const view = await bloodSpiritFarmChildhood('Warrior (Other)');
    view.componentInstance.stage4Offer.add();
    await settle(view);
    await chooseText(view, '#bkg4', 'Civilian Job');
    const host = all(view, 'app-module-stage')[2];
    await chooseText(view, host.querySelector<HTMLSelectElement>('app-set-exp select[title="or"]')!, 'Gunnery/');
    const select = host.querySelector<HTMLSelectElement>('app-set-exp app-stat-choice select')!;
    expect(optionTexts(select)).not.toContain('ProtoMech');
    await chooseText(view, select, 'Mech');
    const saved = view.componentInstance.snapshot()!;
    const job = saved.stages[2];
    if (job.stage !== 4) throw new Error('Missing Stage 4');
    job.experience.shares[0].pick.params = { subskill: 'protomech' };
    const award = { Stat: 'skill:piloting', Params: { subskill: 'protomech' }, Quantity: 25, source: 'Wrap-up adjustment' } as const;
    saved.adjustments = [award];
    const loaded = await newCharacter();
    const notices = loaded.componentInstance.restore(saved);
    expect(notices).toContainEqual(expect.stringContaining("'protomech' is no longer offered"));
    expect(notices).toContainEqual(expect.stringContaining('Wrap-up'));
    expect(loaded.componentInstance.ledger.xp(award)).toBe(0);
    expect(loaded.componentInstance.snapshot()?.stages[2].experience.shares[0]?.pick.params?.['subskill']).toBeUndefined();
  });

  // Golden Century p. 19: even a module begun before 2800 uses the campaign exclusions.
  it.each(['Warrior (Other)', 'Dark Caste (Independent/Pirate)'])('restores Civilian Job but not Agitator for %s', async caste => {
    const view = await bloodSpiritFarmChildhood(caste);
    view.componentInstance.stage4Offer.add();
    await settle(view);
    expect(optionTexts(one(view, '#bkg4'))).not.toContain('Agitator');
    await chooseText(view, '#bkg4', 'Civilian Job');
    const saved = view.componentInstance.snapshot()!;
    const loaded = await newCharacter();
    expect(loaded.componentInstance.restore(saved)).toEqual([]);
    await settle(loaded);
    expect(loaded.componentInstance.snapshot()).toEqual(saved);
    expect(loaded.componentInstance.realLife?.last.experience).toContainEqual({ Stat: 'skill:administration', Quantity: 75 });
    expect(loaded.componentInstance.Experience).toEqual(view.componentInstance.Experience);
    const job = saved.stages[2];
    if (job.stage !== 4) throw new Error('Missing Stage 4');
    job.module = 'module-4:agitator';
    const blocked = await newCharacter();
    expect(blocked.componentInstance.restore(saved)).toContainEqual(expect.stringContaining("the background 'module-4:agitator' isn't offered"));
  });
});

describe('Golden Century character persistence: Stage 3', () => {
  beforeEach(configureBundledOrigins);

  // Golden Century p. 19: Warriors skip Stage 3; other castes cannot take Military or Police/Intelligence schools.
  it.each(['Warrior (Other)', 'Dark Caste (Independent/Pirate)'])('limits Golden Century Stage 3 for %s', async caste => {
    const view = await bloodSpiritFarmChildhood(caste);
    const character = view.componentInstance;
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

describe('Golden Century campaign changes', () => {
  beforeEach(configureBundledOrigins);

  it.each([2800, 2950])('clears the restored origin when leaving the campaign in %i', async campaign => {
    const view = await bloodSpiritOrigin(campaign, 'Merchant');
    const loaded = await newCharacter();
    expect(loaded.componentInstance.restore(view.componentInstance.snapshot()!)).toEqual([]);
    await settle(loaded);
    expect(one<HTMLInputElement>(loaded, '#goldenCentury').checked).toBe(true);
    expect(loaded.componentInstance.stageZero?.currentAffiliation).toBeDefined();
    if (campaign === 2950) {
      await type(loaded, '#startingYear', '2951', 'change');
      expect(loaded.componentInstance.snapshot()?.vitals.goldenCentury).toBeUndefined();
    } else {
      one<HTMLInputElement>(loaded, '#goldenCentury').click();
      await settle(loaded);
    }
    expect(loaded.componentInstance.stageZero?.currentAffiliation).toBeUndefined();
  });
});

describe('Order character persistence', () => {
  beforeEach(() => TestBed.configureTestingModule({ imports: [AppModule], providers: [
    provideTestRules(bundledRules), { provide: RngService, useValue: { Roll: () => 3 } }
  ] }));

  it.each(['ComStar', 'Word of Blake'])('keeps the full birth package with %s (core p. 64)', async order => {
    const view = await newCharacter();
    await type(view, '#startingYear', '3087', 'change');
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
    expect(context.tags).toContain('rule:comstar-demilitarized');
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

it('restores TankWarrior Cavalry training and aptitude in 3135', async () => {
  TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(bundledRules)] });
  const view = await newCharacter();
  await type(view, '#startingYear', '3135', 'change');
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
  for (const skill of cavalry.skills) expect(character.aptitudeModifier(skill)).toBe(-1);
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

async function startSibko() {
  const fixture = await newCharacter();
  await type(fixture, '#startingYear', '3100', 'change');
  await type(fixture, '#startingAge', '24', 'change');
  await chooseText(fixture, 'app-stage0 #aff', 'Inner Sphere Clans');
  await chooseText(fixture, 'app-stage0 #subaff', "Hell's Horses");
  await chooseText(fixture, 'app-stage0 #caste', 'Warrior (Other)');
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
    const fixture = await startSibko();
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
    const loaded = await newCharacter();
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

describe('core Field aptitude', () => {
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


describe('Golden Century ordinary historical aptitude (F07)', () => {
  it.each([2924, 2925])('applies MechWarrior Field Aptitude only from birth year 2901 through save and restore in campaign %i', async campaign => {
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(bundledRules)] });
    const view = await newCharacter();
    await type(view, '#startingYear', String(campaign), 'change');
    await type(view, '#startingAge', '24', 'change');
    one<HTMLInputElement>(view, '#goldenCentury').click();
    await settle(view);
    await chooseText(view, '#aff', 'Homeworld Clan');
    await chooseText(view, '#subaff', 'Wolf');
    await chooseText(view, '#caste', 'Warrior (Other)');
    await fillChoices(view, one(view, 'app-stage0'));
    await chooseText(view, '#bkg1', 'Trueborn Crèche');
    await choose(view, one<HTMLSelectElement>(view, 'app-module-stage select[title="or"]'), 3);
    const first = one(view, 'app-module-stage');
    await fillChoices(view, first);
    one<HTMLInputElement>(view, 'app-module-stage #accept').click();
    await settle(view);
    await fillChoices(view, first);

    const component = view.componentInstance;
    expect(component.ledger.phenotype.id).toBe('phenotype:mechwarrior');
    const expected = campaign - 24 <= 2900 ? 0 : -1;
    expect(component.aptitudeModifier({ Stat: 'skill:gunnery', Params: { subskill: 'mech' }, Quantity: 80 })).toBe(expected);
    expect(component.aptitudeModifier({ Stat: 'skill:gunnery', Params: { subskill: 'aerospace' }, Quantity: 80 })).toBe(0);

    const loaded = await newCharacter();
    const saved = parseSavedCharacter(JSON.stringify(component.snapshot()));
    if ('problems' in saved) throw new Error(saved.problems.join());
    expect(loaded.componentInstance.restore(saved.character)).toEqual([]);
    await settle(loaded);
    expect(loaded.componentInstance.aptitudeModifier({ Stat: 'skill:gunnery', Params: { subskill: 'mech' }, Quantity: 80 })).toBe(expected);
  });
});
