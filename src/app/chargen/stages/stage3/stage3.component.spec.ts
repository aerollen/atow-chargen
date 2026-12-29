import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../../../app.module';
import { Affiliation } from '../affiliation';
import { provideTestRules, testRules, year } from '../../../rules-engine/testing/fixtures';
import { TagId } from '../../../rules-engine/tags/tags';
import { all, chooseText, fillChoices, one, optionTexts, settle } from '../../../testing/dom';
import { RngService } from '../../../utils/rng.service';
import { schoolCanStart, Stage3Component } from './stage3.component';
import { bundledRules } from '../../../rules-engine/rules-files';
import { RulesService } from '../../../rules-engine/rules.service';
import { evaluate } from '../../../rules-engine/evaluate';

describe('Age of War Stage 3', () => {
  const rules = testRules(bundledRules);
  const military: TagId[] = ['field:mechwarrior', 'field:infantry-anti-mech'];
  const schools = (start: number, ...tags: TagId[]) => rules.schools(rules.year(start)!, tags);
  const fields = (start: number, ...tags: TagId[]) => schools(start, ...tags)
    .flatMap(school => school.Levels.flatMap(level => level.Fields.map(field => field.Id)));

  it.each([
    ['affiliation:terran', 2439],
    ['affiliation:lyran-commonwealth', 2459],
    ['affiliation:federated-suns', 2459],
    ['subaffiliation:rim-worlds-republic', 2465],
    ['affiliation:draconis-combine', 2468],
    ['affiliation:free-worlds-league', 2470],
    ['affiliation:capellan-confederation', 2472],
    ['subaffiliation:taurian-concordat', 2481]
  ] as const)('uses the provisional %s development year %i', (tag, from) => {
    for (const start of [from - 1, from, from + 1]) {
      const offered = fields(start, tag);
      for (const id of military) expect(offered.includes(id)).toBe(start >= from);
      expect(offered).toEqual(expect.arrayContaining(['field:pilot-industrialmech', 'field:technician-mech']));
    }
  });

  it('uses school entry, not birth, advanced training or campaign year, including on restore', async () => {
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(bundledRules)] });
    const start = new BehaviorSubject(rules.year(2472));
    const primary = rules.affiliations(rules.year(2456)!).find(a => a.Id === 'affiliation:capellan-confederation')!;
    const create = async () => {
      const fixture = TestBed.createComponent(Stage3Component);
      fixture.componentRef.setInput('startingYear', start);
      fixture.componentRef.setInput('campaignYear', rules.year(2480));
      fixture.componentRef.setInput('birthYear', rules.year(2456));
      fixture.componentRef.setInput('priorTags', ['affiliation:federated-suns']);
      fixture.componentRef.setInput('affiliation', new Affiliation(primary));
      await settle(fixture);
      return fixture;
    };
    const fixture = await create();
    const stage = fixture.componentInstance;
    await chooseText(fixture, '#bkg3', 'Military Academy');
    await chooseText(fixture, '#field-0', 'Basic Training');
    stage.addField('advanced');
    await settle(fixture);
    await chooseText(fixture, '#field-1', 'MechWarrior');
    const saved = stage.snapshot();
    const problems: string[] = [];
    const restored = (await create()).componentInstance;
    restored.restore(saved, issue => problems.push(issue));
    expect(problems).toEqual([]);
    expect(restored.grantedTags).toContain('field:mechwarrior');
    expect(restored.fieldExperience(restored.fieldSelections[1])).toContainEqual(
      expect.objectContaining({ Stat: 'skill:gunnery', Params: { subskill: 'mech' } }));
    start.next(rules.year(2471));
    await settle(fixture);
    expect(stage.grantedTags).not.toContain('field:mechwarrior');
    expect(stage.fieldExperience(stage.fieldSelections[1])).toEqual([]);
    expect(optionTexts(one(fixture, '#field-1'))).not.toContain('MechWarrior');
    (await create()).componentInstance.restore(saved, issue => problems.push(issue));
    expect(problems).toContain("the field 'field:mechwarrior' isn't offered");
  });

  it('limits the restrictions to the era and flags unknown development dates', () => {
    const outworlds = 'subaffiliation:outworlds-alliance';
    for (const start of [2399, 2400, 2438, 2439, 2570, 2571]) {
      const offered = fields(start, outworlds);
      expect(offered.includes('field:infantry-anti-mech')).toBe(start < 2400 || start > 2570);
      expect(offered.includes('field:mechwarrior')).toBe(start > 2570);
    }
    expect(fields(2438)).not.toContain('field:infantry-anti-mech');
    expect(fields(2439, 'affiliation:principality-of-rasalhague')).toEqual(expect.arrayContaining(military));
    expect(schools(2467, 'subaffiliation:magistracy-of-canopus')
      .find(s => s.Id === 'school:military-academy')?.trainingNote).toContain('review');
    expect(fields(2467, 'affiliation:draconis-combine', 'subaffiliation:rasalhague-district')).not.toContain('field:mechwarrior');
  });
});

