import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../../../app.module';
import { evaluate } from '../../../rules-engine/evaluate';
import { Award } from '../../../rules-engine/experience';
import { ModuleEntity, RulesFiles } from '../../../rules-engine/rules-data';
import { RulesService } from '../../../rules-engine/rules.service';
import { provideTestRules, testRules, testWorld, year } from '../../../rules-engine/testing/fixtures';
import { bundledRules } from '../../../rules-engine/rules-files';
import { TagId } from '../../../rules-engine/tags/tags';
import { all, choose, chooseText, one, optionTexts, settle, type } from '../../../testing/dom';
import { RngService } from '../../../utils/rng.service';
import { ExpComponent } from '../../../utils/exp/exp.component';
import { Affiliation } from '../affiliation';
import { repeatedStage4Experience, ModuleStageComponent, postgraduateSkillMinimum, civilianJobExperience, civilianJobFieldMatches, tourFieldPicksValid, solarisRepeatExperience, insiderFieldPicksValid, serviceFieldPicksValid, clanWarriorFieldPicksValid, merchantFieldPicksValid } from './module-stage.component';

it('repeats flexible XP unchanged while dropping fixed attribute and trait choices', () => {
  const pool = { Set: { Options: [{ AnyOf: 'attribute' as const }, { AnyOf: 'trait' as const }, { AnyOf: 'skill' as const, Limit: 30 }] }, Quantity: 125 };
  const skill = { Stat: 'skill:acting' as const, Quantity: 20 };
  const entries = [pool, skill, { Pick: { Count: 1, Options: [{ AnyOf: 'attribute' as const }] }, Quantity: 50 },
    { Or: [{ Stat: 'trait:fit' as const }, { Stat: 'trait:wealth' as const }], Quantity: 25 }];
  expect(repeatedStage4Experience(entries, true)).toEqual([pool, skill]);
  expect(repeatedStage4Experience(entries, false)).toEqual(entries);
});

it('still requires four distinct Civilian Job skills when Field records are missing', () => {
  TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(bundledRules)] });
  const stage = TestBed.createComponent(ModuleStageComponent).componentInstance;
  const rules = TestBed.inject(RulesService);
  vi.spyOn(stage, 'currentModule', 'get').mockReturnValue(rules.modules(rules.year(3076)!, 4).find(m => m.Id === 'module-4:civilian-job'));
  stage.priorTags = ['field:doctor'];
  const picks = ['acting', 'training', 'leadership', 'acting'].map(id => ({ Stat: 'skill:' + id, Quantity: 20 }));
  stage.exp = { pickChoices: { last: { experience: picks } } } as unknown as ExpComponent;
  expect(stage.civilianJobFieldSatisfied).toBe(false);
  picks[3].Stat = 'skill:negotiation';
  expect(stage.civilianJobFieldSatisfied).toBe(true);
});

it('validates Merchant picks against either Field definitions or held Warrior Fields without mixing alternatives', () => {
  const picks = ['acting', 'training', 'leadership', 'negotiation', 'appraisal', 'administration'].map(id => ({ Stat: `skill:${id}` as const, Quantity: 35 }));
  expect(merchantFieldPicksValid(picks, 6, picks, [], false, false)).toBe(true);
  expect(merchantFieldPicksValid(picks, 6, picks.slice(0, 5), picks, true, false)).toBe(true);
  expect(merchantFieldPicksValid(picks, 6, picks.slice(0, 3), picks.slice(3), true, false)).toBe(false);
  expect(merchantFieldPicksValid(picks, 6, picks.slice(0, 5), [], true, true)).toBe(true);
  expect(merchantFieldPicksValid(picks, 6, picks.slice(0, 5), picks, false, false)).toBe(false);
  expect(merchantFieldPicksValid([picks[0], picks[0], ...picks.slice(2)], 6, picks, [], true, true)).toBe(false);
  expect(merchantFieldPicksValid(picks.slice(1), 6, picks, [], false, false)).toBe(false);
});

it('requires all three Elstar Skills in an acquired Clan Warrior Field', () => {
  const skills = ['climbing', 'small-arms', 'sensor-operations'].map(id => ({ Stat: `skill:${id}` as const, Quantity: 25 }));
  const ids = ['field:clan-elemental', 'field:clan-cavalry'] as const;
  expect(clanWarriorFieldPicksValid(skills, 'elstar', [], [], [])).toBe(false);
  expect(clanWarriorFieldPicksValid(skills, 'elstar', ids, ids, [skills.slice(0, 2), skills.slice(2)])).toBe(false);
  expect(clanWarriorFieldPicksValid(skills, 'elstar', ids, ids, [skills, skills.slice(2)])).toBe(true);
});

it.each([['washout', 2], ['cloister', 3]] as const)('checks %s picks while deferring unclassified Fields', (mode, count) => {
  const picks = ['acting', 'training', 'leadership'].slice(0, count).map(id => ({ Stat: `skill:${id}` as const, Quantity: 25 }));
  expect(clanWarriorFieldPicksValid(picks, mode, ['field:clan-cavalry'], ['field:clan-cavalry'], [picks])).toBe(true);
  expect(clanWarriorFieldPicksValid(picks, mode, ['field:clan-cavalry'], ['field:clan-cavalry'], [picks.slice(0, -1)])).toBe(false);
  expect(clanWarriorFieldPicksValid(picks, mode, ['field:clan-cavalry'], [], [])).toBe(true);
  expect(clanWarriorFieldPicksValid(picks, mode, ['field:unknown'], [], [])).toBe(true);
  expect(clanWarriorFieldPicksValid(Array(count).fill(picks[0]), mode, ['field:unknown'], [], [])).toBe(false);
  expect(clanWarriorFieldPicksValid(picks.slice(1), mode, [], [], [])).toBe(false);
});

it('requires Washout picks from one Field but allows Cloister picks across Fields', () => {
  const picks = ['acting', 'training', 'leadership'].map(id => ({ Stat: `skill:${id}` as const, Quantity: 25 }));
  const ids = ['field:clan-cavalry', 'field:clan-elemental'] as const;
  expect(clanWarriorFieldPicksValid(picks.slice(0, 2), 'washout', ids, ids, [[picks[0]], [picks[1]]])).toBe(false);
  expect(clanWarriorFieldPicksValid(picks, 'cloister', ids, ids, [[picks[0]], picks.slice(1)])).toBe(true);
  const mixed = [...ids, 'field:officer-training'] as const;
  expect(clanWarriorFieldPicksValid(picks, 'cloister', mixed, mixed, [[picks[0]], [picks[1]], [picks[2]]])).toBe(false);
  expect(clanWarriorFieldPicksValid(picks, 'cloister', mixed, ids, [[picks[0]], picks.slice(1)])).toBe(true);
});

it('checks service awards against acquired Fields, with a no-Field fallback and unknown provenance', () => {
  const picks = ['acting', 'training', 'leadership', 'negotiation'].map(id => ({ Stat: `skill:${id}` as const, Quantity: 40 }));
  expect(serviceFieldPicksValid(picks, [], [], [])).toBe(true);
  expect(serviceFieldPicksValid(picks, ['field:doctor'], ['field:doctor'], [picks])).toBe(true);
  expect(serviceFieldPicksValid(picks, ['field:doctor'], ['field:doctor'], [picks.slice(0, 3)])).toBe(false);
  expect(serviceFieldPicksValid(picks, ['field:doctor', 'field:unknown'], ['field:doctor'], [picks.slice(0, 3)])).toBe(true);
  expect(serviceFieldPicksValid([picks[0], picks[0], ...picks.slice(2)], [], [], [])).toBe(false);
  expect(serviceFieldPicksValid(picks.slice(0, 3), ['field:unknown'], [], [])).toBe(false);
});

it('checks Solaris Insider picks against field skills and open specializations', () => {
  const picks = [
    { Stat: 'skill:acting' as const, Quantity: 25 }, { Stat: 'skill:leadership' as const, Quantity: 25 },
    { Stat: 'skill:training' as const, Quantity: 25 }, { Stat: 'skill:negotiation' as const, Quantity: 25 },
    { Stat: 'skill:administration' as const, Quantity: 25 }, { Stat: 'skill:protocol' as const, Params: { subskill: 'Clan' }, Quantity: 25 }
  ];
  const eligible = [...picks.slice(0, 5), { Stat: 'skill:protocol' as const, Params: { subskill: { Choose: true as const } } }];
  expect(insiderFieldPicksValid(picks, eligible)).toBe(true);
  expect(insiderFieldPicksValid([...picks.slice(0, 5), picks[0]], eligible)).toBe(false);
  expect(insiderFieldPicksValid([...picks.slice(0, 5), { Stat: 'skill:small-arms', Quantity: 25 }], eligible)).toBe(false);
});

it('adds the source repeat penalty only on repeated Solaris VII Games', () => {
  const awards = [{ Stat: 'skill:running' as const, Quantity: 10 }];
  expect(solarisRepeatExperience(awards, false)).toEqual(awards);
  expect(solarisRepeatExperience(awards, true)).toEqual([...awards, { Stat: 'trait:in-for-life', Quantity: -150 }]);
});

it('validates Tour of Duty picks against distinct possessed Military Field skills', () => {
  const eligible = [{ Stat: 'skill:running' as const }, { Stat: 'skill:craft' as const, Params: { subskill: 'wood' } }];
  expect(tourFieldPicksValid([{ ...eligible[0], Quantity: 25 }, { ...eligible[1], Quantity: 25 }], eligible)).toBe(true);
  expect(tourFieldPicksValid([{ ...eligible[0], Quantity: 25 }, { ...eligible[0], Quantity: 25 }], eligible)).toBe(false);
  expect(tourFieldPicksValid([{ Stat: 'skill:lore', Params: { subskill: 'History' }, Quantity: 25 }], eligible)).toBe(false);
  expect(tourFieldPicksValid([], eligible)).toBe(true);
});

it('requires the four Civilian Job awards to fit one acquired field', () => {
  const pick = ['a', 'b', 'c', 'd'].map(subskill => ({ Stat: 'skill:interest' as const, Params: { subskill }, Quantity: 20 }));
  expect(civilianJobFieldMatches(pick, [pick])).toBe(true);
  expect(civilianJobFieldMatches(pick, [pick.slice(0, 2), pick.slice(2)])).toBe(false);
  expect(civilianJobFieldMatches([...pick.slice(0, 3), pick[0]], [pick])).toBe(false);
});

it('uses the Civilian Job 80-XP flexible fallback only when no Field is held', () => {
  const entries = [
    { Pick: { Count: 4, Options: [{ AnyOf: 'skill' }] }, Quantity: 20 },
    { Set: { Options: [{ AnyOf: 'attribute' }, { AnyOf: 'skill' }] }, Quantity: 85 }
  ];
  const fallback = civilianJobExperience(entries, []);
  expect(fallback.filter(entry => 'Pick' in entry)).toHaveLength(0);
  expect(fallback.filter(entry => 'Set' in entry).map(entry => entry.Quantity)).toEqual([85, 80]);
  expect(civilianJobExperience(entries, ['field:doctor'])).toEqual(entries);
});

