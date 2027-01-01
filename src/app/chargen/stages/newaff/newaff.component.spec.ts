import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../../../app.module';
import { Award } from '../../../rules-engine/experience';
import { provideTestRules } from '../../../rules-engine/testing/fixtures';
import { chooseText, one, optionTexts, type } from '../../../testing/dom';
import { NewaffComponent } from './newaff.component';

describe('changing affiliation', () => {
  let fixture: ComponentFixture<NewaffComponent>;
  let component: NewaffComponent;
  let completions: Award[][];

  const create = (year = 100, excluded: string[] = []) => {
    fixture = TestBed.createComponent(NewaffComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('currentYear', year);
    fixture.componentRef.setInput('excludedAffiliations', excluded);
    completions = [];
    component.complete.subscribe(experience => completions.push(experience));
    fixture.detectChanges();
  };

  beforeEach(() => TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules()] }));

  it('offers the affiliations of the year, without excluded ones', async () => {
    create();
    expect(optionTexts(one(fixture, '#aff'))).toEqual(['North', 'South']);
    create(160);
    expect(optionTexts(one(fixture, '#aff'))).toEqual(['North']);
    create(100, ['affiliation:north']);
    expect(optionTexts(one(fixture, '#aff'))).toEqual(['South']);
  });

  it('asks for a subaffiliation when the affiliation has any', async () => {
    create();
    await chooseText(fixture, '#aff', 'North');
    expect(optionTexts(one(fixture, '#subaff'))).toEqual(['Coast', 'Hills']);
    expect(component.isComplete).toBe(false);
    expect(component.experience).toEqual([
      { Stat: 'attribute:might', Quantity: 100 },
      { Stat: 'skill:lore', Params: { subskill: 'north' }, Quantity: 20 }
    ]);

    await chooseText(fixture, '#subaff', 'Coast');
    expect(component.isComplete).toBe(true);
    expect(component.currentAffiliation?.subaffiliation?.Id).toBe('subaffiliation:north-coast');
    expect(component.bindings).toEqual({ home: 'coast' });
    expect(component.experience).toContainEqual({ Stat: 'skill:running', Quantity: 10 });
    expect(completions.length).toBe(1);
  });

  it('forgets the subaffiliation when the affiliation changes', async () => {
    create();
    await chooseText(fixture, '#aff', 'North');
    await chooseText(fixture, '#subaff', 'Hills');
    await chooseText(fixture, '#aff', 'South');
    expect(component.currentAffiliation?.subaffiliation).toBeUndefined();
    expect(component.isComplete).toBe(true);
    expect(component.experience).toEqual([{ Stat: 'attribute:wit', Quantity: 50 }]);
  });

  it('collects the prerequisites of what is chosen', async () => {
    create();
    await chooseText(fixture, '#aff', 'South');
    expect(component.reqs).toEqual([{ Stat: 'attribute:wit', Op: '>=', Level: 2 }]);
    expect(one(fixture, 'app-requirement-display').textContent).toContain('Wit');
  });

  it('keeps the same choice object while nothing changes', async () => {
    create();
    await chooseText(fixture, '#aff', 'North');
    expect(component.currentAffiliation).toBe(component.currentAffiliation);
  });
});

const setup = () => TestBed.configureTestingModule({ imports: [AppModule] });