it.each([3080, 3081, 3082])('checks Outworlds military training at campaign year %i', async campaign => {
  TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(bundledRules)] });
  const rules = TestBed.inject(RulesService);
  const primary = rules.affiliations(rules.year(3075)!).find(a => a.Id === 'affiliation:raven-alliance')!;
  const subaffiliation = primary.Subaffiliations.find(s => s.Id === 'subaffiliation:outworlds-native')!;
  const fixture = TestBed.createComponent(Stage3Component);
  fixture.componentRef.setInput('startingYear', new BehaviorSubject(rules.year(3076)));
  fixture.componentRef.setInput('campaignYear', rules.year(campaign));
  fixture.componentRef.setInput('birthYear', rules.year(3050));
  fixture.componentRef.setInput('affiliation', new Affiliation(primary, subaffiliation));
  await settle(fixture);
  const schools = fixture.componentInstance.schools;
  expect(schools.some(s => s.Id === 'school:military-academy')).toBe(campaign === 3080);
  expect(schools.some(s => s.Id === 'school:university')).toBe(true);
});

it('offers and restores Officer Training before a grade is chosen, retaining the final O1 requirement', async () => {
  TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(bundledRules)] });
  const rules = TestBed.inject(RulesService);
  const start = rules.year(3076)!;
  const primary = rules.affiliations(start).find(item => item.Id === 'affiliation:federated-suns')!;
  const create = async () => {
    const fixture = TestBed.createComponent(Stage3Component);
    fixture.componentRef.setInput('startingYear', new BehaviorSubject(start));
    fixture.componentRef.setInput('campaignYear', rules.year(3080));
    fixture.componentRef.setInput('birthYear', rules.year(3050));
    fixture.componentRef.setInput('affiliation', new Affiliation(primary));
    fixture.componentRef.setInput('priorTags', ['school:military-academy', 'field-level:basic', 'field-level:advanced', 'field:basic-training']);
    await settle(fixture);
    return fixture;
  };
  const fixture = await create();
  const stage = fixture.componentInstance;
  await chooseText(fixture, '#bkg3', 'Officer Candidate School');
  expect(schoolCanStart(stage.currentSchool!, stage.firstLevel, 1, stage.context, stage.bindings)).toBe(true);
  await chooseText(fixture, '#field-0', 'Officer Training');
  const restored = (await create()).componentInstance;
  const problems: string[] = [];
  restored.restore(stage.snapshot(), issue => problems.push(issue));
  expect(problems).toEqual([]);
  expect(restored.grantedTags).toContain('field:officer-training');
  const requirement = restored.fieldReq(restored.fieldSelections[0])!;
  for (const track of ['rank:officer', 'rank:enlisted'] as const) {
    expect(evaluate(requirement, { registry: rules.tags, known: 'all', tags: [track],
      stats: { catalog: rules.catalog, totals: () => [400] } })).toBe(track === 'rank:officer');
  }
});

let fixture: ComponentFixture<Stage3Component>;

