import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../../app.module';
import { AwardChange, StatOption } from '../../rules-engine/experience';
import { provideTestRules } from '../../rules-engine/testing/fixtures';
import { all, choose, one } from '../../testing/dom';
import { withinGroupLimits } from '../../rules-engine/xp-allocation';
import { SetExpComponent } from './set-exp.component';

let fixture: ComponentFixture<SetExpComponent>;

let component: SetExpComponent;

let changes: AwardChange[];

const create = (limit: number, options: StatOption[]) => {
  fixture = TestBed.createComponent(SetExpComponent);
  component = fixture.componentInstance;
  fixture.componentRef.setInput('limit', limit);
  fixture.componentRef.setInput('options', options);
  fixture.componentRef.setInput('enlist', false);
  changes = [];
  component.choice.subscribe(change => changes.push(change));
  fixture.detectChanges();
};

const selects = () => all<HTMLSelectElement>(fixture, 'select[title="or"]');

const counters = () => all<HTMLInputElement>(fixture, 'input.counter');

const setup = () => TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules()] });

describe('shared limits', () => {
  beforeEach(setup);

  it('applies a shared cap across different traits without limiting other kinds', () => {
    const limits = [{ Kind: 'trait', Limit: 80 }];
    const awards = [{ Stat: 'trait:wealth' as const, Quantity: 50 }, { Stat: 'trait:rank' as const, Quantity: 30 }, { Stat: 'skill:running' as const, Quantity: 80 }];
    expect(withinGroupLimits(awards, limits)).toBe(true);
    expect(withinGroupLimits([{ ...awards[0], Quantity: 51 }, ...awards.slice(1)], limits)).toBe(false);
    expect(withinGroupLimits(awards, [])).toBe(true);
  });

  it('puts all the XP in one stat by default', async () => {
    create(50, [{ Stat: 'attribute:might' }, { Stat: 'attribute:wit' }]);
    expect(component.quantity).toBe(50);
    await choose(fixture, selects()[0], 2);
    expect(component.isComplete).toBe(true);
    expect(component.experience).toEqual([{ Stat: 'attribute:wit', Quantity: 50 }]);
    expect(changes.at(-1)).toEqual({ add: [{ Stat: 'attribute:wit', Quantity: 50 }], remove: [] });
  });

  it('keeps the allocation model synchronized when inputs and selection change', async () => {
    create(50, [{ Stat: 'attribute:might', Limit: 30 }, { Stat: 'attribute:wit' }]);
    expect(component.allocation.limit).toBe(50);
    await choose(fixture, selects()[0], 1);
    expect(component.allocation.selectedOption).toBe(0);
    expect(component.allocation.quantity).toBe(30);
    fixture.componentRef.setInput('limit', 20);
    fixture.detectChanges();
    expect(component.allocation.limit).toBe(20);
    expect(component.allocation.quantity).toBe(20);
  });

  it('blocks and restores a complete allocation when a category exceeds its shared cap', async () => {
    create(100, [{ Stat: 'skill:running' }, { Stat: 'attribute:might' }]);
    fixture.componentRef.setInput('groupLimits', [{ Kind: 'skill', Limit: 40 }]);
    fixture.detectChanges();
    await choose(fixture, selects()[0], 1);
    expect(component.isComplete).toBe(false);
    expect(component.groupLimitsExceeded).toBe(true);
    counters()[0].valueAsNumber = 40;
    counters()[0].dispatchEvent(new Event('change'));
    fixture.detectChanges();
    await choose(fixture, selects()[1], 2);
    expect(component.isComplete).toBe(true);
    const saved = component.snapshot();
    create(100, [{ Stat: 'skill:running' }, { Stat: 'attribute:might' }]);
    fixture.componentRef.setInput('groupLimits', [{ Kind: 'skill', Limit: 40 }]);
    fixture.detectChanges();
    const problems: string[] = [];
    component.restore(saved, problem => problems.push(problem));
    expect(problems).toEqual([]);
    expect(component.isComplete).toBe(true);
    expect(component.snapshot()).toEqual(saved);
  });
});