describe('recruitment and naval caste', () => {
  beforeEach(setup);

  it('limits Independent/Mercenary to Stage 0 and restores its other Skill (core p. 63)', async () => {
    const fixture = TestBed.createComponent(NewaffComponent);
    fixture.componentRef.setInput('currentYear', 3076);
    fixture.detectChanges();
    await chooseText(fixture, '#aff', 'Independent');
    await chooseText(fixture, '#subaff', 'Mercenary');
    const skills = one<HTMLSelectElement>(fixture, 'app-pick-exp select');
    expect(optionTexts(skills)).not.toContain('Negotiation');
    expect(optionTexts(skills)).not.toContain('Protocol');
    await chooseText(fixture, skills, 'Acting');
    const component = fixture.componentInstance;
    expect(component.isComplete).toBe(true);
    expect(component.experience).toContainEqual({ Stat: 'skill:acting', Quantity: 10 });
    expect(component.currentAffiliation?.tags()).toContain('affiliation:independent-mercenary');
    const saved = component.snapshot();
    const loaded = TestBed.createComponent(NewaffComponent);
    loaded.componentRef.setInput('currentYear', 3076);
    loaded.detectChanges();
    loaded.componentInstance.restore(saved, message => { throw Error(message); });
    loaded.detectChanges();
    expect(loaded.componentInstance.experience).toEqual(component.experience);
    fixture.componentRef.setInput('excludedAffiliations', ['affiliation:free-rasalhague']);
    fixture.detectChanges();
    expect(optionTexts(one(fixture, '#subaff'))).not.toContain('Mercenary');
    expect(component.currentAffiliation?.subaffiliation).toBeUndefined();
  });

  it('restores Snow Raven naval caste XP and unlocks Clan training without the Sea Fox condition', async () => {
    const make = () => {
      const fixture = TestBed.createComponent(NewaffComponent);
      fixture.componentRef.setInput('currentYear', 3085);
      fixture.componentRef.setInput('birthYear', 3085);
      fixture.componentRef.setInput('campaignYear', 3120);
      fixture.detectChanges();
      return fixture;
    };
    const fixture = make();
    await chooseText(fixture, '#aff', 'Raven Alliance');
    await chooseText(fixture, '#subaff', 'Snow Raven Clansman');
    expect(fixture.componentInstance.isComplete).toBe(false);
    await chooseText(fixture, '#caste', 'Aerospace (Naval)');
    const restored = make();
    restored.componentInstance.restore(fixture.componentInstance.snapshot(), message => { throw new Error(message); });
    restored.detectChanges();
    const origin = restored.componentInstance;
    expect(origin.isComplete).toBe(true);
    expect(origin.currentAffiliation?.tags()).toEqual(expect.arrayContaining(['location:clan', 'affiliation:clan-snow-raven', 'caste:aerospace-naval']));
    expect(origin.experience).toContainEqual({ Stat: 'trait:connections', Quantity: 50 });
    expect(origin.experience).toContainEqual({ Stat: 'attribute:dexterity', Quantity: 125 });
    expect(origin.reqs).toContainEqual({ Stat: 'trait:phenotype', Params: { phenotype: 'aerospace' }, Present: true });
    expect(JSON.stringify(origin.reqs)).not.toContain('Sum');
  });
});

describe('Jade Falcon', () => {
  beforeEach(setup);

  it('restores the younger Jade Falcon package with its Survival choice and caste', async () => {
    const make = () => {
      const fixture = TestBed.createComponent(NewaffComponent);
      fixture.componentRef.setInput('currentYear', 3101);
      fixture.componentRef.setInput('birthYear', 3101);
      fixture.componentRef.setInput('campaignYear', 3135);
      fixture.detectChanges();
      return fixture;
    };
    const fixture = make();
    await chooseText(fixture, '#aff', 'Inner Sphere Clans');
    await chooseText(fixture, '#subaff', 'Jade Falcon');
    await type(fixture, 'input[type="text"]', 'Desert');
    await chooseText(fixture, '#caste', 'MechWarrior');
    const restored = make();
    restored.componentInstance.restore(fixture.componentInstance.snapshot(), issue => { throw new Error(issue); });
    restored.detectChanges();
    const origin = restored.componentInstance;
    expect(origin.isComplete).toBe(true);
    expect(origin.experience).toContainEqual({ Stat: 'skill:survival', Params: { subskill: 'Desert' }, Quantity: 10 });
    expect(origin.experience).toContainEqual({ Stat: 'attribute:reflexes', Quantity: 50 });
    expect(origin.currentAffiliation?.overlay?.Id).toBe('caste:mechwarrior');
  });

  it('checks Jade Falcon service entry independently of campaign year and restores it', async () => {
    const make = () => {
      const fixture = TestBed.createComponent(NewaffComponent);
      fixture.componentRef.setInput('currentYear', 3048);
      fixture.componentRef.setInput('birthYear', 3048);
      fixture.componentRef.setInput('campaignYear', 3076);
      fixture.detectChanges();
      return fixture;
    };
    const fixture = make();
    await chooseText(fixture, '#aff', 'Invading Clan');
    await chooseText(fixture, '#subaff', 'Jade Falcon');
    await chooseText(fixture, '#caste', 'ProtoMech');
    const component = fixture.componentInstance;
    expect(component.serviceYearValid).toBe(false);
    const enterYear = (year: number) => type(fixture, 'input[type="number"][required]', String(year), 'input');
    for (const year of [3061, 3062, 3063, 3067, 3068, 3069]) {
      await enterYear(year);
      expect(component.serviceYearValid).toBe(year >= 3062 && year <= 3068);
    }
    await enterYear(3068);
    const restored = make();
    restored.componentInstance.restore(component.snapshot(), message => { throw new Error(message); });
    expect(restored.componentInstance.serviceYear).toBe(3068);
    expect(restored.componentInstance.experience).toContainEqual({ Stat: 'attribute:dexterity', Quantity: 150 });
    await chooseText(fixture, '#caste', 'Aerospace');
    expect(component.snapshot().serviceYear).toBeUndefined();
    await chooseText(fixture, '#subaff', 'Wolf');
    await chooseText(fixture, '#caste', 'ProtoMech (Wolf-in-Exile only)');
    for (const year of [3074, 3075, 3076]) {
      await enterYear(year);
      expect(component.serviceYearValid).toBe(year <= 3075);
    }
  });
});