let component: Stage3Component;

const [north] = testRules().affiliations(year(100));

const create = async (priorTags: TagId[] = [], ending = 200) => {
  fixture = TestBed.createComponent(Stage3Component);
  component = fixture.componentInstance;
  fixture.componentRef.setInput('startingYear', new BehaviorSubject(100));
  fixture.componentRef.setInput('campaignYear', year(ending));
  fixture.componentRef.setInput('affiliation', new Affiliation(north));
  fixture.componentRef.setInput('priorTags', priorTags);
  fixture.componentRef.setInput('birthYear', 82);
  await settle(fixture);
};

const button = (text: string) => all<HTMLButtonElement>(fixture, 'button').find(element => element.textContent?.trim() === text);

const setup = () => {
  let die = 0;
  TestBed.configureTestingModule({
    imports: [AppModule],
    providers: [provideTestRules(), { provide: RngService, useValue: { Roll: () => (die++ % 2) + 3 } }]
  });
};

describe('school and Field access', () => {
  beforeEach(setup);

  it('uses the shared campaign year input and responds to changes', async () => {
    await create([], 103);
    expect(component.context.years?.campaign).toBe(103);
    await chooseText(fixture, '#bkg3', 'Academy');
    fixture.componentRef.setInput('campaignYear', year(101));
    await settle(fixture);
    expect(component.context.years?.campaign).toBe(101);
    expect(component.isComplete).toBe(false);
  });

  it('starts with a field of the first level', async () => {
    await create();
    expect(optionTexts(one(fixture, '#bkg3'))).toEqual(['Academy']);
    await chooseText(fixture, '#bkg3', 'Academy');
    expect(component.fieldSelections).toEqual([{ level: 'basic' }]);
    expect(one(fixture, '#field-0').title).toBe('Basic Field 1');
    expect(optionTexts(one(fixture, '#field-0'))).toEqual(['Woodwork']);
  });

  it('gives the school’s and the field’s XP, and their tags', async () => {
    await create();
    await chooseText(fixture, '#bkg3', 'Academy');
    await chooseText(fixture, '#field-0', 'Woodwork');
    expect(component.affYear).toBe(102);
    expect(component.fieldSubtotal(component.fieldSelections[0])).toBe(60);
    expect(component.fieldRebate).toBe(12);
    expect(component.grantedTags).toEqual(['school:academy', 'field:woodwork', 'field-level:basic', 'stage:3']);
    one<HTMLInputElement>(fixture, '#accept').click();
    await settle(fixture);
    expect(component.isComplete).toBe(true);
    expect(component.experience).toEqual([
      { Stat: 'attribute:wit', Quantity: 40 },
      { Stat: 'skill:craft', Params: { subskill: 'wood' }, Quantity: 30 },
      { Stat: 'skill:running', Quantity: 30 }
    ]);
  });

  it('offers a field that builds on one chosen before it at the same school', async () => {
    await create();
    await chooseText(fixture, '#bkg3', 'Academy');
    expect(component.canOfferField('advanced')).toBe(false);
    await chooseText(fixture, '#field-0', 'Woodwork');
    button('Add Advanced Field')!.click();
    await settle(fixture);
    expect(optionTexts(one(fixture, '#field-1'))).toEqual(['Smithing']);
    await chooseText(fixture, '#field-1', 'Smithing');
    expect(component.fieldReq(component.fieldSelections[1])).toBeUndefined();
    expect(component.reqs).toEqual([]);
    expect(component.affYear).toBe(105);
    expect(component.grantedTags).toContain('field-level:advanced');
  });
});

