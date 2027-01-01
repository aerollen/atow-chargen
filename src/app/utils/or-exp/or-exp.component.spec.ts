import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../../app.module';
import { StatRef } from '../../rules-engine/catalog';
import { AwardChange } from '../../rules-engine/experience';
import { provideTestRules } from '../../rules-engine/testing/fixtures';
import { all, choose, one, optionTexts } from '../../testing/dom';
import { OrExpComponent } from './or-exp.component';
import { bundledRules } from '../../rules-engine/rules-files';

let fixture: ComponentFixture<OrExpComponent>;

let component: OrExpComponent;

let changes: AwardChange[];

let picks: number[];

const create = (options: StatRef[], inputs: Record<string, unknown> = {}) => {
  fixture = TestBed.createComponent(OrExpComponent);
  component = fixture.componentInstance;
  fixture.componentRef.setInput('options', options);
  fixture.componentRef.setInput('quantity', 25);
  Object.entries(inputs).forEach(([name, value]) => fixture.componentRef.setInput(name, value));
  changes = [];
  picks = [];
  component.choice.subscribe(change => changes.push(change));
  component.picked.subscribe(index => picks.push(index));
  fixture.detectChanges();
};

const setup = () => TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules()] });

describe('selection and XP', () => {
  beforeEach(setup);

  it('automatically selects and displays a sole option as text', () => {
    create([{ Stat: 'attribute:might' }]);
    expect(fixture.nativeElement.querySelector('select[title="or"]')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Might');
    expect(component.experience).toEqual({ Stat: 'attribute:might', Quantity: 25 });
    expect(picks).toEqual([0]);
    expect(changes.at(-1)?.add).toEqual([component.experience]);
  });

  it('requires explicit reselection after a saved option disappears, even with one replacement', async () => {
    create([{ Stat: 'attribute:might' }]);
    component.restore({ option: 'attribute:wit' }, () => {});
    fixture.componentRef.setInput('quantity', 50);
    fixture.detectChanges();
    expect(component.experience).toBeUndefined();
    expect(component.snapshot()).toEqual({});
    expect(picks.at(-1)).toBe(-1);
    await choose(fixture, one(fixture, 'select'), 1);
    expect(component.experience).toEqual({ Stat: 'attribute:might', Quantity: 50 });
  });

  it('gives XP in the stat picked', async () => {
    create([{ Stat: 'attribute:might' }, { Stat: 'attribute:wit' }]);
    const select = one<HTMLSelectElement>(fixture, 'select[title="or"]');
    expect(optionTexts(select)).toEqual(['Might', 'Wit']);
    expect(component.isComplete).toBe(false);

    await choose(fixture, select, 2);
    expect(picks).toEqual([1]);
    expect(component.experience).toEqual({ Stat: 'attribute:wit', Quantity: 25 });
    await choose(fixture, select, 1);
    expect(changes).toEqual([
      { add: [{ Stat: 'attribute:wit', Quantity: 25 }], remove: [] },
      { add: [{ Stat: 'attribute:might', Quantity: 25 }], remove: [{ Stat: 'attribute:wit', Quantity: -25 }] }
    ]);
  });

  it('uses each option’s signed XP and restores the selected award', async () => {
    create([{ Stat: 'attribute:might', Quantity: 50 }, { Stat: 'attribute:wit', Quantity: -50 }] as any);
    await choose(fixture, 'select[title="or"]', 2);
    expect(component.experience).toEqual({ Stat: 'attribute:wit', Quantity: -50 });
    const saved = component.snapshot();
    create([{ Stat: 'attribute:might', Quantity: 50 }, { Stat: 'attribute:wit', Quantity: -50 }] as any);
    component.restore(saved, () => {});
    expect(component.experience).toEqual({ Stat: 'attribute:wit', Quantity: -50 });
    await choose(fixture, 'select[title="or"]', 1);
    expect(component.experience).toEqual({ Stat: 'attribute:might', Quantity: 50 });
  });
});

describe('restoration and parameters', () => {
  beforeEach(setup);

  it('reports and clears a legacy TODO language while retaining the new open choice', () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(bundledRules)] });
    create([{ Stat: 'skill:language', Params: { subskill: { Choose: true } } }]);
    const reports: string[] = [];
    component.restore({ option: 'skill:language{subskill=TODO}' }, issue => reports.push(issue));
    expect(component.needsDetail).toBe(true);
    expect(component.isComplete).toBe(false);
    expect(reports.join()).toContain('language');
  });

  it('preserves a selected option across reordering and invalidates it when removed', async () => {
    create([{ Stat: 'attribute:might' }, { Stat: 'attribute:wit' }]);
    await choose(fixture, 'select[title="or"]', 2);
    const saved = component.snapshot();
    fixture.componentRef.setInput('options', [{ Stat: 'attribute:wit' }, { Stat: 'attribute:might' }]);
    fixture.detectChanges();
    expect(component.experience).toEqual({ Stat: 'attribute:wit', Quantity: 25 });
    expect(component.snapshot()).toEqual(saved);
    fixture.componentRef.setInput('options', [{ Stat: 'attribute:might' }, { Stat: 'attribute:body' }]);
    fixture.detectChanges();
    expect(component.isComplete).toBe(false);
    expect(changes.at(-1)).toEqual({ add: [], remove: [{ Stat: 'attribute:wit', Quantity: -25 }] });
    const reports: string[] = [];
    component.restore(saved, report => reports.push(report));
    expect(reports).toHaveLength(1);
  });

  it('asks for the rest of a stat picked with parameters still open', async () => {
    create([{ Stat: 'attribute:might' }, { Stat: 'skill:craft' }]);
    await choose(fixture, 'select[title="or"]', 2);
    expect(component.needsDetail).toBe(true);
    expect(component.isComplete).toBe(false);
    await choose(fixture, 'app-stat-choice select', 2);
    expect(component.experience).toEqual({ Stat: 'skill:craft', Params: { subskill: 'metal' }, Quantity: 25 });
    expect(changes.at(-1)).toEqual({ add: [component.experience], remove: [] });
  });

  it('disables options and can show only what follows the stat name', async () => {
    create([{ Stat: 'skill:craft', Params: { subskill: 'wood' } }, { Stat: 'skill:craft', Params: { subskill: 'metal' } }],
      { disabledOptionIndexes: [0], showLabel: false });
    const options = all<HTMLOptionElement>(fixture, 'option:not([hidden])');
    expect(options.map(option => option.textContent?.trim())).toEqual(['Wood', 'Metal']);
    expect(options.map(option => option.disabled)).toEqual([true, false]);
  });

  it('shows a shared stat name once with parameter-only options', async () => {
    create([{ Stat: 'skill:craft', Params: { subskill: 'wood' } }, { Stat: 'skill:craft', Params: { subskill: 'metal' } }]);
    expect(one(fixture, '.river-exp-label > span').textContent).toBe('Craft/');
    expect(optionTexts(one<HTMLSelectElement>(fixture, 'select'))).toEqual(['Wood', 'Metal']);
    await choose(fixture, 'select', 2);
    expect(component.experience).toEqual({ Stat: 'skill:craft', Params: { subskill: 'metal' }, Quantity: 25 });
  });
});

