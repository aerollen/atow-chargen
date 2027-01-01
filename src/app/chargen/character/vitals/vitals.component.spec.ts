import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../../../app.module';
import { Character, Option } from '../../../character/character';
import { SavedVitals } from '../../../character/saved';
import { provideTestRules } from '../../../rules-engine/testing/fixtures';
import { chooseText, one, optionTexts, settle, type } from '../../../testing/dom';
import { VitalsComponent } from './vitals.component';
import { bundledRules } from '../../../rules-engine/rules-files';

it('shows a points-only result without changing the starting allotment', async () => {
  TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(bundledRules)] });
  const fixture = TestBed.createComponent(VitalsComponent);
  fixture.componentRef.setInput('character', new Character({ Option: Option.Create }));
  await settle(fixture);
  const roll = one<HTMLInputElement>(fixture, 'details input');
  roll.value = '11';
  roll.dispatchEvent(new Event('input'));
  await settle(fixture);
  expect(one(fixture, 'details strong').textContent).toBe('+750 XP');
  expect(fixture.componentInstance.targetExperience).toBe(5000);
});

/* The test setting's limits: years 1 to 200, starting in 100 at age 20, at least 16. */
let component: VitalsComponent;

let fixture: ComponentFixture<VitalsComponent>;

const setup = async () => {
  TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules()] });
  fixture = TestBed.createComponent(VitalsComponent);
  component = fixture.componentInstance;
  fixture.componentRef.setInput('character', new Character({ Option: Option.Create }));
  await settle(fixture);
};

describe('age and year', () => {
  beforeEach(setup);

  it('starts from the rules’ defaults and limits', () => {
    expect(component.age.startingYear).toBe(100);
    expect(component.age.startingAge).toBe(20);
    expect(component.age.yearOfBirth).toBe(80);
    expect(component.targetExperience).toBe(5000);
    const startingYear = one<HTMLInputElement>(fixture, '#startingYear');
    expect([startingYear.min, startingYear.max]).toEqual(['17', '200']);
    expect(one<HTMLInputElement>(fixture, '#startingAge').min).toBe('16');
    expect(one<HTMLInputElement>(fixture, '#targetExperience').min).toBe('3000');
    expect([one<HTMLInputElement>(fixture, '#birthYear').min, one<HTMLInputElement>(fixture, '#birthYear').max]).toEqual(['1', '84']);
  });

  it('retains age when a new vitals view uses the same character', async () => {
    const character = component.character;
    await type(fixture, '#startingAge', '25', 'change');
    const second = TestBed.createComponent(VitalsComponent);
    second.componentRef.setInput('character', character);
    await settle(second);
    expect(second.componentInstance.age).toBe(component.age);
    expect(second.componentInstance.age.startingAge).toBe(25);
    second.destroy();
  });

  it('switches to the incoming character age and publishes its years', async () => {
    const incoming = new Character({ Option: Option.Create });
    const age = incoming.initializeAge(component.limits);
    age.startingAge = 30;
    fixture.componentRef.setInput('character', incoming);
    await settle(fixture);
    expect(component.age).toBe(age);
    const births: number[] = [];
    component.birthYearChanged.subscribe(value => births.push(value));
    expect(births).toEqual([70]);
  });

  it('announces the starting and birth years', () => {
    const years: number[] = [];
    component.birthYearChanged.subscribe(year => years.push(year));
    component.startingYearChanged.subscribe(year => years.push(year));
    expect(years).toEqual([80, 100]);
  });

  it('keeps the starting age at least the minimum', () => {
    component.age.startingAge = 10;
    expect(component.age.startingAge).toBe(16);
  });
});