describe('postgraduate flexible skill minimum', () => {
  it('requires at least 100 XP across at most four distinct skill instances', () => {
    const awards = [
      { Stat: 'skill:gunnery' as const, Params: { subskill: 'air' }, Quantity: 25 },
      { Stat: 'skill:gunnery' as const, Params: { subskill: 'air' }, Quantity: 25 },
      { Stat: 'skill:training' as const, Quantity: 50 },
      { Stat: 'attribute:intelligence' as const, Quantity: 75 }
    ];
    const university = [awards[0], awards[2]];
    expect(postgraduateSkillMinimum(awards, university)).toBe(true);
    expect(postgraduateSkillMinimum(awards, [awards[0]])).toBe(false);
    expect(postgraduateSkillMinimum(awards.slice(1), university)).toBe(false);
    const five = ['a', 'b', 'c', 'd', 'e'].map(subskill => ({ Stat: 'skill:interest' as const, Params: { subskill }, Quantity: 20 }));
    expect(postgraduateSkillMinimum(five, five)).toBe(false);
    expect(postgraduateSkillMinimum(awards, [{ Stat: 'skill:gunnery', Params: { subskill: 'mech' } }, awards[2]])).toBe(false);
  });
});

let fixture: ComponentFixture<ModuleStageComponent>;

let component: ModuleStageComponent;

let completions: Award[][];

const [north, south] = testRules().affiliations(year(100));

const northCoast = new Affiliation(north, north.Subaffiliations[0]);

type Setup = { affiliation?: Affiliation, priorTags?: TagId[], startingYear?: number, birthYear?: number, endingYear?: number };

const create = async (stage: number, setup: Setup = {}) => {
  fixture = TestBed.createComponent(ModuleStageComponent);
  component = fixture.componentInstance;
  fixture.componentRef.setInput('stage', stage);
  fixture.componentRef.setInput('startingYear', new BehaviorSubject(year(setup.startingYear ?? 100)));
  fixture.componentRef.setInput('affiliation', setup.affiliation ?? northCoast);
  fixture.componentRef.setInput('priorTags', setup.priorTags ?? []);
  fixture.componentRef.setInput('birthYear', year(setup.birthYear ?? 100));
  if (setup.endingYear !== undefined) fixture.componentRef.setInput('campaignYear', setup.endingYear);
  completions = [];
  component.complete.subscribe(experience => completions.push(experience));
  await settle(fixture);
};

/** Accepts the life event, which the dice make one without XP. */
const acceptLifeEvent = async () => {
  one<HTMLInputElement>(fixture, '#accept').click();
  await settle(fixture);
};

const setup = () => {
  let die = 0;
  TestBed.configureTestingModule({
    imports: [AppModule],
    providers: [provideTestRules(), { provide: RngService, useValue: { Roll: () => (die++ % 2) + 3 } }]
  });
};

describe('module and skill choices', () => {
  beforeEach(setup);

  it('offers the modules the character’s tags allow', async () => {
    await create(1);
    expect(optionTexts(one(fixture, '#bkg1'))).toEqual(['Farm', 'Manor', 'Harbour']);
    await create(1, { affiliation: new Affiliation(south) });
    expect(optionTexts(one(fixture, '#bkg1'))).toEqual(['Farm']);
  });

  it('keeps explicit module field awards separate from other module skills', async () => {
    await create(4);
    const base = testRules().modules(year(100), 4)[0];
    const field = testRules().fields(year(100)).find(item => item.Id === 'field:woodwork')!;
    const awarded = field.Skills.map(skill => ({ ...skill, Quantity: 30 }));
    const module = {
      ...base, Tags: ['field:woodwork' as const], FieldAwards: [{ Field: 'field:woodwork' as const, Quantity: 30, InsertAt: 1, RulesYear: 100 }], Experience: [
        { Stat: 'attribute:might' as const, Quantity: 10 }, ...awarded, { Stat: 'skill:lore' as const, Quantity: 10 }
      ]
    };
    vi.spyOn(component, 'currentModule', 'get').mockReturnValue(module);
    const rows = [
      [{ Stat: 'attribute:might', Quantity: 10 }],
      [{ Stat: 'skill:craft', Params: { subskill: 'wood' }, Quantity: 30 }],
      [{ Stat: 'skill:running', Quantity: 30 }],
      [{ Stat: 'skill:lore', Params: { subskill: 'elsewhere' }, Quantity: 10 }]
    ];
    component.exp = { isComplete: true, rows, rowExperience: rows } as unknown as typeof component.exp;
    expect(component.acquiredFieldGroups).toEqual([{ id: 'field:woodwork', skills: rows.slice(1, 3).flat() }]);
  });

  it('validates four skill picks against a restored choice-bearing Field', async () => {
    const world = structuredClone(testWorld);
    const field = world.fields.Fields.find(item => item.Id === 'field:woodwork')!;
    const first = field.Timeline[0];
    if (!('Add' in first)) throw new Error('field unavailable');
    first.Add.Skills = [
      { Stat: 'skill:craft', Params: { subskill: { Choose: true } } },
      { Stat: 'skill:running' },
      { Stat: 'skill:lore', Params: { subskill: 'History' } },
      { Stat: 'skill:lore', Params: { subskill: 'Science' } }
    ];
    TestBed.overrideProvider(RulesService, { useFactory: () => testRules(world) });
    const entries = first.Add.Skills.map(skill => ({ ...skill, Quantity: 30 }));
    const makeExperience = () => {
      const view = TestBed.createComponent(ExpComponent);
      view.componentRef.setInput('values', entries);
      view.detectChanges();
      return view;
    };
    const source = makeExperience();
    await choose(source, 'app-stat-choice select', 1);
    const saved = source.componentInstance.snapshot();
    const restored = makeExperience();
    const problems: string[] = [];
    restored.componentInstance.restore(saved, problem => problems.push(problem));
    expect(problems).toEqual([]);
    await create(4);
    const base = testRules(world).modules(year(100), 4)[0];
    vi.spyOn(component, 'currentModule', 'get').mockReturnValue({ ...base, Tags: ['field:woodwork'], FieldAwards: [{ Field: 'field:woodwork', Quantity: 30, InsertAt: 0, RulesYear: 100 }], Experience: entries });
    component.exp = restored.componentInstance;
    const groups = component.acquiredFieldGroups;
    expect(groups).toHaveLength(1);
    const valid = groups[0].skills.map(award => ({ ...award, Quantity: 20 }));
    expect(civilianJobFieldMatches(valid, groups.map(group => group.skills))).toBe(true);
    expect(civilianJobFieldMatches([...valid.slice(0, 3), { Stat: 'skill:craft', Params: { subskill: 'metal' }, Quantity: 20 }], groups.map(group => group.skills))).toBe(false);
  });
});

describe('completion and requirements', () => {
  beforeEach(setup);

  it('displays unresolved source restrictions for Think Tank and Civilian Job', async () => {
    await create(4);
    for (const [id, text] of [
      ['module-4:think-tank', 'non-military, non-combat'],
      ['module-4:civilian-job', 'one chosen Career Field']
    ] as const) {
      const rules = new RulesService();
      const module = rules.modules(rules.year(3076)!, 4).find(item => item.Id === id)!;
      const spy = vi.spyOn(component, 'currentModule', 'get').mockReturnValue(module);
      fixture.changeDetectorRef.markForCheck();
      fixture.detectChanges(false);
      expect(fixture.nativeElement.textContent).toContain(text);
      expect(fixture.nativeElement.textContent).toContain('not validated automatically');
      spy.mockRestore();
    }
  });

  it('shows the chosen module’s XP and when the stage ends', async () => {
    await create(1, { birthYear: 100 });
    await chooseText(fixture, '#bkg1', 'Manor');
    expect(component.subtotal).toBe(50);
    expect(component.affYear).toBe(106);
    expect(component.stageCompletionAge).toBe(6);
    expect(one(fixture, '.stage-timeline').textContent).toContain('End year: 106');
    expect(component.grantedTags).toEqual(['module-1:manor', 'upbringing:privileged', 'stage:1']);
  });

  it('is complete once the module and the life event are', async () => {
    await create(1);
    let endYear: number | undefined;
    component.affYearChanged.subscribe(year => endYear = year);
    await chooseText(fixture, '#bkg1', 'Farm');
    expect(component.isComplete).toBe(false);
    expect(all(fixture, '#toggleVisibilityStage1')).toHaveLength(0);
    await acceptLifeEvent();
    expect(component.isComplete).toBe(true);
    expect(completions.at(-1)).toEqual([{ Stat: 'attribute:might', Quantity: 50 }]);
    expect(endYear).toBe(106);

    const toggle = one<HTMLButtonElement>(fixture, '#toggleVisibilityStage1');
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    toggle.click();
    await settle(fixture);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(one(fixture, '.stage-timeline').closest('[hidden]')).not.toBeNull();

    fixture.componentRef.setInput('campaignYear', 105);
    await settle(fixture);
    expect(component.isComplete).toBe(false);
    expect(all(fixture, '#toggleVisibilityStage1')).toHaveLength(0);
    expect(one(fixture, '.stage-timeline').closest('[hidden]')).toBeNull();
    component.panel.toggle();
    expect(component.panel.expanded()).toBe(true);

    fixture.componentRef.setInput('campaignYear', 106);
    await settle(fixture);
    expect(one(fixture, '#toggleVisibilityStage1').getAttribute('aria-expanded')).toBe('false');
  });

  it('offers a module from another stage when its condition holds, lasting until an age', async () => {
    await create(2, { birthYear: 94 });
    expect(optionTexts(one(fixture, '#bkg2'))).toEqual(['Schooling']);
    await create(2, { birthYear: 94, priorTags: ['module-1:manor', 'upbringing:privileged', 'stage:1'] });
    expect(optionTexts(one(fixture, '#bkg2'))).toEqual(['Schooling', 'Job']);
    await chooseText(fixture, '#bkg2', 'Job');
    expect(component.affYear).toBe(112);
  });
});

describe('options and time limits', () => {
  beforeEach(setup);

  it('asks for an option when the module has some', async () => {
    await create(4);
    await chooseText(fixture, '#bkg4', 'Job');
    expect(optionTexts(one(fixture, '#bkgopt4'))).toEqual(['Night shift']);
    await acceptLifeEvent();
    expect(component.isComplete).toBe(false);
    await chooseText(fixture, '#bkgopt4', 'Night shift');
    expect(component.affYear).toBe(105);
    expect(component.isComplete).toBe(true);
    expect(component.experience).toEqual([
      { Stat: 'skill:craft', Params: { subskill: 'wood' }, Quantity: 30 },
      { Stat: 'trait:fortune', Quantity: 10 }
    ]);
    expect(component.grantedTags).toEqual(['module-4:job', 'stage:4']);
  });

  it('does not repeat attribute or trait XP from a repeated Stage 4 module', async () => {
    await create(4, { priorTags: ['module-4:job', 'stage:4'] });
    await chooseText(fixture, '#bkg4', 'Job');
    await chooseText(fixture, '#bkgopt4', 'Night shift');

    expect(component.moduleExperience).toEqual([
      { Stat: 'skill:craft', Params: { subskill: 'wood' }, Quantity: 30 }
    ]);
    expect(component.optionExperience).toEqual([]);
  });

  it('says when another module is picked', async () => {
    await create(1);
    let changes = 0;
    component.selectionChanged.subscribe(() => changes++);
    await chooseText(fixture, '#bkg1', 'Farm');
    await chooseText(fixture, '#bkg1', 'Manor');
    expect(changes).toBe(2);
  });

  it.each([103, 104])('disables Job if its required option cannot finish by %i', async endingYear => {
    await create(4, { endingYear });
    expect(one<HTMLOptionElement>(fixture, '#bkg4 option.opt').disabled).toBe(true);
  });

  it('accepts an option ending exactly at the cutoff and keeps it editable if the cutoff moves', async () => {
    await create(4, { endingYear: 105 });
    expect(one<HTMLOptionElement>(fixture, '#bkg4 option.opt').disabled).toBe(false);
    await chooseText(fixture, '#bkg4', 'Job');
    expect(one<HTMLOptionElement>(fixture, '#bkgopt4 option.opt').disabled).toBe(false);
    await chooseText(fixture, '#bkgopt4', 'Night shift');
    await acceptLifeEvent();
    expect(component.isComplete).toBe(true);

    fixture.componentRef.setInput('campaignYear', 104);
    await settle(fixture);
    expect(one<HTMLOptionElement>(fixture, '#bkgopt4 option.opt').disabled).toBe(true);
    expect(component.affYear).toBe(105);
    expect(component.isComplete).toBe(false);
    expect(component.snapshot().option).toBeDefined();
  });
});

