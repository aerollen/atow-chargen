import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../../app.module';
import { StatRef } from '../../rules-engine/catalog';
import { AwardChange } from '../../rules-engine/experience';
import { provideTestRules } from '../../rules-engine/testing/fixtures';
import { all, choose, chooseText, one, optionTexts, type } from '../../testing/dom';
import { StatChoiceComponent } from './stat-choice.component';
import { bundledRules } from '../../rules-engine/rules-files';

let fixture: ComponentFixture<StatChoiceComponent>;

let component: StatChoiceComponent;

let changes: AwardChange[];

const create = (ref: StatRef, quantity = 20) => {
  fixture = TestBed.createComponent(StatChoiceComponent);
  component = fixture.componentInstance;
  fixture.componentRef.setInput('ref', ref);
  fixture.componentRef.setInput('quantity', quantity);
  changes = [];
  component.choice.subscribe(change => changes.push(change));
  fixture.detectChanges();
};

const setup = () => TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules()] });

describe('parameter choices', () => {
  beforeEach(setup);

  it('is complete at once when nothing is left to choose', async () => {
    create({ Stat: 'skill:craft', Params: { subskill: 'wood' } });
    expect(all(fixture, 'select, input').length).toBe(0);
    expect(component.experience).toEqual({ Stat: 'skill:craft', Params: { subskill: 'wood' }, Quantity: 20 });
  });

  it('offers the values of a parameter with options and reports each change', async () => {
    create({ Stat: 'skill:craft' });
    const select = one<HTMLSelectElement>(fixture, 'select#subskill');
    expect(optionTexts(select)).toEqual(['Wood', 'Metal']);
    expect(component.isComplete).toBe(false);

    await choose(fixture, select, 1);
    const wood = { Stat: 'skill:craft', Params: { subskill: 'wood' }, Quantity: 20 };
    expect(component.experience).toEqual(wood);
    await choose(fixture, select, 2);
    expect(changes).toEqual([
      { add: [wood], remove: [] },
      { add: [{ ...wood, Params: { subskill: 'metal' } }], remove: [{ ...wood, Quantity: -20 }] }
    ]);
  });

  it('offers every stat of a kind for a reference parameter', async () => {
    create({ Stat: 'trait:knack' });
    expect(optionTexts(one(fixture, 'select'))).toEqual(['Craft', 'Lore', 'Running', 'Language']);
  });

  it('limits an open parameter to listed choices and rejects an obsolete restored value', async () => {
    create({ Stat: 'skill:lore', Params: { subskill: { Choose: ['German', 'Swedish'] } } });
    expect(optionTexts(one(fixture, 'select#subskill'))).toEqual(['German', 'Swedish']);
    const reports: string[] = [];
    component.restore({ subskill: 'French' }, message => reports.push(message));
    expect(reports).toHaveLength(1);
    expect(component.isComplete).toBe(false);
    await choose(fixture, 'select#subskill', 2);
    expect(component.experience).toEqual({ Stat: 'skill:lore', Params: { subskill: 'Swedish' }, Quantity: 20 });
  });

  it('takes free text, put into the template', async () => {
    create({ Stat: 'trait:vow', Params: { trigger: { Choose: 'Oath to {}' } } }, 100);
    const input = one<HTMLInputElement>(fixture, 'input#trigger');
    expect(input.placeholder).toBe('Oath to …');
    await type(fixture, input, '  the crown ');
    expect(component.experience).toEqual({ Stat: 'trait:vow', Params: { trigger: 'Oath to the crown' }, Quantity: 100 });
    await type(fixture, input, '');
    expect(component.experience).toBeUndefined();
    expect(changes.at(-1)).toEqual({ add: [], remove: [{ Stat: 'trait:vow', Params: { trigger: 'Oath to the crown' }, Quantity: -100 }] });
  });
});