describe('Field limits and restore', () => {
  beforeEach(setup);

  it('removes a field and any that needed its level', async () => {
    await create();
    await chooseText(fixture, '#bkg3', 'Academy');
    await chooseText(fixture, '#field-0', 'Woodwork');
    button('Add Advanced Field')!.click();
    await settle(fixture);
    component.removeField(component.fieldSelections[1]);
    await settle(fixture);
    expect(component.fieldSelections.map(selection => selection.level)).toEqual(['basic']);
  });

  it('adds no field that would end after the character’s starting year', async () => {
    await create([], 104);
    await chooseText(fixture, '#bkg3', 'Academy');
    await chooseText(fixture, '#field-0', 'Woodwork');
    expect(component.canOfferField('advanced')).toBe(true);
    expect(component.canAddField('advanced')).toBe(false);
    expect(button('Add Advanced Field')!.disabled).toBe(true);
  });

  it('marks schools whose first field would end too late', async () => {
    await create([], 101);
    const academy = [...one<HTMLSelectElement>(fixture, '#bkg3').options].find(option => option.textContent?.trim() === 'Academy');
    expect(academy?.disabled).toBe(true);
  });

  it('saves the school and its fields and restores them in order', async () => {
    await create();
    await chooseText(fixture, '#bkg3', 'Academy');
    await chooseText(fixture, '#field-0', 'Woodwork');
    button('Add Advanced Field')!.click();
    await settle(fixture);
    await chooseText(fixture, '#field-1', 'Smithing');
    one<HTMLInputElement>(fixture, '#accept').click();
    await settle(fixture);
    const saved = component.snapshot();
    const experience = component.experience;
    const school = component.currentSchool!;
    vi.spyOn(component, 'currentSchool', 'get').mockReturnValue({ ...school, Id: 'school:university' });
    const universitySkills = component.universityFieldSkills;
    expect(universitySkills.length).toBeGreaterThan(0);
    expect(universitySkills.every(award => award.Stat.startsWith('skill:'))).toBe(true);
    expect(saved).toMatchObject({ stage: 3, school: 'school:academy', fields: [
      { level: 'basic', field: 'field:woodwork' }, { level: 'advanced', field: 'field:smithing' }
    ] });

    await create();
    const problems: string[] = [];
    component.restore(saved, problem => problems.push(problem));
    await settle(fixture);
    expect(problems).toEqual([]);
    expect(component.snapshot()).toEqual(saved);
    expect(component.experience).toEqual(experience);
    const restoredSchool = component.currentSchool!;
    vi.spyOn(component, 'currentSchool', 'get').mockReturnValue({ ...restoredSchool, Id: 'school:university' });
    expect(component.universityFieldSkills).toEqual(universitySkills);
    expect(component.isComplete).toBe(true);
  });
});

describe('career Field sources', () => {
  it.each([
    ['Solaris Internship', 'Communications', 'field:communications'],
    ['Police Academy', 'Police Officer', 'field:police-officer']
  ] as const)('restores the Field granted by %s', async (school, label, id) => {
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(bundledRules)] });
    const rules = TestBed.inject(RulesService);
    const year = rules.year(3076)!;
    const view = TestBed.createComponent(Stage3Component);
    view.componentRef.setInput('startingYear', new BehaviorSubject(year));
    view.componentRef.setInput('campaignYear', rules.year(3100));
    view.componentRef.setInput('birthYear', rules.year(3050));
    view.componentRef.setInput('affiliation', new Affiliation(rules.affiliations(year).find(a => a.Id === 'affiliation:invading-clan')!));
    view.componentRef.setInput('priorTags', ['residence:solaris-vii']);
    await settle(view);
    await chooseText(view, '#bkg3', school);
    await chooseText(view, '#field-0', label);
    await fillChoices(view);
    const stage = view.componentInstance;
    const skills = stage.acquiredFieldSkills;
    stage.restore(stage.snapshot(), message => { throw new Error(message); });
    expect(stage.acquiredFieldIds).toEqual([id]);
    expect(stage.acquiredFieldSkills).toEqual(skills);
    if (id === 'field:communications') {
      expect(stage.internshipFieldSkills).toEqual(skills[0]);
      expect(stage.internshipFieldSkills).toHaveLength(6);
    } else {
      expect(skills[0].length).toBeGreaterThanOrEqual(4);
      expect(stage.internshipFieldSkills).toEqual([]);
    }
  });
});