describe('name and archetype', () => {
  beforeEach(setup);

  it('persists a changed character name and emits the character', async () => {
    let emitted: Character | undefined;
    component.characterChanged.subscribe(character => emitted = character);
    const name = one<HTMLInputElement>(fixture, '#name');
    name.value = 'Mira';
    name.dispatchEvent(new Event('change'));
    await settle(fixture);
    expect(component.character.Name).toBe('Mira');
    expect(emitted).toBe(component.character);
  });

  it('shows and saves an existing character name', async () => {
    const character = new Character({ Option: Option.Create });
    character.Name = 'Mira';
    fixture.componentRef.setInput('character', character);
    await settle(fixture);
    expect(one<HTMLInputElement>(fixture, '#name').value).toBe('Mira');
    expect(component.snapshot().name).toBe('Mira');
  });

  it('persists a changed target experience and emits the character', async () => {
    let emitted: Character | undefined;
    component.characterChanged.subscribe(character => emitted = character);
    const target = one<HTMLInputElement>(fixture, '#targetExperience');
    target.valueAsNumber = 8000;
    target.dispatchEvent(new Event('change'));
    await settle(fixture);
    expect(component.targetExperience).toBe(8000);
    expect(component.character.targetExperience).toBe(8000);
    expect(emitted).toBe(component.character);
  });

  it('offers the rules’ archetypes and emits the one chosen', async () => {
    const chosen: string[] = [];
    component.archtypeChanged.subscribe(id => chosen.push(id));
    expect(optionTexts(one(fixture, '#archtype'))).toEqual(['Hero']);
    await chooseText(fixture, '#archtype', 'Hero');
    expect(chosen).toEqual(['archetype:hero']);
    expect(component.character.archetype).toBe('archetype:hero');
    expect(component.snapshot().archetype).toBe('archetype:hero');
  });

  it('preserves an archetype when the vitals view is recreated or switched', async () => {
    await chooseText(fixture, '#archtype', 'Hero');
    const original = component.character;
    const second = TestBed.createComponent(VitalsComponent);
    second.componentRef.setInput('character', original);
    await settle(second);
    expect(second.componentInstance.snapshot().archetype).toBe('archetype:hero');
    expect(one<HTMLSelectElement>(second, '#archtype').selectedIndex).toBe(1);
    second.componentRef.setInput('character', new Character({ Option: Option.Create }));
    await settle(second);
    expect(second.componentInstance.snapshot().archetype).toBeUndefined();
    expect(one<HTMLSelectElement>(second, '#archtype').selectedIndex).toBe(0);
    second.destroy();
  });

  it('restores an offered archetype and reports an unavailable choice', () => {
    const saved: SavedVitals = { ...component.snapshot(), archetype: 'archetype:hero' };
    const problems: string[] = [];
    component.restore(saved, message => problems.push(message));
    expect(component.character.archetype).toBe('archetype:hero');
    expect(problems).toEqual([]);

    component.character.archetype = undefined;
    component.restore({ ...saved, archetype: 'archetype:missing' }, message => problems.push(message));
    expect(component.character.archetype).toBeUndefined();
    expect(problems).toContain("the archetype 'archetype:missing' isn't offered");
  });
});

describe('birth year constraints', () => {
  beforeEach(setup);

  describe('keeps the birth year before the starting year', () => {
    it('when the birth year changes', () => {
      component.age.startingYear = 120;
      component.age.yearOfBirth = 150;
      expect(component.age.yearOfBirth).toBeLessThan(component.age.startingYear);
      expect(component.age.startingAge).toBe(component.age.startingYear - component.age.yearOfBirth);
    });

    it('when the starting age changes', () => {
      component.age.startingYear = 120;
      component.age.startingAge = 21;
      const born = component.age.yearOfBirth;
      component.age.startingAge += 4;
      expect(component.age.yearOfBirth).toBe(born - 4);
      component.age.startingAge -= 5;
      expect(component.age.yearOfBirth).toBe(born + 1);
    });

    it('when the starting year moves, by moving the age with it', () => {
      component.age.startingYear = 120;
      const age = component.age.startingAge;
      component.age.startingYear += 1;
      expect(component.age.startingAge).toBe(age + 1);
    });

    [21, 16].forEach(age => it(`when the starting year moves back from age ${age}`, () => {
      component.age.startingYear = 120;
      component.age.startingAge = age;
      component.age.startingYear -= 1;
      expect(component.age.startingAge).toBeLessThanOrEqual(age);
      expect(component.age.startingAge).toBeGreaterThanOrEqual(16);
    }));
  });

  it('updates from the inputs', async () => {
    const startAge = one<HTMLInputElement>(fixture, '#startingAge');
    startAge.valueAsNumber = 30;
    startAge.dispatchEvent(new Event('change'));
    await settle(fixture);
    expect(component.age.yearOfBirth).toBe(70);
    const birthYear = one<HTMLInputElement>(fixture, '#birthYear');
    birthYear.valueAsNumber = 90;
    birthYear.dispatchEvent(new Event('change'));
    await settle(fixture);
    expect(component.age.startingAge).toBe(16);
  });
});