describe('Natural Aptitude subtype restoration', () => {
  it('restores subtype choices and reports legacy choices that need a subtype', () => {
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(bundledRules)] });
    const make = () => {
      const fixture = TestBed.createComponent(OrExpComponent);
      fixture.componentRef.setInput('options', [{ Stat: 'trait:natural-aptitude', Params: { skill: 'skill:technician', subskill: { Choose: true } } }]);
      fixture.componentRef.setInput('quantity', 10);
      fixture.detectChanges();
      return fixture;
    };
    const first = make();
    first.componentInstance.restore({ option: 'trait:natural-aptitude{skill=skill:technician,subskill={"Choose":true}}', params: { subskill: 'mechanical' } }, () => {});
    expect(first.componentInstance.experience?.Params?.['subskill']).toBe('mechanical');
    const saved = first.componentInstance.snapshot();
    const second = make();
    second.componentInstance.restore(saved, () => {});
    expect(second.componentInstance.experience).toEqual(first.componentInstance.experience);
    const legacy = make();
    const problems: string[] = [];
    legacy.componentInstance.restore({ option: 'trait:natural-aptitude{skill=skill:technician}' }, message => problems.push(message));
    expect(problems.join()).toContain('needs a sub-skill');
    expect(legacy.componentInstance.isComplete).toBe(false);
  });
});

it('upgrades legacy Covert implant picks and restores both signed awards', () => {
  TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(bundledRules)] });
  const options = [{ Stat: 'trait:implant', Params: { subtype: 'prosthetic' }, Quantity: 50 },
    { Stat: 'trait:lost-limb', Quantity: -50 }];
  for (const award of options) {
    let saved = { option: award.Stat };
    for (let pass = 0; pass < 2; pass++) {
      const view = TestBed.createComponent(OrExpComponent);
      view.componentRef.setInput('options', options);
      view.componentRef.setInput('quantity', 0);
      view.detectChanges();
      view.componentInstance.restore(saved, message => { throw new Error(message); });
      expect(view.componentInstance.experience).toEqual(award);
      saved = { option: view.componentInstance.snapshot().option! };
    }
  }
});
