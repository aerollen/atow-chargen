import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../../../app.module';
import { SuggestedModifier } from '../../../rules-engine/life-events';
import { provideTestRules } from '../../../rules-engine/testing/fixtures';
import { all, one, type } from '../../../testing/dom';
import { RngService } from '../../../utils/rng.service';
import { RandomLifeEventComponent } from './random-life-event.component';

let fixture: ComponentFixture<RandomLifeEventComponent>;

let component: RandomLifeEventComponent;

let rolls: number[];

const create = (stage: number, dice: number[], modifiers: SuggestedModifier[] = []) => {
  rolls = [...dice];
  fixture = TestBed.createComponent(RandomLifeEventComponent);
  component = fixture.componentInstance;
  fixture.componentRef.setInput('stage', stage);
  fixture.componentRef.setInput('suggestedModifiers', modifiers);
  fixture.detectChanges();
};

const accept = async () => {
  one<HTMLInputElement>(fixture, '#accept').click();
  fixture.detectChanges();
};

const setup = () => TestBed.configureTestingModule({
  imports: [AppModule],
  providers: [provideTestRules(), { provide: RngService, useValue: { Roll: () => rolls.shift() ?? 1 } }]
});

describe('rolls and modifiers', () => {
  beforeEach(setup);

  it('rolls the dice the table asks for and reads the outcome', async () => {
    create(1, [3, 4]);
    expect(component.draft.roll).toBe(7);
    expect(component.event.outcome.Label).toBe('Quiet years');
    expect(fixture.nativeElement.textContent).toContain('See Core, pg: 4');
  });

  it('is complete on acceptance when the outcome gives no XP', async () => {
    create(1, [3, 4]);
    expect(component.isComplete).toBe(false);
    await accept();
    expect(component.isComplete).toBe(true);
    expect(component.experience).toEqual([]);
  });

  it('applies the suggested modifiers unless told not to', async () => {
    create(2, [6, 5], [{ label: 'Privileged upbringing', value: 1 }]);
    expect(one(fixture, '.modifier-list').textContent).toContain('Privileged upbringing (+1)');
    expect(component.event.finalRoll).toBe(12);
    expect(component.event.outcome.Label).toBe('Windfall');
    one<HTMLInputElement>(fixture, 'input[name="applySuggestedModifiers"]').dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(component.event.finalRoll).toBe(11);
    expect(component.event.outcome.Label).toBe('Quiet years');
  });

  it('keeps rolls within the table', async () => {
    create(1, [1, 1], [{ label: 'Bad luck', value: -3 }]);
    expect(component.event.finalRoll).toBe(2);
    expect(component.event.outcome.Label).toBe('Disaster');
  });

  it('applies only the checked modifiers in manual mode and restores the selection', async () => {
    const modifiers = [{ label: 'Good luck', value: 2 }, { label: 'Hard times', value: -1 }];
    create(2, [3, 4], modifiers);
    const choices = () => all<HTMLInputElement>(fixture, '.modifier-list input[type="checkbox"]');
    expect(choices()).toHaveLength(0);
    one<HTMLInputElement>(fixture, 'input[name="applySuggestedModifiers"]').click();
    fixture.detectChanges();
    expect(component.event.finalRoll).toBe(7);
    choices()[0].click();
    choices()[1].click();
    choices()[0].click();
    fixture.detectChanges();
    expect(component.event.finalRoll).toBe(6);

    const draft = component.snapshot();
    create(2, [1, 1], modifiers);
    component.restore(draft, () => {});
    fixture.detectChanges();
    expect(choices().map(input => input.checked)).toEqual([false, true]);
    await accept();
    expect(component.appliedModifiers).toEqual([modifiers[1]]);
    expect(choices().every(input => input.disabled)).toBe(true);
  });
});