describe('age and affiliation', () => {
  beforeEach(setup);

  it('checks an age-based module against the birth year, not the stage start', async () => {
    await create(2, {
      birthYear: 94, endingYear: 111,
      priorTags: ['module-1:manor', 'upbringing:privileged', 'stage:1']
    });
    const job = Array.from(one<HTMLSelectElement>(fixture, '#bkg2').options)
      .find(option => option.textContent?.trim() === 'Job');
    expect(job?.disabled).toBe(true);
  });

  it('can change affiliation at the end of the stage', async () => {
    await create(1);
    const changed: Affiliation[] = [];
    component.affiliationChanged.subscribe(choice => changed.push(choice));
    await chooseText(fixture, '#bkg1', 'Farm');
    one<HTMLInputElement>(fixture, '#changeAff1').dispatchEvent(new Event('change'));
    await settle(fixture);
    expect(component.changeAffState).toBe('on');
    expect(component.currentAffiliation).toBe(northCoast);
    expect(optionTexts(one(fixture, 'app-newaff #aff'))).toEqual(['South']);

    await chooseText(fixture, 'app-newaff #aff', 'South');
    expect(component.currentAffiliation.primary.Id).toBe('affiliation:south');
    expect(changed.at(-1)?.primary.Id).toBe('affiliation:south');
    expect(component.affiliationExperience).toEqual([{ Stat: 'attribute:wit', Quantity: 50 }]);
    expect(component.reqs).toEqual([{ Stat: 'attribute:wit', Op: '>=', Level: 2 }]);
    expect(all(fixture, 'app-newaff').length).toBe(1);
  });
});

describe('conditional awards', () => {
  beforeEach(setup);

  describe('conditional XP', () => {
    const errand: ModuleEntity = {
      Id: 'module-4:errand', Stage: 4,
      Timeline: [{
        From: 1,
        Add: {
          Label: 'Errand', Cost: 50, Duration: 2,
          Experience: [{ Stat: 'attribute:might', Quantity: 20 }, { Stat: 'attribute:wit', Quantity: 15, If: { Tag: 'region:core' } }]
        }
      }]
    };
    const world: RulesFiles = { ...testWorld, modules: { Modules: [...testWorld.modules.Modules, errand] } };
    const bonus = { Stat: 'attribute:wit', Quantity: 15 };

    beforeEach(() => {
      TestBed.overrideProvider(RulesService, { useFactory: () => testRules(world) });
    });

    it('is decided by the affiliation the stage starts with', async () => {
      await create(4);
      await chooseText(fixture, '#bkg4', 'Errand');
      expect(component.moduleExperience).toContainEqual(bonus);
      await create(4, { affiliation: new Affiliation(south) });
      await chooseText(fixture, '#bkg4', 'Errand');
      expect(component.moduleExperience).not.toContainEqual(bonus);
    });

    it('stays when the character changes affiliation at the end of the stage', async () => {
      await create(4);
      await chooseText(fixture, '#bkg4', 'Errand');
      one<HTMLInputElement>(fixture, '#changeAff4').dispatchEvent(new Event('change'));
      await settle(fixture);
      await chooseText(fixture, 'app-newaff #aff', 'South');
      expect(component.currentAffiliation.primary.Id).toBe('affiliation:south');
      expect(component.moduleExperience).toContainEqual(bonus);
    });
  });
});

describe('historical availability', () => {
  it('excludes Crucis March but allows other Federated Suns origins before 3132', async () => {
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(bundledRules)] });
    const rules = TestBed.inject(RulesService);
    const year = rules.year(3076)!;
    const primary = rules.affiliations(year).find(item => item.Id === 'affiliation:federated-suns')!;
    const view = TestBed.createComponent(ModuleStageComponent);
    view.componentRef.setInput('stage', 2);
    view.componentRef.setInput('startingYear', new BehaviorSubject(year));
    view.componentRef.setInput('birthYear', rules.year(3066));
    view.componentRef.setInput('campaignYear', 3131);
    for (const subaffiliation of primary.Subaffiliations) {
      view.componentRef.setInput('affiliation', new Affiliation(primary, subaffiliation));
      await settle(view);
      expect(view.componentInstance.modules.some(m => m.Id === 'module-2:adolescent-warfare'))
        .toBe(subaffiliation.Id !== 'subaffiliation:crucis-march');
    }
  });

  it('restores Born Mercenary Brat using the campaign year without duplicating its penalty', async () => {
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(bundledRules)] });
    const rules = TestBed.inject(RulesService);
    const year = rules.year(3076)!;
    const makeStage = async () => {
      const view = TestBed.createComponent(ModuleStageComponent);
      view.componentRef.setInput('stage', 1);
      view.componentRef.setInput('startingYear', new BehaviorSubject(year));
      view.componentRef.setInput('birthYear', year);
      view.componentRef.setInput('campaignYear', 3101);
      const primary = rules.affiliations(year).find(a => a.Id === 'affiliation:independent')!;
      const subaffiliation = primary.Subaffiliations.find(s => s.Id === 'subaffiliation:independent-mercenary')!;
      view.componentRef.setInput('affiliation', new Affiliation(primary, subaffiliation));
      await settle(view);
      return view;
    };
    const source = await makeStage();
    await chooseText(source, '#bkg1', 'Born Mercenary Brat');
    const restored = (await makeStage()).componentInstance;
    const reports: string[] = [];
    restored.restore(source.componentInstance.snapshot(), issue => reports.push(issue));
    expect(reports).toEqual([]);
    expect(restored.currentCost).toBe(245);
    expect(restored.moduleExperience.filter(entry => 'Stat' in entry && entry.Stat === 'trait:reputation'))
      .toEqual([{ Stat: 'trait:reputation', Quantity: -50 }, { Stat: 'trait:reputation', Quantity: -25 }]);
  });

  it('keeps old choices and asks for a formerly automatic affiliation language on restore', async () => {
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(bundledRules)] });
    const rules = TestBed.inject(RulesService);
    const view = TestBed.createComponent(ModuleStageComponent);
    view.componentRef.setInput('stage', 1);
    view.componentRef.setInput('startingYear', new BehaviorSubject(rules.year(3076)));
    view.componentRef.setInput('birthYear', rules.year(3076));
    view.componentRef.setInput('campaignYear', 3100);
    const primary = rules.affiliations(rules.year(3076)!).find(item => item.Id === 'affiliation:federated-suns')!;
    view.componentRef.setInput('affiliation', new Affiliation(primary));
    await settle(view);
    await chooseText(view, '#bkg1', 'White Collar');
    const saved = view.componentInstance.snapshot();
    const legacy = { ...saved, experience: { ...saved.experience, or: saved.experience.or.slice(0, -1) } };
    const reports: string[] = [];
    view.componentInstance.restore(legacy, issue => reports.push(issue));
    expect(reports.join()).toContain('affiliation language');
    expect(view.componentInstance.exp!.orChoices.last.isComplete).toBe(false);
  });
});

describe('Organized Crime', () => {
  it.each(['ordinary', 'repeat', 'Clan'])('binds both Organized Crime awards to one reviewed syndicate (%s)', async mode => {
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(bundledRules)] });
    const rules = TestBed.inject(RulesService);
    const year = rules.year(3076)!;
    const affiliations = rules.affiliations(year);
    const primary = affiliations.find(a => a.Id === (mode === 'Clan' ? 'affiliation:invading-clan' : 'affiliation:federated-suns'))!;
    const create = async () => {
      const view = TestBed.createComponent(ModuleStageComponent);
      view.componentRef.setInput('stage', 4);
      view.componentRef.setInput('startingYear', new BehaviorSubject(year));
      view.componentRef.setInput('birthYear', rules.year(3050));
      view.componentRef.setInput('campaignYear', 3100);
      view.componentRef.setInput('affiliation', new Affiliation(primary));
      await settle(view);
      if (mode === 'Clan') expect(optionTexts(one(view, '#bkg4'))).not.toContain('Organized Crime');
      view.componentRef.setInput('priorTags', mode === 'Clan' ? ['module-4:dark-caste'] : mode === 'repeat' ? ['module-4:organized-crime'] : []);
      await settle(view);
      return view;
    };
    const view = await create();
    await chooseText(view, '#bkg4', 'Organized Crime');
    const stage = view.componentInstance;
    const pair = (item: ModuleStageComponent) => item.moduleExperience.filter(entry =>
      'Stat' in entry && ['skill:career', 'skill:language'].includes(entry.Stat));
    const confirm = one<HTMLInputElement>(view, '[title="Confirm syndicate"]');
    await type(view, '[title="Syndicate"]', '  ', 'input');
    await type(view, '[title="Syndicate language"]', 'English', 'input');
    expect(confirm.disabled).toBe(true);
    await type(view, '[title="Syndicate"]', ' Example ', 'input');
    expect(pair(stage)).toEqual([]);
    confirm.click();
    await settle(view);
    expect(pair(stage)).toEqual([
      { Stat: 'skill:career', Params: { subskill: 'Example' }, Quantity: 100 },
      { Stat: 'skill:language', Params: { subskill: 'English' }, Quantity: 50 }
    ]);
    expect(stage.experience).toEqual(expect.arrayContaining(pair(stage)));
    expect(stage.moduleExperience.some(entry => 'Stat' in entry && entry.Stat === 'attribute:edge')).toBe(mode === 'ordinary');
    const saved = stage.snapshot();
    const loaded = await create();
    loaded.componentInstance.restore(saved, issue => { throw new Error(issue); });
    await settle(loaded);
    expect(pair(loaded.componentInstance)).toEqual(pair(stage));
    expect(loaded.componentInstance.snapshot().syndicate).toEqual(saved.syndicate);
    await type(view, '[title="Syndicate language"]', 'German', 'input');
    expect(pair(stage)).toEqual([]);
    expect(stage.experience).not.toContainEqual({ Stat: 'skill:language', Params: { subskill: 'English' }, Quantity: 50 });
    loaded.componentRef.setInput('affiliation', new Affiliation(primary, primary.Subaffiliations[0]));
    await settle(loaded);
    expect(pair(loaded.componentInstance)).toEqual([]);
    one<HTMLInputElement>(loaded, '[title="Confirm syndicate"]').click();
    await settle(loaded);
    expect(pair(loaded.componentInstance)).toHaveLength(2);
    loaded.componentRef.setInput('affiliation', new Affiliation(affiliations.find(a => a.Id === 'affiliation:draconis-combine')!));
    await settle(loaded);
    expect(pair(loaded.componentInstance)).toEqual([]);
  });
});