describe('saved selections', () => {
  beforeEach(setup);

  it('rejects saved values that do not match the required template', () => {
    create({ Stat: 'trait:vow', Params: { trigger: { Choose: 'Oath to {}' } } }, 100);
    const reports: string[] = [];
    component.restore({ trigger: 'anything' }, message => reports.push(message));
    expect(reports).toHaveLength(1);
    expect(component.isComplete).toBe(false);
    component.restore({ trigger: 'Oath to the crown' }, () => {});
    expect(component.isComplete).toBe(true);
  });

  it('keeps what was chosen while the stat stays the same, and starts over for another', async () => {
    create({ Stat: 'skill:craft' });
    await choose(fixture, 'select', 1);
    fixture.componentRef.setInput('ref', { Stat: 'skill:craft' });
    fixture.detectChanges();
    expect(component.isComplete).toBe(true);
    fixture.componentRef.setInput('ref', { Stat: 'skill:lore' });
    fixture.detectChanges();
    expect(component.isComplete).toBe(false);
    expect(one(fixture, 'input#subskill')).toBeTruthy();
  });

  it('tells apart the inputs of several picks', async () => {
    create({ Stat: 'skill:lore' });
    fixture.componentRef.setInput('assignedIndex', 2);
    fixture.detectChanges();
    expect(one(fixture, 'input#subskill-2')).toBeTruthy();
  });
});

describe('Natural Aptitude skill selection', () => {
  it('requires a matching subskill when needed and clears it on a skill change', async () => {
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(bundledRules)] });
    const fixture = TestBed.createComponent(StatChoiceComponent);
    fixture.componentRef.setInput('ref', { Stat: 'trait:natural-aptitude', Params: { skill: { Choose: true } } });
    fixture.componentRef.setInput('quantity', 150);
    fixture.detectChanges();
    await chooseText(fixture, 'select#skill', 'Technician');
    expect(fixture.componentInstance.isComplete).toBe(false);
    await chooseText(fixture, 'select#subskill', 'Mechanical');
    expect(fixture.componentInstance.experience?.Params).toEqual({ skill: 'skill:technician', subskill: 'mechanical' });
    const saved = fixture.componentInstance.snapshot();
    const other = TestBed.createComponent(StatChoiceComponent);
    other.componentRef.setInput('ref', { Stat: 'trait:natural-aptitude', Params: { skill: { Choose: true } } });
    other.componentRef.setInput('quantity', 150);
    other.detectChanges();
    other.componentInstance.restore(saved, () => {});
    expect(other.componentInstance.experience).toEqual(fixture.componentInstance.experience);
    await chooseText(fixture, 'select#skill', 'Computers');
    expect(fixture.componentInstance.experience?.Params).toEqual({ skill: 'skill:computers' });
    await chooseText(fixture, 'select#skill', 'Gunnery');
    expect(fixture.componentInstance.isComplete).toBe(false);
  });

  it('rejects excluded values on free-text choices and restore', async () => {
    create({ Stat: 'skill:language', Params: { subskill: { Choose: true, Exclude: ['English'] } } }, 25);
    await type(fixture, 'input', 'English');
    expect(fixture.componentInstance.isComplete).toBe(false);
    await type(fixture, 'input', 'Spanish');
    expect(fixture.componentInstance.isComplete).toBe(true);
    expect(fixture.componentInstance.experience?.Params).toEqual({ subskill: 'Spanish' });

    const problems: string[] = [];
    const other = TestBed.createComponent(StatChoiceComponent);
    other.componentRef.setInput('ref', { Stat: 'skill:language', Params: { subskill: { Choose: true, Exclude: ['English'] } } });
    other.componentRef.setInput('quantity', 25);
    other.detectChanges();
    other.componentInstance.restore({ subskill: 'English' }, message => problems.push(message));
    expect(other.componentInstance.isComplete).toBe(false);
    expect(problems).toEqual([`'English' is no longer offered for Sub-skill`]);
  });
});