describe('Clan castes', () => {
  beforeEach(setup);

  it('carries Steel Viper Trueborn into requirements only for a Warrior selection', async () => {
    const fixture = TestBed.createComponent(NewaffComponent);
    fixture.componentRef.setInput('currentYear', 3076);
    fixture.componentRef.setInput('birthYear', 3076);
    fixture.componentRef.setInput('campaignYear', 3096);
    fixture.detectChanges();
    await chooseText(fixture, '#aff', 'Homeworld Clan');
    await chooseText(fixture, '#subaff', 'Steel Viper');
    await chooseText(fixture, '#caste', 'MechWarrior');
    const prerequisite = { Stat: 'trait:trueborn', Op: '>=', Level: 2 };
    expect(fixture.componentInstance.reqs).toContainEqual(prerequisite);
    expect(fixture.componentInstance.experience).toContainEqual({ Stat: 'trait:fit', Quantity: 25 });
    await chooseText(fixture, '#caste', 'Merchant');
    expect(fixture.componentInstance.reqs).not.toContainEqual(prerequisite);
  });

  it('restores a shared Clan caste selection and its awards', async () => {
    const make = () => {
      const fixture = TestBed.createComponent(NewaffComponent);
      fixture.componentRef.setInput('currentYear', 3076);
      fixture.componentRef.setInput('birthYear', 3076);
      fixture.componentRef.setInput('campaignYear', 3096);
      fixture.detectChanges();
      return fixture;
    };
    const fixture = make();
    await chooseText(fixture, '#aff', 'Inner Sphere Clans');
    await chooseText(fixture, '#subaff', "Hell's Horses");
    await chooseText(fixture, '#caste', 'Merchant');
    const saved = fixture.componentInstance.snapshot();
    const restored = make();
    restored.componentInstance.restore(saved, () => {});
    restored.detectChanges();
    expect(restored.componentInstance.currentAffiliation?.overlay?.Id).toBe('caste:merchant');
    expect(restored.componentInstance.experience).toContainEqual({ Stat: 'attribute:charisma', Quantity: 75 });
  });

  it('requires a separate Nova Cat caste, grants its awards and restores it by id', async () => {
    const make = () => {
      const fixture = TestBed.createComponent(NewaffComponent);
      fixture.componentRef.setInput('currentYear', 3090);
      fixture.componentRef.setInput('birthYear', 3090);
      fixture.componentRef.setInput('campaignYear', 3135);
      fixture.detectChanges();
      return fixture;
    };
    const fixture = make();
    await chooseText(fixture, '#aff', 'Draconis Combine');
    await chooseText(fixture, '#subaff', 'Nova Cat District');
    expect(fixture.componentInstance.currentAffiliation?.overlay).toBeUndefined();
    expect(fixture.componentInstance.overlay?.isComplete).toBe(false);
    expect(optionTexts(one(fixture, '#caste'))).toContain('Merchant');
    await chooseText(fixture, '#caste', 'Merchant');
    expect(fixture.componentInstance.currentAffiliation?.overlay?.Id).toBe('caste:merchant');
    expect(fixture.componentInstance.currentAffiliation?.tags()).toContain('caste:merchant');
    expect(fixture.componentInstance.experience).toContainEqual({ Stat: 'attribute:charisma', Quantity: 75 });
    const saved = fixture.componentInstance.snapshot();
    const restored = make();
    restored.componentInstance.restore(saved, () => {});
    restored.detectChanges();
    expect(restored.componentInstance.currentAffiliation?.overlay?.Id).toBe('caste:merchant');
    expect(restored.componentInstance.experience).toContainEqual({ Stat: 'attribute:charisma', Quantity: 75 });
  });
});