describe('Covert Operations', () => {
  it('offers the League Covert package after Police Academy and replaces it for Independent work', async () => {
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(bundledRules)] });
    const rules = TestBed.inject(RulesService);
    const primary = rules.affiliations(rules.year(3050)!, { birthYear: 3050, campaignYear: 3079 })
      .find(a => a.Id === 'affiliation:free-worlds-league')!;
    const view = TestBed.createComponent(ModuleStageComponent);
    view.componentRef.setInput('stage', 4);
    view.componentRef.setInput('startingYear', new BehaviorSubject(rules.year(3073)));
    view.componentRef.setInput('birthYear', rules.year(3050));
    view.componentRef.setInput('campaignYear', 3079);
    view.componentRef.setInput('affiliation', new Affiliation(primary, primary.Subaffiliations[0]));
    view.componentRef.setInput('priorTags', ['school:police-academy']);
    await settle(view);
    await chooseText(view, '#bkg4', 'Covert Operations');
    const league = { Stat: 'skill:investigation', Quantity: 40 };
    expect(view.componentInstance.moduleExperience).toContainEqual(league);
    view.componentInstance.changeCovertIndependent(true);
    await settle(view);
    expect(view.componentInstance.moduleExperience).not.toContainEqual(league);
    expect(view.componentInstance.moduleExperience).toContainEqual({ Stat: 'skill:acting', Quantity: 50 });
  });

  it('saves Independent Covert selection, replaces the normal package, and blocks repeating that selection', async () => {
    const world = structuredClone(bundledRules);
    const entity = world.modules.Modules.find(item => item.Id === 'module-4:covert-operations')!;
    for (const event of entity.Timeline) if ('Add' in event && event.Add) delete event.Add.Prereq;
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(world)] });
    const rules = TestBed.inject(RulesService);
    const view = TestBed.createComponent(ModuleStageComponent);
    view.componentRef.setInput('stage', 4);
    view.componentRef.setInput('startingYear', new BehaviorSubject(rules.year(3076)));
    view.componentRef.setInput('birthYear', rules.year(3050));
    view.componentRef.setInput('campaignYear', 3100);
    const primary = rules.affiliations(rules.year(3076)!).find(item => item.Id === 'affiliation:federated-suns')!;
    view.componentRef.setInput('affiliation', new Affiliation(primary));
    await settle(view);
    await chooseText(view, '#bkg4', 'Covert Operations');
    expect(view.componentInstance.moduleExperience).toContainEqual({ Stat: 'skill:investigation', Quantity: 65 });
    view.componentInstance.changeCovertIndependent(true);
    await settle(view);
    expect(view.componentInstance.moduleExperience).not.toContainEqual({ Stat: 'skill:investigation', Quantity: 65 });
    expect(view.componentInstance.moduleExperience).toContainEqual({ Stat: 'skill:acting', Quantity: 50 });
    expect(view.componentInstance.grantedTags).toContain('module-choice:covert-independent');
    const saved = view.componentInstance.snapshot();
    const reports: string[] = [];
    view.componentInstance.restore(saved, issue => reports.push(issue));
    expect(reports).toEqual([]);
    expect(view.componentInstance.covertIndependent).toBe(true);
    view.componentRef.setInput('priorTags', ['module-choice:covert-independent']);
    await settle(view);
    expect(view.componentInstance.covertIndependentAllowed).toBe(false);
    expect(view.componentInstance.covertIndependentSatisfied).toBe(false);
    view.componentInstance.changeCovertIndependent(false);
    expect(view.componentInstance.covertIndependentSatisfied).toBe(true);
  });
});

describe('Covert training', () => {
  it('round-trips Covert counts and preserves legacy allocations until conversion', async () => {
    const world = structuredClone(bundledRules);
    const entity = world.modules.Modules.find(item => item.Id === 'module-4:covert-operations')!;
    for (const event of entity.Timeline) if ('Add' in event && event.Add) delete event.Add.Prereq;
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(world)] });
    const rules = TestBed.inject(RulesService);
    const view = TestBed.createComponent(ModuleStageComponent);
    view.componentRef.setInput('stage', 4);
    view.componentRef.setInput('startingYear', new BehaviorSubject(rules.year(3076)));
    view.componentRef.setInput('birthYear', rules.year(3050));
    view.componentRef.setInput('campaignYear', 3100);
    const primary = rules.affiliations(rules.year(3076)!).find(item => item.Id === 'affiliation:invading-clan')!;
    view.componentRef.setInput('affiliation', new Affiliation(primary));
    view.componentRef.setInput('priorTags', ['field:police-officer']);
    view.componentRef.setInput('careerFieldIds', ['field:police-officer']);
    view.componentRef.setInput('careerFieldSkills', [[{ Stat: 'skill:acting' }]]);
    await settle(view);
    await chooseText(view, '#bkg4', 'Covert Operations');
    view.componentInstance.changeCovertSkillCount(1);
    await settle(view);
    expect(view.componentInstance.exp!.pickChoices.last.pickers.first.options).toEqual([{ Stat: 'skill:acting' }]);
    view.componentInstance.exp!.pickChoices.last.restore([{ option: 'skill:acting' }], () => { });
    const saved = view.componentInstance.snapshot();
    const reports: string[] = [];
    view.componentInstance.restore(saved, issue => reports.push(issue));
    expect(reports).toEqual([]);
    expect(view.componentInstance.snapshot().covertSkillCount).toBe(1);
    expect(view.componentInstance.exp!.pickChoices.last.snapshot()).toEqual([{ option: 'skill:acting' }]);
    const legacy = { ...saved, covertSkillCount: undefined, experience: { ...saved.experience, picks: saved.experience.picks.slice(0, 1), shares: [{ pick: { option: 'attribute:body' }, quantity: 100 }] } };
    view.componentInstance.restore(legacy, issue => reports.push(issue));
    expect(view.componentInstance.legacyCovertAllocation).toBe(true);
    expect(view.componentInstance.snapshot().experience.shares).toMatchObject(legacy.experience.shares);
    expect(view.componentInstance.covertSkillPicksSatisfied).toBe(false);
    expect(reports.some(report => report.includes('legacy flexible allocation'))).toBe(true);
    view.componentInstance.changeCovertSkillCount(0);
    await settle(view);
    expect(view.componentInstance.snapshot().covertSkillCount).toBe(0);
    expect(view.componentInstance.covertSkillPicksSatisfied).toBe(true);
  });

  it('supports zero through six Covert Field awards and defers unknown Field provenance', () => {
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(bundledRules)] });
    const component = TestBed.createComponent(ModuleStageComponent).componentInstance;
    vi.spyOn(component, 'currentModule', 'get').mockReturnValue({ Id: 'module-4:covert-operations', Experience: [{ Set: { Options: [{ AnyOf: 'skill' }] }, Quantity: 150 }] } as any);
    component.priorTags = ['field:police-officer'];
    component.careerFieldIds = ['field:police-officer'];
    component.careerFieldSkills = [[{ Stat: 'skill:acting' }]];
    component.changeCovertSkillCount(1);
    expect(component.moduleExperience).toContainEqual({ Pick: { Count: 1, Options: [{ AnyOf: 'skill' }] }, Quantity: 25 });
    component.exp = { pickChoices: { last: { experience: [{ Stat: 'skill:acting', Quantity: 25 }] } } } as unknown as ExpComponent;
    expect(component.covertSkillPicksSatisfied).toBe(true);
    component.careerFieldSkills = [[{ Stat: 'skill:negotiation' }]];
    expect(component.covertSkillPicksSatisfied).toBe(false);
    component.careerFieldSkills = [[]];
    expect(component.covertFieldProvenanceComplete).toBe(false);
    expect(component.covertSkillPicksSatisfied).toBe(true);
    component.careerFieldIds = [];
    expect(component.covertSkillPicksSatisfied).toBe(true);
    component.changeCovertSkillCount(0);
    expect(component.covertSkillPicksSatisfied).toBe(true);
    expect(component.moduleExperience.some(entry => 'Pick' in entry)).toBe(false);
  });
});

describe('Field validation', () => {
  it.each([['free-trader', 5], ['deep-periphery-trader', 5], ['merchant-master', 6], ['diamond-shark-warrior-merchant', 6], ['sea-fox-warrior-merchant', 6]] as const)('validates %s against its named Field definitions', (id, count) => {
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(bundledRules)] });
    const component = TestBed.createComponent(ModuleStageComponent).componentInstance;
    const rules = TestBed.inject(RulesService);
    vi.spyOn(component, 'currentModule', 'get').mockReturnValue({ Id: 'module-4:merchant' } as any);
    vi.spyOn(component, 'currentOption', 'get').mockReturnValue({ Id: id } as any);
    component.currentOptionId = id;
    component.currentStartingYear = rules.year(3076);
    const invalid = ['acting', 'small-arms', 'martial-arts', 'gunnery', 'piloting', 'artillery'].slice(0, count).map(skill => ({ Stat: `skill:${skill}` as const, Quantity: 25 }));
    component.optionalexp = { pickChoices: { last: { experience: invalid } } } as unknown as ExpComponent;
    expect(component.merchantFieldDefinitions).toHaveLength(count === 5 ? 2 : 3);
    const named = component.optionPickFields![0];
    expect(named.some(skill => skill.Stat === 'skill:leadership')).toBe(count === 6);
    expect(named.some(skill => skill.Stat === 'skill:acting')).toBe(false);
    if (component.merchantWarriorOption) {
      component.priorTags = component.careerFieldIds = ['field:clan-cavalry'];
      component.careerFieldSkills = [invalid.slice(1)];
      expect(component.optionPickFields).toEqual([named, invalid.slice(1)]);
    }
    expect(component.merchantFieldPicksSatisfied).toBe(false);
  });

  it.each([['module-4:clan-warrior-washout', 2], ['module-4:cloister-training', 3]] as const)('applies Field validation to %s', (id, count) => {
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(bundledRules)] });
    const component = TestBed.createComponent(ModuleStageComponent).componentInstance;
    vi.spyOn(component, 'currentModule', 'get').mockReturnValue({ Id: id } as any);
    const picks = ['acting', 'training', 'leadership'].slice(0, count).map(skill => ({ Stat: `skill:${skill}` as const, Quantity: 25 }));
    component.exp = { pickChoices: { last: { experience: picks } } } as unknown as ExpComponent;
    component.priorTags = ['field:clan-cavalry'];
    component.previousTags = ['module-2:freeborn-sibko', 'field:clan-cavalry'];
    component.careerFieldIds = ['field:clan-cavalry'];
    component.careerFieldSkills = [picks.slice(1)];
    expect(component.clanWarriorPicksSatisfied).toBe(false);
    component.careerFieldSkills = [picks];
    expect(component.clanWarriorPicksSatisfied).toBe(true);
  });

  it.each([3076, 3101])('pools Cloister skills independently of the previous module in %i', async year => {
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(bundledRules)] });
    const rules = TestBed.inject(RulesService);
    const view = TestBed.createComponent(ModuleStageComponent);
    const stage = view.componentInstance;
    const ids = ['field:clan-basic-training', 'field:clan-cavalry', 'field:officer-training'];
    const basic = [{ Stat: 'skill:martial-arts' }, { Stat: 'skill:small-arms' }];
    const branch = [{ Stat: 'skill:artillery' }, { Stat: 'skill:driving', Params: { subskill: 'ground' } }];
    view.componentRef.setInput('stage', 4);
    view.componentRef.setInput('startingYear', new BehaviorSubject(rules.year(year)));
    view.componentRef.setInput('birthYear', rules.year(year - 24));
    view.componentRef.setInput('campaignYear', year + 5);
    view.componentRef.setInput('priorTags', ['location:clan', 'location:inner-sphere', 'caste:warrior', ...ids]);
    view.componentRef.setInput('careerFieldIds', ids);
    view.componentRef.setInput('careerFieldSkills', [basic, branch, [{ Stat: 'skill:leadership' }]]);
    await settle(view);
    await chooseText(view, '#bkg4', 'Cloister Training');
    const picker = () => stage.exp!.pickChoices.last;
    expect(picker().pickers.first.options).toEqual([...basic, ...branch]);
    const report = (message: string) => { throw new Error(message); };
    const picks = [basic[0], ...branch];
    picker().restore([{ option: 'skill:martial-arts' }, { option: 'skill:artillery' },
    { option: 'skill:driving', params: { subskill: 'ground' } }], report);
    stage.restore(stage.snapshot(), report);
    expect(picker().experience).toEqual(picks.map(skill => ({ ...skill, Quantity: 25 })));
    expect(stage.clanWarriorPicksSatisfied).toBe(true);
    view.componentRef.setInput('careerFieldSkills', [basic, branch.slice(0, 1)]);
    await settle(view);
    expect(picker().snapshot()[2]).toEqual({});
    expect(stage.clanWarriorPicksSatisfied).toBe(false);
    view.componentRef.setInput('careerFieldSkills', [basic, []]);
    await settle(view);
    expect(stage.modulePickFields).toBeUndefined();
    expect(picker().pickers.first.options.length).toBeGreaterThan(4);
  });
});