describe('caps and transfers', () => {
  beforeEach(setup);

  it('caps a stat at its limit and offers the rest to another stat', async () => {
    create(50, [{ Stat: 'attribute:might', Limit: 30 }, { Stat: 'attribute:wit' }]);
    await choose(fixture, selects()[0], 1);
    expect(component.quantity).toBe(30);
    expect(counters()[0].placeholder).toBe('30');
    expect(component.remaining).toBe(20);
    expect(component.isComplete).toBe(false);

    const rest = selects()[1];
    expect([...rest.options].map(option => option.disabled)).toEqual([false, true, false]);
    await choose(fixture, rest, 2);
    expect(component.isComplete).toBe(true);
    expect(component.experience).toEqual([{ Stat: 'attribute:might', Quantity: 30 }, { Stat: 'attribute:wit', Quantity: 20 }]);
  });

  it('uses the shared option cap even before a destination is selected', async () => {
    create(100, (['attribute:might', 'attribute:wit', 'skill:running'] as const).map(Stat => ({ Stat, Limit: 35 })));
    expect(counters()[0].placeholder).toBe('35');
    expect(counters()[0].max).toBe('35');
    await choose(fixture, selects()[0], 1);
    expect(counters()[0].valueAsNumber).toBe(35);
    expect(counters()[1].placeholder).toBe('35');
    expect(counters()[1].max).toBe('35');
    await choose(fixture, selects()[1], 2);
    const counter = counters()[1];
    expect(counter.valueAsNumber).toBe(35);
    counter.valueAsNumber = 36;
    counter.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(counter.valueAsNumber).toBe(35);
  });

  it('moves what one entry gives up to the next', async () => {
    create(50, [{ Stat: 'attribute:might' }, { Stat: 'attribute:wit' }]);
    await choose(fixture, selects()[0], 1);
    const counter = one<HTMLInputElement>(fixture, 'input.counter');
    counter.valueAsNumber = 35;
    counter.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(component.quantity).toBe(35);
    expect(counters()[1].value).toBe('');
    expect(counters()[1].placeholder).toBe('50');
    await choose(fixture, selects()[1], 2);
    expect(component.experience).toEqual([{ Stat: 'attribute:might', Quantity: 35 }, { Stat: 'attribute:wit', Quantity: 15 }]);
  });

  it('shares out negative XP the same way', async () => {
    create(-40, [{ Stat: 'attribute:might', Limit: 25 }, { Stat: 'attribute:wit' }]);
    expect(component.quantity).toBe(-40);
    await choose(fixture, selects()[0], 1);
    expect(component.quantity).toBe(-25);
    expect(component.remaining).toBe(-15);
    await choose(fixture, selects()[1], 2);
    expect(component.experience).toEqual([{ Stat: 'attribute:might', Quantity: -25 }, { Stat: 'attribute:wit', Quantity: -15 }]);
  });
});