describe('rerolls and XP', () => {
  beforeEach(setup);

  it('starts custom modifiers at zero, then applies and restores nonzero values', async () => {
    create(2, [3, 4]);
    one<HTMLInputElement>(fixture, 'input[name="applySuggestedModifiers"]').click();
    fixture.detectChanges();
    one<HTMLButtonElement>(fixture, '.modifier-group button').click();
    fixture.detectChanges();
    const value = 'input[aria-label="Custom modifier value"]';
    expect(one<HTMLInputElement>(fixture, value).value).toBe('0');
    expect(one(fixture, '.modifier-list > li > .custom-modifier').classList.contains('incomplete')).toBe(true);
    expect(one<HTMLInputElement>(fixture, '#accept').disabled).toBe(true);

    await type(fixture, 'input[aria-label="Custom modifier name"]', 'GM adjustment', 'input');
    await type(fixture, value, '-2', 'input');
    expect(component.event.finalRoll).toBe(5);
    expect(one(fixture, '.custom-modifier').classList.contains('incomplete')).toBe(false);

    one<HTMLButtonElement>(fixture, '.modifier-group > button').click();
    fixture.detectChanges();
    expect(one<HTMLInputElement>(fixture, '#accept').disabled).toBe(true);
    all<HTMLButtonElement>(fixture, '.custom-modifier button')[1].click();
    fixture.detectChanges();
    expect(one<HTMLInputElement>(fixture, '#accept').disabled).toBe(false);
    await accept();

    const saved = component.snapshot();
    create(2, [1, 1]);
    component.restore(saved, () => {});
    fixture.detectChanges();
    expect(component.appliedModifiers).toEqual([{ label: 'GM adjustment', value: -2 }]);
    expect(one<HTMLInputElement>(fixture, value).value).toBe('-2');
  });

  it('rerolls until the outcome is accepted', async () => {
    create(1, [1, 1, 6, 6]);
    one<HTMLInputElement>(fixture, '#reroll').click();
    fixture.detectChanges();
    expect(component.draft.roll).toBe(12);
    expect(component.draft.rerolls).toBe(1);
    await accept();
    expect(one<HTMLInputElement>(fixture, '#reroll').disabled).toBe(true);
  });

  it('splits XP an outcome restricts between the restricted kinds and any stat', async () => {
    create(2, [6, 6]);
    expect(component.event.stageExperience).toBe(50);
    expect(component.event.restrictedExperience).toBe(25);
    expect(component.restrictedKinds).toBe('Skill');
    await accept();
    expect(all(fixture, 'app-set-exp').length).toBeGreaterThanOrEqual(2);
    expect(component.restrictedOptions.every(option => option.Stat.startsWith('skill:'))).toBe(true);
    expect(component.isComplete).toBe(false);
  });

  it('takes XP away by stage', async () => {
    create(4, [1, 1]);
    expect(component.event.stageExperience).toBe(-100);
    await accept();
    expect(one(fixture, 'h4 [role="status"]').textContent).toBe('0 of -100 XP assigned');
    expect(one(fixture, 'h4:has([role="status"])').classList.contains('incomplete')).toBe(false);
    expect(all(fixture, '.allocation-progress')).toHaveLength(0);
  });
});

describe('allocation and restore', () => {
  beforeEach(setup);

  it('marks only the over-budget pool heading incomplete', async () => {
    create(2, [6, 6]);
    await accept();
    expect(all(fixture, 'h4.incomplete')).toHaveLength(0);
    component.setExp!.first.restore({ pick: { option: 'skill:running' }, quantity: 25 }, () => {});
    component.setExp!.last.restore({
      pick: { option: 'attribute:might' }, quantity: 20,
      next: { pick: { option: 'attribute:wit' }, quantity: 6 }
    }, problem => { throw new Error(problem); });
    fixture.detectChanges();

    const [restricted, free] = all(fixture, 'h4:has([role="status"])');
    expect(restricted.classList.contains('incomplete')).toBe(false);
    expect(free.classList.contains('incomplete')).toBe(true);
    expect(free.textContent).toContain('26 of 25 XP assigned');
    expect(component.isComplete).toBe(false);
  });

  it('restores a saved roll without rolling, and shares its XP out as saved', async () => {
    create(1, [6, 6]);
    await accept();
    expect(component.event.outcome.Label).toBe('Windfall');
    const shares = component.setExp!.toArray();
    shares[0].restore({ pick: { option: 'skill:running' }, quantity: 25 }, () => {});
    shares[1].restore({ pick: { option: 'attribute:might' }, quantity: 25 }, () => {});
    fixture.detectChanges();
    expect(component.isComplete).toBe(true);
    const saved = component.snapshot();
    expect(saved).toMatchObject({ roll: 12, rerolls: 0, applyModifiers: true, accepted: true });

    create(1, [1, 1]);
    const problems: string[] = [];
    component.restore(saved, problem => problems.push(problem));
    fixture.detectChanges();
    expect(problems).toEqual([]);
    expect(component.draft.roll).toBe(12);
    expect(component.isComplete).toBe(true);
    expect(component.experience).toEqual([{ Stat: 'skill:running', Quantity: 25 }, { Stat: 'attribute:might', Quantity: 25 }]);
  });

  it('keeps the modifiers a saved roll was accepted with, whatever is suggested on loading', async () => {
    create(2, [6, 5], [{ label: 'Privileged upbringing', value: 1 }]);
    await accept();
    expect(component.event.finalRoll).toBe(12);
    const saved = component.snapshot();
    expect(saved.modifiers).toEqual([{ label: 'Privileged upbringing', value: 1 }]);

    create(2, [1, 1], [{ label: 'Hard times', value: -3 }]);
    component.restore(saved, () => {});
    fixture.detectChanges();
    expect(component.event.finalRoll).toBe(12);
    expect(component.appliedModifiers).toEqual([{ label: 'Privileged upbringing', value: 1 }]);
  });
});