describe('Clan service', () => {
  it.each([3076, 3102])('filters and restores Service Field choices in %i', async year => {
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(bundledRules)] });
    const rules = TestBed.inject(RulesService);
    const view = TestBed.createComponent(ModuleStageComponent);
    const stage = view.componentInstance;
    const skills = ['acting', 'training', 'leadership', 'negotiation'].map(id => ({ Stat: `skill:${id}` as const }));
    view.componentRef.setInput('stage', 4);
    view.componentRef.setInput('startingYear', new BehaviorSubject(rules.year(year)));
    view.componentRef.setInput('birthYear', rules.year(3050));
    view.componentRef.setInput('campaignYear', 3110);
    view.componentRef.setInput('priorTags', ['affiliation:comstar', 'field:doctor', 'field:manager']);
    view.componentRef.setInput('careerFieldIds', ['field:doctor', 'field:manager']);
    view.componentRef.setInput('careerFieldSkills', [skills.slice(0, 2), skills.slice(2)]);
    await settle(view);
    await chooseText(view, '#bkg4', year === 3076 ? 'ComStar/Word of Blake Service' : 'ComStar Service');
    if (year === 3076) await chooseText(view, '#bkgopt4', 'ComStar Service');
    const picker = () => (year === 3076 ? stage.optionalexp : stage.exp)!.pickChoices.last;
    expect(picker().pickers.first.options).toEqual(skills);
    const saved = skills.map(skill => ({ option: skill.Stat }));
    const report = (message: string) => { throw new Error(message); };
    picker().restore(saved, report);
    stage.restore(stage.snapshot(), report);
    expect(picker().snapshot()).toEqual(saved);
    view.componentRef.setInput('careerFieldSkills', [skills.slice(0, 2), skills.slice(2, 3)]);
    await settle(view);
    expect(picker().snapshot()[3]).toEqual({});
    view.componentRef.setInput('priorTags', ['affiliation:comstar']);
    await settle(view);
    expect(picker().pickers.first.options.length).toBeGreaterThan(4);
  });

  it('validates the service bonus in either the selected option or the standalone module', () => {
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(bundledRules)] });
    const component = TestBed.createComponent(ModuleStageComponent).componentInstance;
    vi.spyOn(component, 'currentModule', 'get').mockReturnValue({ Id: 'module-4:comstar-word-of-blake-service' } as any);
    const option = vi.spyOn(component, 'currentOption', 'get');
    const picks = ['acting', 'training', 'leadership', 'negotiation'].map(id => ({ Stat: `skill:${id}` as const, Quantity: 40 }));
    const exp = { pickChoices: { last: { experience: picks } } } as unknown as ExpComponent;
    component.exp = exp;
    component.optionalexp = exp;
    component.priorTags = ['field:doctor'];
    component.careerFieldIds = ['field:doctor'];
    component.careerFieldSkills = [picks.slice(0, 3)];
    option.mockReturnValue({} as any);
    expect(component.serviceFieldPicksSatisfied).toBe(false);
    option.mockReturnValue(undefined);
    expect(component.serviceFieldPicksSatisfied).toBe(false);
    component.careerFieldSkills = [picks];
    expect(component.serviceFieldPicksSatisfied).toBe(true);
  });
});

describe('service and trade', () => {
  it('validates To Serve and Protect picks from held Police Fields, deferring missing provenance', async () => {
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(bundledRules)] });
    const rules = TestBed.inject(RulesService);
    const view = TestBed.createComponent(ModuleStageComponent);
    view.componentRef.setInput('stage', 4);
    view.componentRef.setInput('startingYear', new BehaviorSubject(rules.year(3076)));
    view.componentRef.setInput('birthYear', rules.year(3050));
    view.componentRef.setInput('campaignYear', 3100);
    const primary = rules.affiliations(rules.year(3076)!).find(item => item.Id === 'affiliation:invading-clan')!;
    view.componentRef.setInput('affiliation', new Affiliation(primary));
    const police = ['acting', 'small-arms', 'martial-arts', 'leadership'].map(id => ({ Stat: `skill:${id}` as const }));
    view.componentRef.setInput('priorTags', ['field:police-officer', 'field:doctor']);
    view.componentRef.setInput('careerFieldIds', ['field:police-officer', 'field:doctor']);
    view.componentRef.setInput('careerFieldSkills', [police, [{ Stat: 'skill:negotiation' }]]);
    await settle(view);
    await chooseText(view, '#bkg4', 'To Serve and Protect');
    const picks = view.componentInstance.exp!.pickChoices.last;
    expect(picks.pickers.first.options).toEqual(police);
    const savedPicks = police.map(skill => ({ option: skill.Stat }));
    const reports: string[] = [];
    picks.restore(savedPicks, issue => reports.push(issue));
    const saved = view.componentInstance.snapshot();
    view.componentInstance.restore(saved, issue => reports.push(issue));
    expect(reports).toEqual([]);
    expect(view.componentInstance.exp!.pickChoices.last.snapshot()).toEqual(savedPicks);
    view.componentInstance.exp!.pickChoices.last.restore([{ option: 'skill:artillery' }, ...savedPicks.slice(1)], () => {});
    expect(view.componentInstance.policeFieldPicksSatisfied).toBe(false);
    const awarded = police.map(skill => ({ ...skill, Quantity: 25 }));
    const spy = vi.spyOn(view.componentInstance.exp!.pickChoices.last, 'experience', 'get').mockReturnValue(awarded);
    expect(view.componentInstance.policeFieldPicksSatisfied).toBe(true);
    spy.mockReturnValue([...awarded.slice(0, 3), { Stat: 'skill:negotiation', Quantity: 25 }]);
    expect(view.componentInstance.policeFieldPicksSatisfied).toBe(false);
    view.componentRef.setInput('priorTags', ['field:police-officer', 'field:detective', 'field:doctor']);
    await settle(view);
    expect(view.componentInstance.exp!.pickChoices.last.pickers.first.options.length).toBeGreaterThan(4);
    expect(view.componentInstance.exp!.pickChoices.last.snapshot()[0]).toEqual({});
    expect(view.componentInstance.modulePickFields).toBeUndefined();
    expect(view.componentInstance.policeFieldProvenanceComplete).toBe(false);
    expect(view.componentInstance.policeFieldPicksSatisfied).toBe(true);
    spy.mockReturnValue([awarded[0], awarded[0], ...awarded.slice(2)]);
    expect(view.componentInstance.policeFieldPicksSatisfied).toBe(false);
  });

  it('restores Free Trader open and fixed subskills without admitting Manager skills', async () => {
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(bundledRules)] });
    const rules = TestBed.inject(RulesService);
    const view = TestBed.createComponent(ModuleStageComponent);
    view.componentRef.setInput('stage', 4);
    view.componentRef.setInput('startingYear', new BehaviorSubject(rules.year(3076)));
    view.componentRef.setInput('birthYear', rules.year(3050));
    view.componentRef.setInput('campaignYear', 3100);
    view.componentRef.setInput('priorTags', ['field:merchant']);
    await settle(view);
    await chooseText(view, '#bkg4', 'Merchant');
    await chooseText(view, '#bkgopt4', 'Free Trader');
    const stage = view.componentInstance;
    const picker = () => stage.optionalexp!.pickChoices.last;
    expect(picker().pickers.first.options.map(skill => skill.Stat)).not.toContain('skill:leadership');
    const saved = [
      { option: 'skill:streetwise', params: { subskill: 'Solaris VII' } },
      { option: 'skill:technician', params: { subskill: 'jets' } },
      { option: 'skill:career', params: { subskill: 'Merchant Marine' } },
      { option: 'skill:protocol', params: { subskill: 'Lyran' } },
      { option: 'skill:appraisal' }
    ];
    const report = (message: string) => { throw new Error(message); };
    picker().restore(saved, report);
    stage.restore(stage.snapshot(), report);
    expect(picker().snapshot()).toEqual(saved);
    expect(picker().experience).toEqual(saved.map(({ option, params }) => ({ Stat: option, Params: params, Quantity: 20 })));
    expect(stage.merchantFieldPicksSatisfied).toBe(true);
  });
});

async function startSolarisInsider(internship?: Award[]) {
  const rules = TestBed.inject(RulesService);
  const view = TestBed.createComponent(ModuleStageComponent);
  view.componentRef.setInput('stage', 4);
  view.componentRef.setInput('startingYear', new BehaviorSubject(rules.year(3076)));
  view.componentRef.setInput('birthYear', rules.year(3050));
  view.componentRef.setInput('campaignYear', 3100);
  const primary = rules.affiliations(rules.year(3076)!).find(item => item.Id === 'affiliation:invading-clan')!;
  view.componentRef.setInput('affiliation', new Affiliation(primary));
  if (internship) {
    view.componentRef.setInput('priorTags', ['school:solaris-internship', 'module-4:solaris-insider']);
    view.componentRef.setInput('internshipSkills', internship);
  }
  await settle(view);
  await chooseText(view, '#bkg4', 'Solaris Insider');
  return view;
}