describe('destinations and restoration', () => {
  beforeEach(setup);

  it.each([1, -1])('counts only valid destinations and shows one remainder row (sign %i)', async sign => {
    create(sign * 50, [{ Stat: 'attribute:might' }, { Stat: 'attribute:wit' }, { Stat: 'skill:running' }]);
    expect(one(fixture, '[role="status"]').textContent).toBe(`0 of ${sign * 50} XP assigned`);
    expect(one(fixture, '.allocation-progress').classList.contains('incomplete')).toBe(false);
    await choose(fixture, selects()[0], 1);
    counters()[0].valueAsNumber = sign * 48;
    counters()[0].dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(one(fixture, '[role="status"]').textContent).toBe(`${sign * 48} of ${sign * 50} XP assigned`);
    expect(counters()).toHaveLength(2);
    expect(counters()[1].disabled).toBe(true);
    expect(counters()[1].value).toBe('');
    expect(counters()[1].placeholder).toBe(counters()[1].max);

    await choose(fixture, selects()[1], 2);
    expect(one(fixture, '[role="status"]').textContent).toBe(`${sign * 50} of ${sign * 50} XP assigned`);
    expect(component.isComplete).toBe(true);
  });

  it('saves each share and restores them in a new list', async () => {
    const options = [{ Stat: 'attribute:might' }, { Stat: 'attribute:wit' }] satisfies StatOption[];
    create(50, options);
    await choose(fixture, selects()[0], 1);
    const counter = one<HTMLInputElement>(fixture, 'input.counter');
    counter.valueAsNumber = 35;
    counter.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    await choose(fixture, selects()[1], 2);
    const saved = component.snapshot();
    expect(saved).toEqual({
      pick: { option: 'attribute:might' }, quantity: 35,
      next: { pick: { option: 'attribute:wit' }, quantity: 15 }
    });

    create(50, options);
    const problems: string[] = [];
    component.restore(saved, problem => problems.push(problem));
    fixture.detectChanges();
    expect(problems).toEqual([]);
    expect(component.isComplete).toBe(true);
    expect(component.experience).toEqual([{ Stat: 'attribute:might', Quantity: 35 }, { Stat: 'attribute:wit', Quantity: 15 }]);
    expect(changes.at(-1)?.add).toEqual(component.experience);
  });

  it.each([1, -1])('keeps both shares editable when over budget (sign %i)', async sign => {
    create(sign * 10, [{ Stat: 'attribute:might' }, { Stat: 'attribute:wit' }]);
    const edit = (index: number, amount: number) => {
      const counter = counters()[index];
      counter.valueAsNumber = sign * amount;
      counter.dispatchEvent(new Event('change'));
      fixture.detectChanges();
    };
    await choose(fixture, selects()[0], 1);
    edit(0, 6);
    await choose(fixture, selects()[1], 2);

    edit(1, 5);
    expect(counters().map(counter => counter.valueAsNumber)).toEqual([sign * 6, sign * 5]);
    expect(component.assigned).toBe(sign * 11);
    expect(one(fixture, '.allocation-progress').classList.contains('incomplete')).toBe(true);
    expect(component.isComplete).toBe(false);

    edit(0, 10);
    const saved = component.snapshot();
    create(sign * 10, [{ Stat: 'attribute:might' }, { Stat: 'attribute:wit' }]);
    component.restore(saved, problem => { throw new Error(problem); });
    fixture.detectChanges();
    expect(counters().map(counter => counter.valueAsNumber)).toEqual([sign * 10, sign * 5]);
    edit(0, 5);
    expect(component.isComplete).toBe(true);
  });
});

describe('unavailable selections', () => {
  beforeEach(setup);

  it('reports a saved stat the list no longer offers', () => {
    create(50, [{ Stat: 'attribute:might' }]);
    const problems: string[] = [];
    component.restore({ pick: { option: 'attribute:wit' }, quantity: 50 }, problem => problems.push(problem));
    expect(problems).toEqual(["'attribute:wit' is no longer offered"]);
    expect(component.isComplete).toBe(false);
  });

  it('restores old unpicked rows as a single full remainder', async () => {
    create(50, [{ Stat: 'attribute:might' }, { Stat: 'attribute:wit' }, { Stat: 'skill:running' }]);
    component.restore({
      pick: { option: 'attribute:might' }, quantity: 48,
      next: { pick: {}, quantity: 1, next: { pick: {}, quantity: 1 } }
    }, problem => { throw new Error(problem); });
    fixture.detectChanges();
    expect(counters()).toHaveLength(2);
    await choose(fixture, selects()[1], 2);
    expect(component.isComplete).toBe(true);
    expect(component.experience.at(-1)).toEqual({ Stat: 'attribute:wit', Quantity: 2 });
  });
});