describe('Mystic and Capellan choices', () => {
  beforeEach(setup);

  it('marks Mystic as requiring GM permission without blocking its selection', async () => {
    const fixture = TestBed.createComponent(NewaffComponent);
    fixture.componentRef.setInput('currentYear', 3090);
    fixture.componentRef.setInput('birthYear', 3090);
    fixture.componentRef.setInput('campaignYear', 3135);
    fixture.detectChanges();
    await chooseText(fixture, '#aff', 'Draconis Combine');
    await chooseText(fixture, '#subaff', 'Nova Cat District');
    await chooseText(fixture, '#caste', 'Mystic — Elemental');
    const saved = fixture.componentInstance.snapshot();
    const restored = TestBed.createComponent(NewaffComponent);
    restored.componentRef.setInput('currentYear', 3090);
    restored.componentRef.setInput('birthYear', 3090);
    restored.componentRef.setInput('campaignYear', 3135);
    restored.detectChanges();
    const issues: string[] = [];
    restored.componentInstance.restore(saved, issue => issues.push(issue));
    restored.detectChanges();
    expect(issues).toEqual([]);
    expect(restored.componentInstance.currentAffiliation?.tags()).toContain('rule:gm-permission');
    expect(restored.componentInstance.experience).toContainEqual({ Stat: 'trait:sixth-sense', Quantity: 300 });
    expect(restored.componentInstance.experience).toContainEqual({ Stat: 'attribute:body', Quantity: 125 });
    expect(restored.componentInstance.experience).toContainEqual({ Stat: 'attribute:body', Quantity: -50 });
    expect(restored.componentInstance.experience).toContainEqual({ Stat: 'trait:compulsion', Params: { trigger: 'Visions' }, Quantity: -300 });
    expect(restored.nativeElement.textContent).toContain('Requires GM permission');
    await chooseText(restored, '#caste', 'Merchant');
    expect(restored.componentInstance.currentAffiliation?.tags()).not.toContain('rule:gm-permission');
    expect(restored.nativeElement.textContent).not.toContain('Requires GM permission');
  });

  it('restores a Capellan selection and updates its package when campaign age changes', async () => {
    const fixture = TestBed.createComponent(NewaffComponent);
    fixture.componentRef.setInput('currentYear', 3085);
    fixture.componentRef.setInput('birthYear', 3085);
    fixture.componentRef.setInput('campaignYear', 3134);
    fixture.detectChanges();
    await chooseText(fixture, '#aff', 'Capellan Confederation');
    const component = fixture.componentInstance;
    expect(component.currentAffiliation?.primary.Citation?.Book).toBe('book:era-report-3145');
    const saved = component.snapshot();
    const restored = TestBed.createComponent(NewaffComponent);
    restored.componentRef.setInput('currentYear', 3085);
    restored.componentRef.setInput('birthYear', 3085);
    restored.componentRef.setInput('campaignYear', 3134);
    restored.detectChanges();
    restored.componentInstance.restore(saved, () => {});
    restored.detectChanges();
    expect(restored.componentInstance.currentAffiliation?.primary.Citation?.Book).toBe('book:era-report-3145');
    restored.componentRef.setInput('campaignYear', 3135);
    restored.detectChanges();
    expect(restored.componentInstance.currentAffiliation?.primary.Id).toBe('affiliation:capellan-confederation');
    expect(restored.componentInstance.currentAffiliation?.primary.Cost).toBe(150);
  });

  it('clears a subaffiliation that disappears when campaign context changes', async () => {
    const fixture = TestBed.createComponent(NewaffComponent);
    fixture.componentRef.setInput('currentYear', 3090);
    fixture.componentRef.setInput('birthYear', 3090);
    fixture.componentRef.setInput('campaignYear', 3135);
    fixture.detectChanges();
    await chooseText(fixture, '#aff', 'Capellan Confederation');
    await chooseText(fixture, '#subaff', 'Chesterton Commonality');
    fixture.componentRef.setInput('campaignYear', 3134);
    fixture.detectChanges();
    expect(fixture.componentInstance.currentAffiliation?.subaffiliation).toBeUndefined();
    expect(fixture.componentInstance.isComplete).toBe(false);
  });
});