describe('Solaris Insider', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(bundledRules)] });
  });

  it('restores the Solaris Insider Protocol subskill and its XP', async () => {
    const view = await startSolarisInsider();
    const stage = view.componentInstance;
    const report = (message: string) => { throw new Error(message); };
    const savedPicks = [
      { option: 'skill:protocol' as const, params: { subskill: 'Solaris VII' } },
      ...['administration', 'leadership', 'negotiation', 'training', 'sensor-operations'].map(id => ({ option: `skill:${id}` as const }))
    ];
    stage.exp!.pickChoices.last.restore(savedPicks, report);
    stage.restore(stage.snapshot(), report);
    expect(stage.insiderFieldPicksSatisfied).toBe(true);
    expect(stage.exp!.pickChoices.last.experience[0]).toEqual({
      Stat: 'skill:protocol', Params: { subskill: 'Solaris VII' }, Quantity: 25
    });
    const internship = stage.exp!.pickChoices.last.experience;
    const repeat = (await startSolarisInsider(internship)).componentInstance;
    repeat.exp!.pickChoices.last.restore(savedPicks, report);
    repeat.restore(repeat.snapshot(), report);
    expect(repeat.exp!.pickChoices.last.experience).toEqual(internship);
    expect(repeat.moduleExperience).toContainEqual({ Stat: 'trait:in-for-life', Quantity: -100 });
  });

  it('uses Solaris Insider fallback fields only without an Internship and preserves the source repeat penalty', async () => {
    const view = await startSolarisInsider();
    const picks = view.componentInstance.exp!.pickChoices.last;
    const savedPicks = ['acting', 'administration', 'leadership', 'negotiation', 'training', 'sensor-operations'].map(id => ({ option: `skill:${id}` as const }));
    expect(picks.pickers.first.options.map(skill => skill.Stat)).not.toContain('skill:small-arms');
    const reports: string[] = [];
    picks.restore(savedPicks, issue => reports.push(issue));
    view.componentInstance.restore(view.componentInstance.snapshot(), issue => reports.push(issue));
    expect(reports).toEqual([]);
    expect(view.componentInstance.exp!.pickChoices.last.snapshot()).toEqual(savedPicks);
    const awarded = savedPicks.map(({ option }) => ({ Stat: option, Quantity: 25 }));
    const picker = () => view.componentInstance.exp!.pickChoices.last;
    expect(view.componentInstance.insiderFieldPicksSatisfied).toBe(true);
    picker().restore([{ option: 'skill:small-arms' }, ...savedPicks.slice(1)], () => {});
    expect(view.componentInstance.insiderFieldPicksSatisfied).toBe(false);
    picker().restore(savedPicks, issue => reports.push(issue));
    view.componentRef.setInput('priorTags', ['school:solaris-internship']);
    view.componentRef.setInput('internshipSkills', awarded);
    await settle(view);
    expect(picker().pickers.first.options.map(skill => skill.Stat)).toEqual(awarded.map(skill => skill.Stat));
    view.componentInstance.restore(view.componentInstance.snapshot(), issue => reports.push(issue));
    expect(reports).toEqual([]);
    expect(picker().experience).toEqual(awarded);
    view.componentRef.setInput('internshipSkills', awarded.slice(0, 5));
    await settle(view);
    expect(picker().snapshot()[5]).toEqual({});
    expect(view.componentInstance.insiderFieldPicksSatisfied).toBe(false);
    view.componentRef.setInput('internshipSkills', awarded);
    await settle(view);
    picker().restore(savedPicks, issue => reports.push(issue));
    expect(view.componentInstance.insiderFieldPicksSatisfied).toBe(true);
    view.componentRef.setInput('internshipSkills', []);
    await settle(view);
    expect(view.componentInstance.insiderFieldProvenanceComplete).toBe(false);
    expect(view.componentInstance.insiderFieldPicksSatisfied).toBe(true);
    view.componentInstance.currentModuleId = undefined;
    view.componentInstance.moduleChanged();
    view.componentRef.setInput('priorTags', ['module-4:solaris-insider']);
    await settle(view);
    await chooseText(view, '#bkg4', 'Solaris Insider');
    expect(view.componentInstance.moduleExperience).toContainEqual({ Stat: 'trait:in-for-life', Quantity: -100 });
  });
});

describe('civilian and Solaris skills', () => {
  it('rejects a stale Civilian Job pick outside the acquired Field', async () => {
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(bundledRules)] });
    const rules = TestBed.inject(RulesService);
    const view = TestBed.createComponent(ModuleStageComponent);
    view.componentRef.setInput('stage', 4);
    view.componentRef.setInput('startingYear', new BehaviorSubject(rules.year(3076)));
    view.componentRef.setInput('birthYear', rules.year(3050));
    view.componentRef.setInput('campaignYear', 3100);
    const primary = rules.affiliations(rules.year(3076)!).find(item => item.Id === 'affiliation:invading-clan')!;
    view.componentRef.setInput('affiliation', new Affiliation(primary));
    view.componentRef.setInput('priorTags', ['field:clan-cavalry']);
    view.componentRef.setInput('careerFieldIds', ['field:clan-cavalry']);
    const skills = ['artillery', 'martial-arts', 'melee-weapons', 'sensor-operations'].map(id => ({ Stat: `skill:${id}` as const }));
    view.componentRef.setInput('careerFieldSkills', [skills]);
    await settle(view);
    await chooseText(view, '#bkg4', 'Civilian Job');
    const stage = view.componentInstance;
    const saved = skills.map(skill => ({ option: skill.Stat }));
    const report = (message: string) => { throw new Error(message); };
    stage.exp!.pickChoices.last.restore(saved, report);
    stage.restore(stage.snapshot(), report);
    const picks = stage.exp!.pickChoices.last;
    expect(picks.snapshot()).toEqual(saved);
    expect(picks.pickers.first.options.map(skill => skill.Stat)).not.toContain('skill:negotiation');
    expect(stage.civilianJobFieldSatisfied).toBe(true);
    const reports: string[] = [];
    picks.restore([{ option: 'skill:small-arms' }, ...skills.slice(1).map(skill => ({ option: skill.Stat }))], issue => reports.push(issue));
    await settle(view);
    expect(reports).toEqual([expect.stringContaining('no longer offered')]);
    expect(view.componentInstance.civilianJobFieldSatisfied).toBe(false);
    expect(view.componentInstance.isComplete).toBe(false);
  });

  async function solarisGames(repeated: boolean) {
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(bundledRules)] });
    const rules = TestBed.inject(RulesService);
    const view = TestBed.createComponent(ModuleStageComponent);
    view.componentRef.setInput('stage', 4);
    view.componentRef.setInput('startingYear', new BehaviorSubject(rules.year(3076)));
    view.componentRef.setInput('birthYear', rules.year(3050));
    view.componentRef.setInput('campaignYear', 3100);
    const primary = rules.affiliations(rules.year(3076)!).find(item => item.Id === 'affiliation:invading-clan')!;
    view.componentRef.setInput('affiliation', new Affiliation(primary));
    view.componentRef.setInput('priorTags', ['field:clan-cavalry', 'field:officer-training', ...(repeated ? ['module-4:solaris-vii-games'] : [])]);
    view.componentRef.setInput('careerFieldIds', ['field:clan-cavalry', 'field:officer-training']);
    const cavalry = ['artillery', 'martial-arts', 'melee-weapons', 'sensor-operations', 'running', 'small-arms'].map(id => ({ Stat: `skill:${id}` as const }));
    view.componentRef.setInput('careerFieldSkills', [cavalry, [{ Stat: 'skill:leadership' }]]);
    await settle(view);
    await chooseText(view, '#bkg4', 'Solaris VII Games');
    return { view, cavalry };
  }

  it('restores the Military Field picks and repeat penalty for Solaris VII Games', async () => {
    const { view, cavalry } = await solarisGames(true);
    const stage = view.componentInstance;
    const report = (message: string) => { throw new Error(message); };
    const saved = cavalry.map(skill => ({ option: skill.Stat }));
    stage.exp!.pickChoices.last.restore(saved, report);
    stage.restore(stage.snapshot(), report);
    expect(stage.exp!.pickChoices.last.snapshot()).toEqual(saved);
    expect(stage.solarisFieldPicksSatisfied).toBe(true);
    expect(stage.moduleExperience).toContainEqual({ Stat: 'trait:in-for-life', Quantity: -150 });
    expect(stage.moduleExperience).toContainEqual({
      Set: { Options: [{ AnyOf: 'attribute' }, { AnyOf: 'trait' }, { AnyOf: 'skill' }] }, Quantity: 125
    });
  });

  it('checks Solaris picks from Military Fields, excluding Officer Training and deferring ambiguous Tech Fields', async () => {
    const { view, cavalry } = await solarisGames(false);
    const picks = view.componentInstance.exp!.pickChoices.last;
    expect(picks.pickers.first.options).toEqual(cavalry);
    expect(view.componentInstance.solarisFieldProvenanceComplete).toBe(true);
    picks.restore([{ option: 'skill:leadership' }, ...cavalry.slice(1).map(skill => ({ option: skill.Stat }))], () => {});
    expect(view.componentInstance.solarisFieldPicksSatisfied).toBe(false);
    const awarded = cavalry.map(ref => ({ ...ref, Quantity: 45 }));
    const spy = vi.spyOn(picks, 'experience', 'get').mockReturnValue(awarded);
    expect(view.componentInstance.solarisFieldPicksSatisfied).toBe(true);
    spy.mockReturnValue([...awarded.slice(0, 5), { Stat: 'skill:leadership', Quantity: 45 }]);
    expect(view.componentInstance.solarisFieldPicksSatisfied).toBe(false);
    view.componentRef.setInput('priorTags', ['field:clan-cavalry', 'field:officer-training', 'field:engineer']);
    await settle(view);
    expect(picks.pickers.first.options.length).toBeGreaterThan(6);
    expect(view.componentInstance.solarisFieldProvenanceComplete).toBe(false);
    expect(view.componentInstance.solarisFieldPicksSatisfied).toBe(true);
    spy.mockRestore();
    expect(picks.snapshot()[0]).toEqual({});
    expect(view.componentInstance.modulePickFields).toBeUndefined();
    expect(view.componentInstance.solarisFieldPicksSatisfied).toBe(false);
  });
});

async function checkTourSkillChanges(first: ComponentFixture<ModuleStageComponent>) {
  const picks = first.componentInstance.optionalexp!.pickChoices.last;
  const staleIssues: string[] = [];
  picks.restore([{ option: 'skill:negotiation' }], issue => staleIssues.push(issue));
  expect(staleIssues).toEqual([expect.stringContaining('skill:negotiation')]);
  expect(first.componentInstance.isComplete).toBe(false);
  expect(first.componentInstance.tourSkillPicksSatisfied).toBe(false);
  picks.restore([{ option: 'skill:artillery' }], () => { });
  expect(first.componentInstance.tourSkillPicksSatisfied).toBe(true);
  first.componentRef.setInput('priorTags', ['field:clan-cavalry', 'field:doctor']);
  first.componentRef.setInput('careerFieldIds', ['field:clan-cavalry', 'field:doctor']);
  first.componentRef.setInput('careerFieldSkills', [[{ Stat: 'skill:artillery' }], [{ Stat: 'skill:negotiation' }]]);
  await settle(first);
  expect(first.componentInstance.tourFieldProvenanceComplete).toBe(true);
  first.componentRef.setInput('careerFieldSkills', [[], [{ Stat: 'skill:negotiation' }]]);
  expect(first.componentInstance.tourFieldProvenanceComplete).toBe(false);
  first.componentRef.setInput('careerFieldSkills', [[{ Stat: 'skill:artillery' }], [{ Stat: 'skill:negotiation' }]]);
  first.componentRef.setInput('priorTags', ['field:clan-cavalry', 'field:clan-cavalry']);
  expect(first.componentInstance.tourFieldProvenanceComplete).toBe(false);
  first.componentRef.setInput('priorTags', ['field:clan-cavalry']);
  picks.restore([{ option: 'skill:negotiation' }], () => { });
  expect(first.componentInstance.tourSkillPicksSatisfied).toBe(false);
  first.componentRef.setInput('priorTags', ['field:clan-cavalry', 'field:clan-elemental', 'field:doctor']);
  await settle(first);
  expect(first.componentInstance.tourFieldProvenanceComplete).toBe(false);
  expect(picks.snapshot()).toEqual([{}]);
  picks.restore([{ option: 'skill:negotiation' }], message => { throw new Error(message); });
  expect(first.componentInstance.tourSkillPicksSatisfied).toBe(true);
  first.componentInstance.changeTourSkillCount(2);
  await settle(first);
  const duplicate = [{ Stat: 'skill:artillery' as const, Quantity: 25 }, { Stat: 'skill:artillery' as const, Quantity: 25 }];
  const duplicateSpy = vi.spyOn(first.componentInstance.optionalexp!.pickChoices.last, 'experience', 'get').mockReturnValue(duplicate);
  expect(first.componentInstance.tourSkillPicksSatisfied).toBe(false);
  duplicateSpy.mockRestore();
  first.componentInstance.changeTourSkillCount(1);
  await settle(first);
}

