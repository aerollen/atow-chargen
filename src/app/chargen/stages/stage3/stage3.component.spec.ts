import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../../../app.module';
import { provideTestRules, testRules, year } from '../../../rules-engine/testing/fixtures';
import { TagId } from '../../../rules-engine/tags/tags';
import { all, chooseText, one, optionTexts, settle } from '../../../testing/dom';
import { RngService } from '../../../utils/rng.service';
import { schoolCanStart, Stage3Component } from './stage3.component';
import { bundledRules } from '../../../rules-engine/rules-files';
import { RulesService } from '../../../rules-engine/rules.service';
import { evaluate } from '../../../rules-engine/evaluate';

it.each([3080, 3081, 3082])('checks Outworlds military training at campaign year %i', async campaign => {
  TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(bundledRules)] });
  const rules = TestBed.inject(RulesService);
  const primary = rules.affiliations(rules.year(3075)!).find(a => a.Id === 'affiliation:raven-alliance')!;
  const subaffiliation = primary.Subaffiliations.find(s => s.Id === 'subaffiliation:outworlds-native')!;
  const fixture = TestBed.createComponent(Stage3Component);
  fixture.componentRef.setInput('startingYear', new BehaviorSubject(rules.year(3076)));
  fixture.componentRef.setInput('campaignYear', rules.year(campaign));
  fixture.componentRef.setInput('birthYear', rules.year(3050));
  fixture.componentRef.setInput('affiliation', { primary, subaffiliation });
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
    fixture.componentRef.setInput('affiliation', { primary });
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

describe('Stage3Component', () => {
  let fixture: ComponentFixture<Stage3Component>;
  let component: Stage3Component;

  const [north] = testRules().affiliations(year(100));

  const create = async (priorTags: TagId[] = [], ending = 200) => {
    fixture = TestBed.createComponent(Stage3Component);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('startingYear', new BehaviorSubject(100));
    fixture.componentRef.setInput('campaignYear', year(ending));
    fixture.componentRef.setInput('affiliation', { primary: north });
    fixture.componentRef.setInput('priorTags', priorTags);
    fixture.componentRef.setInput('birthYear', 82);
    await settle(fixture);
  };

  it('uses the shared campaign year input and responds to changes', async () => {
    await create([], 103);
    expect(component.context.years?.campaign).toBe(103);
    await chooseText(fixture, '#bkg3', 'Academy');
    fixture.componentRef.setInput('campaignYear', year(101));
    await settle(fixture);
    expect(component.context.years?.campaign).toBe(101);
    expect(component.isComplete).toBe(false);
  });

  const button = (text: string) => all<HTMLButtonElement>(fixture, 'button').find(element => element.textContent?.trim() === text);

  beforeEach(() => {
    let die = 0;
    TestBed.configureTestingModule({
      imports: [AppModule],
      providers: [provideTestRules(), { provide: RngService, useValue: { Roll: () => (die++ % 2) + 3 } }]
    });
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
