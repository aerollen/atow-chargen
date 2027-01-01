import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../../app.module';
import { StatOption } from '../../rules-engine/experience';
import { provideTestRules } from '../../rules-engine/testing/fixtures';
import { all, choose, type } from '../../testing/dom';
import { PickExpComponent } from './pick-exp.component';

let fixture: ComponentFixture<PickExpComponent>;

let component: PickExpComponent;

let completed: number;

const create = (count: number, options: StatOption[]) => {
  fixture = TestBed.createComponent(PickExpComponent);
  component = fixture.componentInstance;
  fixture.componentRef.setInput('count', count);
  fixture.componentRef.setInput('options', options);
  fixture.componentRef.setInput('quantity', 15);
  completed = 0;
  component.completed.subscribe(() => completed++);
  fixture.detectChanges();
};

const selects = () => all<HTMLSelectElement>(fixture, 'select[title="or"]');

const setup = () => TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules()] });

describe('Field and subskill choices', () => {
  beforeEach(setup);

  it('narrows later picks to one Field, preserving distinct subskills and clearing stale choices', () => {
    const wood = { Stat: 'skill:craft', Params: { subskill: 'wood' } };
    const metal = { Stat: 'skill:craft', Params: { subskill: 'metal' } };
    const wit = { Stat: 'attribute:wit' };
    const might = { Stat: 'attribute:might' };
    create(2, [{ Stat: 'skill:craft' }, { Stat: 'attribute:wit' }, { Stat: 'attribute:might' }]);
    fixture.componentRef.setInput('fieldGroups', [[wood, metal], [wit, might]]);
    fixture.detectChanges();
    const saved = ['wood', 'metal'].map(subskill => ({ option: 'skill:craft', params: { subskill } }));
    component.restore(saved, message => { throw new Error(message); });
    expect(component.pickers.last.options).toEqual([metal]);
    expect(component.snapshot()).toEqual(saved);
    fixture.componentRef.setInput('fieldGroups', [[wit, might]]);
    fixture.detectChanges();
    expect(component.experience).toEqual([]);
    expect(component.snapshot()).toEqual([{}, {}]);
    fixture.componentRef.setInput('fieldGroups', undefined);
    fixture.detectChanges();
    expect(component.disabledFor(1)).toEqual([]);
  });

  it('keeps an open subskill in its own pool and rejects a mixed restoration', () => {
    const craft = { Stat: 'skill:craft', Params: { subskill: { Choose: true as const } } };
    const wit = { Stat: 'attribute:wit' } as const;
    const might = { Stat: 'attribute:might' } as const;
    create(2, [{ Stat: 'skill:craft' }, wit, might]);
    fixture.componentRef.setInput('fieldGroups', [[craft, wit], [might]]);
    const reports: string[] = [];
    const wood = { option: 'skill:craft', params: { subskill: 'wood' } };
    component.restore([wood, { option: might.Stat }], issue => reports.push(issue));
    expect(reports).toEqual(["'attribute:might' is no longer offered"]);
    expect(component.snapshot()).toEqual([wood, {}]);
    expect(component.pickers.last.options).toEqual([craft, wit]);
  });
});

describe('distinct picks', () => {
  beforeEach(setup);

  it('asks once for each pick and gives XP in each stat picked', async () => {
    create(2, [{ Stat: 'attribute:might' }, { Stat: 'attribute:wit' }, { Stat: 'trait:fortune' }]);
    expect(selects().length).toBe(2);
    await choose(fixture, selects()[0], 1);
    expect(component.isComplete).toBe(false);
    await choose(fixture, selects()[1], 3);
    expect(component.isComplete).toBe(true);
    expect(completed).toBe(1);
    expect(component.experience).toEqual([{ Stat: 'attribute:might', Quantity: 15 }, { Stat: 'trait:fortune', Quantity: 15 }]);
  });

  it('lets a stat be picked only as often as it is listed', async () => {
    create(2, [{ Stat: 'attribute:might' }, { Stat: 'attribute:wit' }]);
    await choose(fixture, selects()[0], 1);
    expect(component.disabledFor(1)).toEqual([0]);
    expect([...selects()[1].options].map(option => option.disabled)).toEqual([false, true, false]);
    expect(component.disabledFor(0)).toEqual([]);
  });

  it('treats a restricted subskill choice as one pick, not one pick per value', async () => {
    create(2, [{ Stat: 'skill:lore', Params: { subskill: { Choose: ['German', 'Swedish'] } } }, { Stat: 'skill:running' }]);
    await choose(fixture, selects()[0], 1);
    expect(component.disabledFor(1)).toContain(0);
    expect([...selects()[1].options].map(option => option.disabled)).toEqual([false, true, false]);
  });

  it('asks only for the text when every option is the same open stat', async () => {
    create(2, [{ Stat: 'skill:lore' }, { Stat: 'skill:lore' }]);
    expect(component.isDirectFreeformOption).toBe(true);
    const inputs = all<HTMLInputElement>(fixture, 'app-stat-choice input');
    expect(inputs.map(input => input.id)).toEqual(['subskill-0', 'subskill-1']);
    await type(fixture, inputs[0], 'Old Roads');
    await type(fixture, inputs[1], 'Tides');
    expect(component.experience).toEqual([
      { Stat: 'skill:lore', Params: { subskill: 'Old Roads' }, Quantity: 15 },
      { Stat: 'skill:lore', Params: { subskill: 'Tides' }, Quantity: 15 }
    ]);
  });
});