describe('Tour of Duty', () => {
  it('persists a Tour of Duty choice of fewer than the maximum skill awards', async () => {
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(bundledRules)] });
    const rules = TestBed.inject(RulesService);
    const primary = rules.affiliations(rules.year(3076)!).find(item => item.Id === 'affiliation:invading-clan')!;
    const subaffiliation = primary.Subaffiliations.find(item => item.Id === 'subaffiliation:clan-hells-horses')!;
    const make = async () => {
      const view = TestBed.createComponent(ModuleStageComponent);
      view.componentRef.setInput('stage', 4);
      view.componentRef.setInput('startingYear', new BehaviorSubject(rules.year(3076)));
      view.componentRef.setInput('birthYear', rules.year(3058));
      view.componentRef.setInput('campaignYear', 3100);
      view.componentRef.setInput('affiliation', new Affiliation(primary, subaffiliation));
      view.componentRef.setInput('priorTags', ['field:clan-cavalry']);
      view.componentRef.setInput('careerFieldIds', ['field:clan-cavalry']);
      view.componentRef.setInput('careerFieldSkills', [[{ Stat: 'skill:artillery' }]]);
      await settle(view);
      return view;
    };
    const first = await make();
    await chooseText(first, '#bkg4', 'Tour of Duty');
    await chooseText(first, '#bkgopt4', 'Clan Tour');
    expect(first.componentInstance.effectiveTourSkillCount).toBe(10);
    const report = (message: string) => { throw new Error(message); };
    const partial = [{ option: 'skill:artillery' }];
    first.componentInstance.optionalexp!.pickChoices.last.restore(partial, report);
    const loaded = await make();
    loaded.componentInstance.restore(first.componentInstance.snapshot(), report);
    expect(loaded.componentInstance.effectiveTourSkillCount).toBe(10);
    expect(loaded.componentInstance.optionalexp!.pickChoices.last.snapshot()[0]).toEqual(partial[0]);
    expect(loaded.componentInstance.tourSkillPicksSatisfied).toBe(false);
    expect(loaded.componentInstance.isComplete).toBe(false);
    first.componentInstance.changeTourSkillCount(1);
    await settle(first);
    await checkTourSkillChanges(first);
    first.componentRef.setInput('priorTags', ['field:clan-cavalry']);
    await settle(first);
    first.componentInstance.optionalexp!.pickChoices.last.restore([{ option: 'skill:artillery' }], () => { });
    const one = first.componentInstance.snapshot();
    const loadedOne = await make();
    loadedOne.componentInstance.restore(one, () => { });
    await settle(loadedOne);
    expect(loadedOne.componentInstance.effectiveTourSkillCount).toBe(1);
    expect(loadedOne.componentInstance.tourSkillPicksSatisfied).toBe(true);
    first.componentInstance.changeTourSkillCount(0);
    await settle(first);
    expect(first.componentInstance.optionExperience.some(entry => 'Pick' in entry && entry.Quantity === 25)).toBe(false);
    const saved = first.componentInstance.snapshot();
    expect(saved.tourSkillCount).toBe(0);
    const restored = await make();
    restored.componentInstance.restore(saved, () => { });
    await settle(restored);
    expect(restored.componentInstance.effectiveTourSkillCount).toBe(0);
    expect(restored.componentInstance.snapshot().tourSkillCount).toBe(0);
    const { tourSkillCount: _, ...legacy } = saved;
    const old = await make();
    old.componentInstance.restore(legacy, () => { });
    await settle(old);
    expect(old.componentInstance.effectiveTourSkillCount).toBe(10);
  });
});

describe('naval and Trueborn training', () => {
  it('restores naval schooling and adds two years only to the naval branch', async () => {
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(bundledRules)] });
    const rules = TestBed.inject(RulesService);
    const primary = rules.affiliations(rules.year(3076)!).find(a => a.Id === 'affiliation:homeworld-clan')!;
    const subaffiliation = primary.Subaffiliations.find(s => s.Label === 'Steel Viper')!;
    const make = async () => {
      const view = TestBed.createComponent(ModuleStageComponent);
      view.componentRef.setInput('stage', 2);
      view.componentRef.setInput('startingYear', new BehaviorSubject(rules.year(3076)));
      view.componentRef.setInput('birthYear', rules.year(3066));
      view.componentRef.setInput('campaignYear', 3083);
      view.componentRef.setInput('affiliation', new Affiliation(primary, subaffiliation));
      await settle(view);
      return view;
    };
    const view = await make();
    await chooseText(view, '#bkg2', 'Trueborn Sibko');
    await chooseText(view, '#bkgopt2', 'Aerospace');
    expect(view.componentInstance.changeYear).toBe(3081);
    await chooseText(view, '#bkgopt2', 'Aerospace + Pilot/JumpShip (+2 years)');
    const restored = await make();
    restored.componentInstance.restore(view.componentInstance.snapshot(), message => { throw new Error(message); });
    await settle(restored);
    expect(restored.componentInstance.changeYear).toBe(3083);
    expect(restored.componentInstance.experience).toContainEqual(expect.objectContaining({ Stat: 'skill:administration', Quantity: 20 }));
    restored.componentRef.setInput('campaignYear', 3082);
    await settle(restored);
    expect(restored.componentInstance.selectionEndsTooLate).toBe(true);
  });

  it.each([['invading-clan', 3052, 5], ['homeworld-clan', 3076, 5], ['invading-clan', 3076, 6]] as const)(
    'applies the Trueborn Steel Viper year reduction for %s in %i', async (parent, year, duration) => {
      TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(bundledRules)] });
      const rules = TestBed.inject(RulesService);
      const primary = rules.affiliations(rules.year(year)!).find(a => a.Id === `affiliation:${parent}`)!;
      const subaffiliation = primary.Subaffiliations.find(s => s.Label === (duration === 5 ? 'Steel Viper' : 'Ghost Bear'))!;
      const view = TestBed.createComponent(ModuleStageComponent);
      view.componentRef.setInput('stage', 2);
      view.componentRef.setInput('startingYear', new BehaviorSubject(rules.year(year)));
      view.componentRef.setInput('birthYear', rules.year(year - 10));
      view.componentRef.setInput('campaignYear', year + duration);
      view.componentRef.setInput('affiliation', new Affiliation(primary, subaffiliation));
      await settle(view);
      const stage = view.componentInstance;
      expect(stage.moduleEndsTooLate(stage.modules.find(m => m.Id === 'module-2:trueborn-sibko')!)).toBe(false);
      await chooseText(view, '#bkg2', 'Trueborn Sibko');
      expect(stage.stageCompletionAge).toBe(10 + duration);
      stage.restore(stage.snapshot(), message => { throw new Error(message); });
      expect(stage.changeYear).toBe(year + duration);
      view.componentRef.setInput('campaignYear', year + duration - 1);
      await settle(view);
      expect(stage.selectionEndsTooLate).toBe(true);
    });
});

describe('Sibko follow-up Tours', () => {
  // Core pp. 67–68: only Freeborn mandates Clan affiliation for the next Stage 4.
  it.each(['freeborn', 'trueborn'] as const)('restores the Clan Tour immediately after %s Sibko', async kind => {
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(bundledRules)] });
    const rules = TestBed.inject(RulesService);
    const sibko = rules.modules(rules.year(3066)!, 2).find(m => m.Id === `module-2:${kind}-sibko`)!;
    expect(sibko.NextStage).toBe(4);
    const view = TestBed.createComponent(ModuleStageComponent);
    view.componentRef.setInput('stage', sibko.NextStage);
    view.componentRef.setInput('startingYear', new BehaviorSubject(rules.year(3076)));
    view.componentRef.setInput('birthYear', rules.year(3056));
    view.componentRef.setInput('campaignYear', 3079);
    view.componentRef.setInput('priorTags', ['location:inner-sphere', 'location:clan', sibko.Id, 'field:clan-elemental']);
    view.componentRef.setInput('previousTags', [sibko.Id, 'field:clan-elemental']);
    await settle(view);
    await chooseText(view, '#bkg4', 'Tour of Duty');
    const stage = view.componentInstance;
    expect(stage.currentOptions.some(o => o.Id === 'inner-sphere-tour')).toBe(kind === 'trueborn');
    await chooseText(view, '#bkgopt4', 'Clan Tour');
    const saved = stage.snapshot();
    const issues: string[] = [];
    stage.restore(saved, issue => issues.push(issue));
    expect(issues).toEqual([]);
    expect(stage.optionExperience).toContainEqual({ Stat: 'trait:bloodname', Quantity: 50 });
    view.componentRef.setInput('previousTags', ['module-4:civilian-job']);
    await settle(view);
    await chooseText(view, '#bkgopt4', 'Inner Sphere Tour');
    const laterTour = stage.snapshot();
    view.componentRef.setInput('previousTags', [sibko.Id, 'field:clan-elemental']);
    await settle(view);
    stage.restore(laterTour, issue => issues.push(issue));
    expect(issues).toEqual(kind === 'freeborn' ? [`the option 'inner-sphere-tour' isn't offered`] : []);
    expect(stage.currentOptionId === 'inner-sphere-tour').toBe(kind === 'trueborn');
  });
});

describe('review and Washout', () => {
  it('requires review for an unclassified first Freeborn follow-up but only offers the Clan tour', async () => {
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(bundledRules)] });
    const rules = TestBed.inject(RulesService);
    const view = TestBed.createComponent(ModuleStageComponent);
    view.componentRef.setInput('stage', 4);
    view.componentRef.setInput('startingYear', new BehaviorSubject(rules.year(3076)));
    view.componentRef.setInput('birthYear', rules.year(3050));
    view.componentRef.setInput('campaignYear', 3090);
    view.componentRef.setInput('priorTags', ['location:inner-sphere', 'location:clan', 'module-2:freeborn-sibko', 'field:clan-cavalry']);
    view.componentRef.setInput('previousTags', ['module-2:freeborn-sibko']);
    await settle(view);
    await chooseText(view, '#bkg4', 'Civilian Job');
    const stage = view.componentInstance;
    const confirm = () => view.nativeElement.querySelector('input.clan-service') as HTMLInputElement;
    expect(confirm()).toBeTruthy();
    confirm().click();
    const saved = stage.snapshot();
    await chooseText(view, '#bkg4', 'Tour of Duty');
    expect(stage.currentOptions.map(o => o.Id)).toEqual(['clan-tour']);
    await chooseText(view, '#bkg4', 'Civilian Job');
    expect(confirm().checked).toBe(false);
    stage.restore(saved, message => { throw new Error(message); });
    await settle(view);
    expect(confirm().checked).toBe(true);
    view.componentRef.setInput('previousTags', ['module-4:civilian-job']);
    await settle(view);
    expect(confirm()).toBeNull();
    view.componentRef.setInput('priorTags', ['location:inner-sphere', 'module-2:freeborn-sibko']);
    await settle(view);
    expect(stage.modules.some(m => m.Id === 'module-4:guerilla-insurgent')).toBe(true);
    view.componentRef.setInput('previousTags', ['module-2:freeborn-sibko']);
    await settle(view);
    expect(stage.modules.some(m => m.Id === 'module-4:guerilla-insurgent')).toBe(false);
  });

  it('offers Washout only immediately after Sibko, including on restore', async () => {
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(bundledRules)] });
    const rules = TestBed.inject(RulesService);
    const primary = rules.affiliations(rules.year(3076)!).find(a => a.Id === 'affiliation:invading-clan')!;
    const subaffiliation = primary.Subaffiliations.find(s => s.Id === 'subaffiliation:clan-hells-horses')!;
    const fixture = TestBed.createComponent(ModuleStageComponent);
    fixture.componentRef.setInput('stage', 4);
    fixture.componentRef.setInput('startingYear', new BehaviorSubject(rules.year(3076)));
    fixture.componentRef.setInput('birthYear', rules.year(3058));
    fixture.componentRef.setInput('campaignYear', 3100);
    fixture.componentRef.setInput('affiliation', new Affiliation(primary, subaffiliation));
    fixture.componentRef.setInput('priorTags', ['module-2:freeborn-sibko']);
    for (const previous of [['module-2:freeborn-sibko'], ['module-2:trueborn-sibko']]) {
      fixture.componentRef.setInput('previousTags', previous);
      await settle(fixture);
      expect(fixture.componentInstance.modules.some(m => m.Id === 'module-4:clan-warrior-washout')).toBe(true);
    }
    const stage = fixture.componentInstance;
    const branch = [{ Stat: 'skill:artillery' }, { Stat: 'skill:sensor-operations' }] as const;
    const tags = ['module-2:freeborn-sibko', 'field:clan-basic-training', 'field:clan-cavalry'];
    fixture.componentRef.setInput('previousTags', tags);
    fixture.componentRef.setInput('priorTags', tags);
    fixture.componentRef.setInput('careerFieldIds', tags.slice(1));
    fixture.componentRef.setInput('careerFieldSkills', [[{ Stat: 'skill:martial-arts' }], branch]);
    await settle(fixture);
    await chooseText(fixture, '#bkg4', 'Clan Warrior Washout');
    const picker = () => stage.exp!.pickChoices.last;
    expect(picker().pickers.first.options).toEqual(branch);
    const report = (message: string) => { throw new Error(message); };
    picker().restore(branch.map(skill => ({ option: skill.Stat })), report);
    const saved = stage.snapshot();
    stage.restore(saved, report);
    expect(picker().experience).toEqual(branch.map(skill => ({ ...skill, Quantity: -30 })));
    expect(stage.clanWarriorPicksSatisfied).toBe(true);
    expect(fixture.componentInstance.currentModuleId).toBe(saved.module);
    for (const previous of [['module-4:other'], ['stage:3']]) {
      fixture.componentRef.setInput('previousTags', previous);
      await settle(fixture);
      expect(fixture.componentInstance.modules.some(m => m.Id === saved.module)).toBe(false);
      const reports: string[] = [];
      fixture.componentInstance.restore(saved, message => reports.push(message));
      expect(reports.join()).toContain("isn't offered");
    }
  });
});

