import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../../../app.module';
import { Award } from '../../../rules-engine/experience';
import { ModuleEntity, RulesFiles } from '../../../rules-engine/rules-data';
import { RulesService } from '../../../rules-engine/rules.service';
import { provideTestRules, testRules, testWorld, year } from '../../../rules-engine/testing/fixtures';
import { bundledRules } from '../../../rules-engine/rules-files';
import { TagId } from '../../../rules-engine/tags/tags';
import { all, chooseText, one, optionTexts, settle } from '../../../testing/dom';
import { RngService } from '../../../utils/rng.service';
import { Affiliation } from '../affiliation';
import { ModuleStageComponent, postgraduateSkillMinimum, civilianJobExperience, civilianJobFieldMatches } from './module-stage.component';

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

describe('ModuleStageComponent', () => {
  let fixture: ComponentFixture<ModuleStageComponent>;
  let component: ModuleStageComponent;
  let completions: Award[][];

  const [north, south] = testRules().affiliations(year(100));
  const northCoast: Affiliation = { primary: north, subaffiliation: north.Subaffiliations[0] };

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

  beforeEach(() => {
    let die = 0;
    TestBed.configureTestingModule({
      imports: [AppModule],
      providers: [provideTestRules(), { provide: RngService, useValue: { Roll: () => (die++ % 2) + 3 } }]
    });
  });

  it('offers the modules the character’s tags allow', async () => {
    await create(1);
    expect(optionTexts(one(fixture, '#bkg1'))).toEqual(['Farm', 'Manor', 'Harbour']);
    await create(1, { affiliation: { primary: south } });
    expect(optionTexts(one(fixture, '#bkg1'))).toEqual(['Farm']);
  });

  it('keeps explicit module field awards separate from other module skills', async () => {
    await create(4);
    const base = testRules().modules(year(100), 4)[0];
    const field = testRules().fields(year(100)).find(item => item.Id === 'field:woodwork')!;
    const awarded = field.Skills.map(skill => ({ ...skill, Quantity: 30 }));
    const module = { ...base, Tags: ['field:woodwork' as const], FieldAwards: [{ Field: 'field:woodwork' as const, Quantity: 30, InsertAt: 1, RulesYear: 100 }], Experience: [
      { Stat: 'attribute:might' as const, Quantity: 10 }, ...awarded, { Stat: 'skill:lore' as const, Quantity: 10 }
    ] };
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

    one<HTMLButtonElement>(fixture, '#toggleVisibilityStage1').click();
    await settle(fixture);
    expect(one(fixture, '.stage-timeline').closest('[hidden]')).not.toBeNull();

    fixture.componentRef.setInput('campaignYear', 105);
    await settle(fixture);
    expect(component.isComplete).toBe(false);
    expect(all(fixture, '#toggleVisibilityStage1')).toHaveLength(0);
    expect(one(fixture, '.stage-timeline').closest('[hidden]')).toBeNull();
  });

  it('offers a module from another stage when its condition holds, lasting until an age', async () => {
    await create(2, { birthYear: 94 });
    expect(optionTexts(one(fixture, '#bkg2'))).toEqual(['Schooling']);
    await create(2, { birthYear: 94, priorTags: ['module-1:manor', 'upbringing:privileged', 'stage:1'] });
    expect(optionTexts(one(fixture, '#bkg2'))).toEqual(['Schooling', 'Job']);
    await chooseText(fixture, '#bkg2', 'Job');
    expect(component.affYear).toBe(112);
  });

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
      await create(4, { affiliation: { primary: south } });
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

describe('ModuleStageComponent campaign restrictions', () => {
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
    fixture.componentRef.setInput('affiliation', { primary, subaffiliation });
    fixture.componentRef.setInput('priorTags', ['module-2:freeborn-sibko']);
    for (const previous of [['module-2:freeborn-sibko'], ['module-2:trueborn-sibko']]) {
      fixture.componentRef.setInput('previousTags', previous);
      await settle(fixture);
      expect(fixture.componentInstance.modules.some(m => m.Id === 'module-4:clan-warrior-washout')).toBe(true);
    }
    const saved = { ...fixture.componentInstance.snapshot(), module: 'module-4:clan-warrior-washout' as TagId };
    fixture.componentInstance.restore(saved, () => {});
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
      fixture.componentRef.setInput('affiliation', { primary, subaffiliation });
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
    restored.componentInstance.restore(legacy, () => {});
    expect(restored.componentInstance.optionExperience.find(e => 'Set' in e)?.Quantity).toBe(286);
    expect(restored.componentInstance.fieldRebate).toBe(0);
    expect(restored.componentInstance.snapshot().separateFieldRebate).toBe(false);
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
    fixture.componentRef.setInput('affiliation', { primary, subaffiliation });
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