describe('Freeborn training', () => {
  // ER:3062 p. 153 restricts the occupation zone to Freeborn childhood only.
  it.each([1, 2, 4])('limits Ghost Bear Occupation Zone training in Stage %i', async stage => {
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(bundledRules)] });
    const rules = TestBed.inject(RulesService);
    const primary = rules.affiliations(rules.year(3053)!).find(a => a.Id === 'affiliation:free-rasalhague')!;
    const zone = primary.Subaffiliations.find(s => s.Label === 'Ghost Bear Occupation Zone')!;
    const view = TestBed.createComponent(ModuleStageComponent);
    view.componentRef.setInput('stage', stage);
    view.componentRef.setInput('startingYear', new BehaviorSubject(rules.year(3062)));
    view.componentRef.setInput('birthYear', rules.year(3053));
    view.componentRef.setInput('campaignYear', 3078);
    view.componentRef.setInput('affiliation', new Affiliation(primary, zone));
    await settle(view);
    expect(view.componentInstance.context.tags.includes('location:clan')).toBe(stage <= 2);
    const ids = view.componentInstance.modules.map(m => m.Id);
    if (stage === 1) expect(ids).not.toContain('module-1:trueborn-creche');
    if (stage === 2) {
      expect(ids).toContain('module-2:freeborn-sibko');
      expect(ids).not.toContain('module-2:trueborn-sibko');
    }
  });

  it.each([...[3085, 3145].flatMap(year => [
    { year, parent: 'affiliation:raven-alliance', origin: 'subaffiliation:outworlds-native' },
    { year, parent: 'affiliation:ghost-bear-dominion', origin: 'subaffiliation:rasalhague-native' }
  ]), { year: 3135, parent: 'affiliation:minor-periphery', origin: 'subaffiliation:chainelane-isles' }])(
    'offers only the Freeborn military path to $origin in $year', async ({ year, parent, origin }) => {
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(bundledRules)] });
    const rules = TestBed.inject(RulesService);
    const primary = rules.affiliations(rules.year(year)!).find(a => a.Id === parent)!;
    const subaffiliation = primary.Subaffiliations.find(s => s.Id === origin)!;
    const view = TestBed.createComponent(ModuleStageComponent);
    view.componentRef.setInput('stage', 2);
    view.componentRef.setInput('startingYear', new BehaviorSubject(rules.year(year)));
    view.componentRef.setInput('birthYear', rules.year(year - 10));
    view.componentRef.setInput('campaignYear', year + 10);
    const warrior = subaffiliation.Overlays?.find(o => o.Id === 'caste:warrior-other');
    view.componentRef.setInput('affiliation', new Affiliation(primary, subaffiliation, warrior));
    await settle(view);
    const ids = view.componentInstance.modules.map(m => m.Id);
    expect(ids).toContain('module-2:freeborn-sibko');
    expect(ids).not.toContain('module-2:trueborn-sibko');
    expect(ids).not.toContain('module-2:military-school');
    expect(ids.includes('module-2:high-school')).toBe(year === 3145 && origin === 'subaffiliation:outworlds-native');
    await chooseText(view, '#bkg2', 'Freeborn Sibko');
    await chooseText(view, '#bkgopt2', 'Cavalry');
    const { reqs, context } = view.componentInstance;
    expect(reqs.map(req => evaluate(req, context))).not.toContain(false);
  });

  it.each([
    ['invading-clan', 'clan-hells-horses', 3076],
    ['raven-alliance', 'snow-raven-clansman', 3081]
  ] as const)('restores the five fixed ProtoMech Pilot Training skills for %s', async (parent, clan, birth) => {
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(bundledRules)] });
    const rules = TestBed.inject(RulesService);
    const primary = rules.affiliations(rules.year(birth)!).find(a => a.Id === `affiliation:${parent}`)!;
    const subaffiliation = primary.Subaffiliations.find(s => s.Id === `subaffiliation:${clan}`)!;
    const overlay = subaffiliation.Overlays!.find(o => o.Id === 'caste:aerospace')!;
    const make = async () => {
      const fixture = TestBed.createComponent(ModuleStageComponent);
      fixture.componentRef.setInput('stage', 4);
      fixture.componentRef.setInput('startingYear', new BehaviorSubject(rules.year(birth + 19)));
      fixture.componentRef.setInput('birthYear', rules.year(birth));
      fixture.componentRef.setInput('campaignYear', birth + 24);
      fixture.componentRef.setInput('affiliation', new Affiliation(primary, subaffiliation, overlay));
      await settle(fixture);
      return fixture;
    };
    const first = await make();
    await chooseText(first, '#bkg4', 'ProtoMech Pilot Training');
    const saved = first.componentInstance.snapshot();
    expect(saved.experience.picks).toEqual([]);
    const restored = await make();
    restored.componentInstance.restore(saved, message => { throw new Error(message); });
    await settle(restored);
    expect(restored.componentInstance.trainingProblem).toBeUndefined();
    expect(restored.componentInstance.experience.filter(a => a.Quantity === 25)).toEqual([
      { Stat: 'skill:gunnery', Params: { subskill: 'protomech' }, Quantity: 25 },
      { Stat: 'skill:navigation', Params: { subskill: 'ground' }, Quantity: 25 },
      { Stat: 'skill:piloting', Params: { subskill: 'protomech' }, Quantity: 25 },
      { Stat: 'skill:sensor-operations', Quantity: 25 },
      { Stat: 'skill:tactics', Params: { subskill: 'land' }, Quantity: 25 }
    ]);
  });
});

describe('Sibko and ProtoMech options', () => {
  it('keeps legacy Sibko allocations on restore and marks new saves as separate rebates', async () => {
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(bundledRules)] });
    const rules = TestBed.inject(RulesService);
    const primary = rules.affiliations(rules.year(3090)!).find(a => a.Id === 'affiliation:invading-clan')!;
    const subaffiliation = primary.Subaffiliations.find(s => s.Id === 'subaffiliation:clan-hells-horses')!;
    const make = async () => {
      const fixture = TestBed.createComponent(ModuleStageComponent);
      fixture.componentRef.setInput('stage', 2);
      fixture.componentRef.setInput('startingYear', new BehaviorSubject(rules.year(3090)));
      fixture.componentRef.setInput('birthYear', rules.year(3070));
      fixture.componentRef.setInput('campaignYear', 3100);
      fixture.componentRef.setInput('affiliation', new Affiliation(primary, subaffiliation));
      await settle(fixture);
      return fixture;
    };
    const first = await make();
    await chooseText(first, '#bkg2', 'Freeborn Sibko');
    await chooseText(first, '#bkgopt2', 'Cavalry');
    const fresh = first.componentInstance.snapshot();
    expect(fresh.separateFieldRebate).toBe(true);
    expect(first.componentInstance.optionExperience.find(e => 'Set' in e)?.Quantity).toBe(200);
    const { separateFieldRebate: _, ...legacy } = fresh;
    const restored = await make();
    restored.componentInstance.restore(legacy, () => { });
    expect(restored.componentInstance.optionExperience.find(e => 'Set' in e)?.Quantity).toBe(286);
    expect(restored.componentInstance.fieldRebate).toBe(0);
    expect(restored.componentInstance.snapshot().separateFieldRebate).toBe(false);
  });

  it.each([3060, 3075, 3076])('checks the granted ProtoMech Field prerequisite in %i', async year => {
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(bundledRules)] });
    const rules = TestBed.inject(RulesService);
    const fixture = TestBed.createComponent(ModuleStageComponent);
    fixture.componentRef.setInput('stage', 2);
    fixture.componentRef.setInput('startingYear', new BehaviorSubject(rules.year(year)));
    fixture.componentRef.setInput('birthYear', rules.year(year - 10));
    fixture.componentRef.setInput('campaignYear', 3090);
    fixture.componentRef.setInput('priorTags', ['location:clan']);
    await settle(fixture);
    await chooseText(fixture, '#bkg2', 'Trueborn Sibko');
    await chooseText(fixture, '#bkgopt2', 'ProtoMech');
    expect(fixture.componentInstance.reqs).toContainEqual({
      And: expect.arrayContaining([
        { Stat: 'trait:implant', Params: { subtype: 'ei-neural' }, Present: true }
      ])
    });
  });

  it('updates offered options when campaign year changes without changing the module year', async () => {
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(bundledRules)] });
    const rules = TestBed.inject(RulesService);
    const primary = rules.affiliations(rules.year(3090)!, { birthYear: 3070, campaignYear: 3101 }).find(a => a.Id === 'affiliation:draconis-combine')!;
    const subaffiliation = primary.Subaffiliations.find(s => s.Id === 'subaffiliation:nova-cat-district')!;
    const fixture = TestBed.createComponent(ModuleStageComponent);
    fixture.componentRef.setInput('stage', 2);
    fixture.componentRef.setInput('startingYear', new BehaviorSubject(rules.year(3090)));
    fixture.componentRef.setInput('birthYear', rules.year(3070));
    fixture.componentRef.setInput('campaignYear', 3100);
    fixture.componentRef.setInput('affiliation', new Affiliation(primary, subaffiliation));
    await settle(fixture);
    await chooseText(fixture, '#bkg2', 'Trueborn Sibko');
    expect(fixture.componentInstance.currentOptions.some(o => o.Id === 'protomech')).toBe(true);
    await chooseText(fixture, '#bkgopt2', 'ProtoMech');
    fixture.componentRef.setInput('campaignYear', 3101);
    await settle(fixture);
    expect(fixture.componentInstance.currentOptions.some(o => o.Id === 'protomech')).toBe(false);
    expect(fixture.componentInstance.currentOption).toBeUndefined();
    expect(fixture.componentInstance.isComplete).toBe(false);
  });
});
