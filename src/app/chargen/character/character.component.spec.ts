import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SourcedAward, WrapUpStepComponent } from '../stages/wrap-up-step/wrap-up-step.component';
import { AppModule } from '../../app.module';
import { Affiliation } from '../stages/affiliation';
import { Character, Option } from '../../character/character';
import { provideTestRules, testWorld, year } from '../../rules-engine/testing/fixtures';
import { PhenotypeRules } from '../../rules-engine/phenotypes';
import { Award } from '../../rules-engine/experience';
import { RulesService } from '../../rules-engine/rules.service';
import { all, choose, chooseText, one, optionTexts, settle, type } from '../../testing/dom';
import { RngService } from '../../utils/rng.service';
import { CharacterComponent } from './character.component';
import { SavedCharacter } from '../../character/saved';
import { parseSavedCharacter } from '../../character/parse-saved';
import { QueryList } from '@angular/core';
import { Stage3Component } from '../stages/stage3/stage3.component';
import { civilianJobFieldMatches, ModuleStageComponent } from '../stages/module-stage/module-stage.component';
import { newCharacter } from './testing';

describe('career Fields and rebates', () => {
  it('carries an earlier module Field to Civilian Job without using later Fields', () => {
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules()] });
    const character = TestBed.createComponent(CharacterComponent).componentInstance;
    const earlier = TestBed.createComponent(ModuleStageComponent).componentInstance;
    const civilian = TestBed.createComponent(ModuleStageComponent).componentInstance;
    const later = TestBed.createComponent(ModuleStageComponent).componentInstance;
    const skills: Award[] = [
      { Stat: 'skill:running', Quantity: 50 },
      { Stat: 'skill:language', Params: { language: 'Northern' }, Quantity: 50 },
      { Stat: 'skill:lore', Params: { subskill: 'land' }, Quantity: 50 },
      { Stat: 'skill:craft', Params: { subskill: 'wood' }, Quantity: 50 }
    ];
    vi.spyOn(earlier, 'acquiredFieldGroups', 'get').mockReturnValue([{ id: 'field:outdoors', skills }]);
    vi.spyOn(civilian, 'acquiredFieldGroups', 'get').mockReturnValue([]);
    vi.spyOn(later, 'acquiredFieldGroups', 'get').mockReturnValue([{ id: 'field:smithing', skills: [{ Stat: 'skill:craft', Params: { subskill: 'metal' }, Quantity: 50 }] }]);
    Object.assign(character, { stageTwo: earlier });
    const realLife = new QueryList<ModuleStageComponent>();
    realLife.reset([civilian, later]);
    character.realLife = realLife;
    expect(character.careerFieldIdsThrough(earlier)).toEqual(['field:outdoors']);
    const fields = character.careerFieldsThrough(earlier);
    expect(civilianJobFieldMatches(skills.map(skill => ({ ...skill, Quantity: 20 })), fields)).toBe(true);
    expect(civilianJobFieldMatches([...skills.slice(0, 3), { Stat: 'skill:craft', Params: { subskill: 'metal' }, Quantity: 20 }], fields)).toBe(false);
  });

  it('passes school Fields to subsequent careers only', () => {
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules()] });
    const character = TestBed.createComponent(CharacterComponent).componentInstance;
    const earlier = TestBed.createComponent(ModuleStageComponent).componentInstance;
    const school = TestBed.createComponent(Stage3Component).componentInstance;
    const skills = [{ Stat: 'skill:running' as const, Quantity: 25 }];
    vi.spyOn(school, 'internshipFieldSkills', 'get').mockReturnValue(skills);
    vi.spyOn(school, 'acquiredFieldSkills', 'get').mockReturnValue([skills]);
    vi.spyOn(school, 'acquiredFieldIds', 'get').mockReturnValue(['field:woodwork']);
    character.realLife = new QueryList();
    character.realLife.reset([earlier, school]);
    expect(character.internshipSkillsThrough(earlier)).toEqual([]);
    expect(character.careerFieldsThrough(earlier)).toEqual([]);
    expect(character.internshipSkillsThrough(school)).toEqual(skills);
    expect(character.careerFieldsThrough(school)).toEqual([skills]);
    expect(character.careerFieldIdsThrough(school)).toEqual(['field:woodwork']);
  });

  it('adds field rebates to the wrap-up pool without changing awarded skill XP', () => {
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules()] });
    const component = TestBed.createComponent(CharacterComponent).componentInstance;
    const stage = TestBed.createComponent(Stage3Component).componentInstance;
    vi.spyOn(stage, 'fieldRebate', 'get').mockReturnValue(12);
    const realLife = new QueryList<Stage3Component>();
    realLife.reset([stage]);
    component.realLife = realLife;
    vi.spyOn(component as unknown as { baseAwards: SourcedAward[] }, 'baseAwards', 'get')
      .mockReturnValue([{ Stat: 'skill:running', Quantity: 60, source: 'Stage 3' }]);
    expect(component.ledger.total).toBe(60);
    expect(component.wrapUpState.xpPool).toBe(4952);
    component.onWrapUpAdjustments([{ Stat: 'skill:running', Quantity: 12, source: 'Wrap-up adjustment' }]);
    expect(component.wrapUpState.xpPool).toBe(4940);
  });
});

function phenotypeWorld(timeline: PhenotypeRules['Entities'][number]['Timeline']) {
  const files = structuredClone(testWorld);
  files.catalog.Stats.push({ Id: 'trait:phenotype', Label: 'Phenotype', Levels: [0], Params: { phenotype: { Entities: 'phenotypes' } } });
  files.catalog.Phenotypes = { Default: 'human', Selection: { Stat: 'trait:phenotype', Param: 'phenotype' }, Entities: [
    { Id: 'phenotype:human', Timeline: [{ From: 1, Add: { Label: 'Human', Attributes: { 'attribute:might': { Modifier: 0, Minimum: 1, Maximum: 8 } } } }] },
    { Id: 'phenotype:custom', Timeline: timeline }
  ] };
  return files;
}

describe('birth eligibility', () => {
  it('keeps biology birth-bound across campaign and later affiliation edits, but resolves birth edits', () => {
    const files = phenotypeWorld([
      { From: 1, Add: { Label: 'Custom', Eligibility: { Tag: 'region:core' }, Attributes: { 'attribute:might': { Modifier: 1, Minimum: 1, Maximum: 8 } } } },
      { From: 60, Set: { Attributes: { 'attribute:might': { Modifier: 2, Minimum: 1, Maximum: 9 } } } },
      { From: 70, Remove: true }
    ]);
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(files)] });
    const component = TestBed.createComponent(CharacterComponent).componentInstance;
    const vitals = { yearOfBirth: 59, startingYear: 75 };
    const [north, south] = TestBed.inject(RulesService).affiliations(year(59, files));
    const origin = { birthAffiliation: new Affiliation(north), experience: [] };
    const stageOne = { currentAffiliation: origin.birthAffiliation, grantedTags: [], experience: [] };
    Object.assign(component, { vitals: { age: vitals }, stageZero: origin, stageOne });
    const raw: SourcedAward[] = [{ Stat: 'trait:phenotype', Params: { phenotype: 'custom' }, Quantity: 0, source: 'Birth' }, { Stat: 'attribute:might', Quantity: 600, source: 'Stage 1' }];
    vi.spyOn(component as unknown as { baseAwards: SourcedAward[] }, 'baseAwards', 'get').mockReturnValue(raw);
    component.onWrapUpAdjustments([{ Stat: 'attribute:might', Quantity: 25, source: 'Wrap-up adjustment' }]);
    expect(component.ledger.level({ Stat: 'attribute:might' })).toBe(7);
    vitals.startingYear = 90;
    stageOne.currentAffiliation = new Affiliation(south);
    expect(component.ledger.level({ Stat: 'attribute:might' })).toBe(7);
    expect(component.ledger.phenotype.problems).toEqual([]);
    vitals.yearOfBirth = 60;
    expect(component.ledger.level({ Stat: 'attribute:might' })).toBe(8);
    expect(component.ledger.xp({ Stat: 'attribute:might' })).toBe(625);
    origin.birthAffiliation = new Affiliation(south);
    expect(component.ledger.phenotype.problems.join()).toContain('not eligible');
  });
});

/*
 * Walks a character through the test setting: born in 80 (starting in 100 at
 * age 20), to the northern realm's coast, through two childhood stages and
 * into a real-life stage. The dice always make a life event without XP.
 */
{
  let fixture: ComponentFixture<CharacterComponent>;
  let component: CharacterComponent;

  const stage = (index: number) => all(fixture, 'app-module-stage, app-stage3')[index];
  const select = (host: Element, selector: string) => host.querySelector<HTMLSelectElement>(selector)!;
  const acceptLifeEvent = async (host: Element) => {
    host.querySelector<HTMLInputElement>('#accept')!.click();
    await settle(fixture);
  };

  const finishStageZero = async () => {
    await chooseText(fixture, 'app-stage0 #aff', 'North');
    await chooseText(fixture, 'app-stage0 #subaff', 'Coast');
    await choose(fixture, 'app-stage0 li.lang select[title="or"]', 1);
  };

  const finishChildhood = async () => {
    await finishStageZero();
    await chooseText(fixture, select(stage(0), '#bkg1'), 'Manor');
    await acceptLifeEvent(stage(0));
    await chooseText(fixture, select(stage(1), '#bkg2'), 'Schooling');
    await choose(fixture, select(stage(1), 'select[title="or"]'), 2);
    await acceptLifeEvent(stage(1));
  };

  const setCampaignYear = (year: number) => type(fixture, '#startingYear', String(year), 'change');

  async function setupCharacter() {
    let die = 0;
    TestBed.configureTestingModule({
      imports: [AppModule],
      providers: [
        provideTestRules({ ...testWorld, defaults: {
          ...testWorld.defaults, Vitals: { ...testWorld.defaults.Vitals, MinimumAge: 12, LatestYear: 3077 }
        } }),
        { provide: RngService, useValue: { Roll: () => (die++ % 2) + 3 } }
      ]
    });
    fixture = await newCharacter();
    component = fixture.componentInstance;
  }

  const load = async (saved: SavedCharacter) => {
    const second = await newCharacter();
    const problems = second.componentInstance.restore(saved);
    await settle(second);
    return { loaded: second.componentInstance, problems };
  };

  describe('experience', () => {
    beforeEach(setupCharacter);

    it('starts with the XP every character gets and what every character must meet', () => {
      expect(component.TotalExp).toBe(25);
      expect(component.Experience).toEqual([{ Stat: 'attribute:might', Quantity: 25 }]);
      expect(component.ReqsForDisplay).toEqual([
        { Stat: 'attribute:might', Op: '>=', Level: 1 },
        { Stat: 'attribute:wit', Op: '>=', Level: 1 }
      ]);
      expect(all(fixture, 'app-module-stage').length).toBe(0);
    });

    it('keeps summary visibility independent for XP and requirements across panel toggles', () => {
      const xp = one<HTMLInputElement>(fixture, '#showExp');
      xp.click();
      fixture.detectChanges();
      expect(all(fixture, '.experience-item')).toHaveLength(0);
      expect(all(fixture, '.req-item')).toHaveLength(2);

      component.summary.toggle();
      fixture.detectChanges();
      expect(one(fixture, '#character-summary-panel').hidden).toBe(true);
      one(fixture, '[aria-controls="character-summary-panel"]').click();
      one(fixture, '#showReqs').click();
      fixture.detectChanges();
      expect(one(fixture, '#character-summary-panel').hidden).toBe(false);
      expect(xp.checked).toBe(false);
      expect(all(fixture, '.req-item')).toHaveLength(0);
      xp.click();
      fixture.detectChanges();
      expect(all(fixture, '.experience-item')).toHaveLength(1);
      expect(component.TotalExp).toBe(25);
    });

    it('shows the target label and EXP amount without attribute calculations', () => {
      const items = all(fixture, '.experience-item');
      expect(items.length).toBeGreaterThan(0);
      expect(one(fixture, '.experience-label').textContent).toBe('Might');
      expect(one(fixture, '.experience-amount').textContent).toBe('+25 EXP');
      expect(items.every(item => item.children.length === 2)).toBe(true);
    });

    it('persists wrap-up adjustments in character experience and wrap-up state', () => {
      component.onWrapUpAdjustments([{ Stat: 'attribute:might', Quantity: 75, source: 'requirements' }]);

      expect(component.Experience).toEqual([{ Stat: 'attribute:might', Quantity: 100 }]);
      expect(component.ledger.xp({ Stat: 'attribute:might' })).toBe(100);
      expect(component.wrapUpState.xpPool).toBe(4900);
    });

    it('round-trips an optional trait purchase and can undo it after loading', async () => {
      await finishStageZero();
      const originalPool = component.wrapUpState.xpPool;
      const wrapup = TestBed.createComponent(WrapUpStepComponent);
      const bind = (owner: CharacterComponent) => {
        const state = owner.wrapUpState;
        wrapup.componentRef.setInput('BaseAwards', state.baseAwards);
        wrapup.componentRef.setInput('Adjustments', state.adjustments);
        wrapup.componentRef.setInput('XpPool', state.xpPool);
        wrapup.componentRef.setInput('Reqs', []);
        wrapup.detectChanges();
      };
      // A persisted partial trait supplies the existing row being improved.
      component.onWrapUpAdjustments([{ Stat: 'trait:fortune', Quantity: 25, source: 'Requirements' }]);
      bind(component);
      const purchase = vi.fn();
      wrapup.componentInstance.adjustmentsChange.subscribe(purchase);
      wrapup.componentInstance.TraitSummaries.find(item => item.ref.Stat === 'trait:fortune')!.increase.run();
      component.onWrapUpAdjustments(purchase.mock.lastCall![0]);
      await settle(fixture);
      const saved = component.snapshot()!;
      const parsed = parseSavedCharacter(JSON.stringify(saved));
      if (!('character' in parsed)) throw new Error(parsed.problems.join());
      const loaded = TestBed.createComponent(CharacterComponent);
      loaded.componentRef.setInput('character', new Character({ Option: Option.Create }));
      await settle(loaded);
      expect(loaded.componentInstance.restore(parsed.character)).toEqual([]);
      await settle(loaded);
      expect(loaded.componentInstance.snapshot()).toEqual(saved);
      bind(loaded.componentInstance);
      wrapup.componentInstance.TraitSummaries.find(item => item.ref.Stat === 'trait:fortune')!.decrease.run();
      loaded.componentInstance.onWrapUpAdjustments(purchase.mock.lastCall![0]);
      expect(loaded.componentInstance.ledger.xp({ Stat: 'trait:fortune' })).toBe(25);
      expect(loaded.componentInstance.wrapUpState.xpPool).toBe(originalPool - 25);
      expect(purchase.mock.lastCall![0]).toEqual([{ Stat: 'trait:fortune', Quantity: 25, source: 'Requirements' }]);
    });
  });

  describe('childhood and life events', () => {
    beforeEach(setupCharacter);

    it('recalculates the wrap-up pool when target experience changes', async () => {
      const target = one<HTMLInputElement>(fixture, '#targetExperience');
      target.valueAsNumber = 8000;
      target.dispatchEvent(new Event('change'));
      await settle(fixture);

      expect(component.wrapUpState.xpPool).toBe(7975);
      await finishStageZero();
      expect(component.stageOne!.lifeEventModifiers).toContainEqual({ label: 'Experienced', value: -3 });
    });

    it('clears wrap-up adjustments when the character experience changes', async () => {
      component.onWrapUpAdjustments([{ Stat: 'attribute:might', Quantity: 75, source: 'requirements' }]);
      expect(component.Experience).toEqual([{ Stat: 'attribute:might', Quantity: 100 }]);

      await finishStageZero();

      expect(component.Experience.find(award => award.Stat === 'attribute:might')).toEqual({
        Stat: 'attribute:might', Quantity: 125
      });
    });

    it('adds up the XP of stage 0 and shows stage 1 once it is complete', async () => {
      await chooseText(fixture, 'app-stage0 #aff', 'North');
      expect(stage(0).hidden).toBe(true);
      await chooseText(fixture, 'app-stage0 #subaff', 'Coast');
      await choose(fixture, 'app-stage0 li.lang select[title="or"]', 1);
      expect(stage(0).hidden).toBe(false);
      expect(component.TotalExp).toBe(175);
      expect(component.Experience).toEqual([
        { Stat: 'attribute:might', Quantity: 125 },
        { Stat: 'skill:lore', Params: { subskill: 'north' }, Quantity: 20 },
        { Stat: 'skill:running', Quantity: 10 },
        { Stat: 'skill:language', Params: { language: 'Northern' }, Quantity: 20 }
      ]);
      expect(optionTexts(select(stage(0), '#bkg1'))).toEqual(['Farm', 'Manor', 'Harbour']);
    });

    it('passes tags forward, so later stages offer what earlier choices allow', async () => {
      await finishStageZero();
      await chooseText(fixture, select(stage(0), '#bkg1'), 'Manor');
      expect(optionTexts(select(stage(1), '#bkg2'))).toEqual(['Schooling', 'Job']);
      await chooseText(fixture, select(stage(0), '#bkg1'), 'Farm');
      expect(optionTexts(select(stage(1), '#bkg2'))).toEqual(['Schooling']);
    });

    it.each([50, -50])('keeps a signed %i XP life event out of the spending pool', async amount => {
      await finishStageZero();
      await chooseText(fixture, select(stage(0), '#bkg1'), 'Manor');
      const before = component.wrapUpState.xpPool;
      const total = component.TotalExp;
      const event = component.stageOne!.rle!;
      event.restore({
        roll: amount > 0 ? 12 : 2, rerolls: 0, applyModifiers: false, accepted: true, modifiers: [],
        shares: amount > 0 ? [
          { pick: { option: 'skill:running' }, quantity: 25 },
          { pick: { option: 'attribute:might' }, quantity: 25 }
        ] : [{ pick: { option: 'attribute:might' }, quantity: amount }]
      }, message => { throw new Error(message); });
      await settle(fixture);
      expect(component.TotalExp).toBe(total + amount);
      expect(component.wrapUpState.xpPool).toBe(before);
    });

    it('suggests life-event modifiers through the current stage', async () => {
      await finishStageZero();
      expect(component.stageOne!.lifeEventModifiers).toEqual([]);
      await chooseText(fixture, select(stage(0), '#bkg1'), 'Manor');
      expect(component.stageOne!.lifeEventModifiers).toEqual([{ label: 'Privileged upbringing', value: 1 }]);
      expect(stage(0).querySelector('.modifier-list')?.textContent).toContain('Privileged upbringing (+1)');
    });

    it('does not apply a later repeat penalty to an earlier roll', async () => {
      await type(fixture, '#startingAge', '28', 'change');
      await finishChildhood();
      for (const index of [2, 3]) {
        component.stage4Offer.add();
        await settle(fixture);
        await chooseText(fixture, select(stage(index), '#bkg4'), 'Job');
        await chooseText(fixture, select(stage(index), '#bkgopt4'), 'Night shift');
        await acceptLifeEvent(stage(index));
      }
      expect(stage(2).querySelector('.modifier-list')?.textContent).not.toContain('Repeated stage 4');
      expect(stage(3).querySelector('.modifier-list')?.textContent).toContain('Repeated stage 4 (-1)');
    });
  });

  describe('real-life stages', () => {
    beforeEach(setupCharacter);

    it('adds real-life stages after childhood, one at a time', async () => {
      await finishChildhood();
      expect(component.stageTwo?.affYear).toBe(92);
      expect(component.canAddRealLifeStage).toBe(true);
      one<HTMLInputElement>(fixture, 'input[title="AddStage4"]').click();
      await settle(fixture);
      expect(component.RealLife.map(entry => entry.stage)).toEqual([4]);
      expect(stage(2).querySelector('.stage-timeline')?.textContent).toContain('Start year: 92');
      expect(one<HTMLInputElement>(fixture, 'input[title="AddStage3"]').disabled).toBe(true);

      await chooseText(fixture, select(stage(2), '#bkg4'), 'Job');
      await chooseText(fixture, select(stage(2), '#bkgopt4'), 'Night shift');
      await acceptLifeEvent(stage(2));
      expect(one<HTMLInputElement>(fixture, 'input[title="AddStage3"]').disabled).toBe(false);
      expect(component.grantedTags).toEqual([
        'module-1:manor', 'upbringing:privileged', 'stage:1', 'module-2:schooling', 'stage:2', 'module-4:job', 'stage:4'
      ]);
      expect(component.TotalExp).toBe(175 + 50 + 25 + 30 + 10);

      one<HTMLInputElement>(fixture, 'input[title="Remove"]').click();
      await settle(fixture);
      expect(component.RealLife).toEqual([]);
    });

    it('drops the real-life stages when stage 2 changes', async () => {
      await finishChildhood();
      one<HTMLInputElement>(fixture, 'input[title="AddStage3"]').click();
      await settle(fixture);
      expect(all(fixture, 'app-stage3').length).toBe(1);
      await chooseText(fixture, select(stage(1), '#bkg2'), 'Job');
      expect(component.RealLife).toEqual([]);
    });

    it('offers only the real-life stage types that fit', async () => {
      await finishChildhood();
      await setCampaignYear(95);
      expect(all(fixture, 'input[title="AddStage3"]')).toHaveLength(1);
      expect(all(fixture, 'input[title="AddStage4"]')).toHaveLength(0);
      component.stage4Offer.add();
      expect(component.RealLife).toHaveLength(0);
    });

    it('requires a specified next stage before allowing wrap-up', async () => {
      await finishChildhood();
      vi.spyOn(component.stageTwo!, 'nextStage', 'get').mockReturnValue(4);
      expect(component.stage3Offer.available).toBe(false);
      const offer = component.stage4Offer;
      expect(offer.available).toBe(true);
      await setCampaignYear(93);
      expect(offer.available).toBe(false);
      offer.add();
      expect(component.RealLife).toHaveLength(0);
      expect(component.readyForWrapupStep).toBe(false);
    });

    it('reports a saved stage that violates the required sequence', async () => {
      await finishChildhood();
      const saved = component.snapshot()!;
      saved.stages.push({ stage: 3, school: 'school:academy', fields: [], experience: { or: [], params: [], picks: [], shares: [] }, lifeEvent: { roll: 7, rerolls: 0, applyModifiers: true, accepted: false, modifiers: [], shares: [] } });
      vi.spyOn(component.stageTwo!, 'nextStage', 'get').mockReturnValue(4);
      expect(component.restore(saved).join()).toContain('Stage 4 must immediately follow');
      expect(component.RealLife).toEqual([]);
    });
  });

  describe('wrap-up eligibility', () => {
    beforeEach(setupCharacter);

    it('offers Wrap-up after childhood even when another stage fits', async () => {
      await setCampaignYear(3076);
      await type(fixture, '#startingAge', '17', 'change');
      await finishChildhood();
      expect(component.canAddRealLifeStage).toBe(true);
      expect(component.readyForWrapupStep).toBe(true);
      one<HTMLInputElement>(fixture, 'input[title="Wrapup"]').click();
      await settle(fixture);
      expect(component.tabs.wrapup.active).toBe(true);
    });
  });

  describe('training and eligibility', () => {
    beforeEach(setupCharacter);

    it('requires an explicit officer choice for Officer Training and restores the selected track', async () => {
      await setCampaignYear(3076);
      await type(fixture, '#startingAge', '13', 'change');
      await finishChildhood();
      const tags = vi.spyOn(component.stageTwo!, 'grantedTags', 'get').mockReturnValue(['field:officer-training']);
      vi.spyOn(component, 'rankLevel', 'get').mockReturnValue(4);
      component.tabs.stages.select();
      await settle(fixture);
      expect(component.readyForWrapupStep).toBe(false);
      await chooseText(fixture, '#rank-track', 'Enlisted');
      expect(component.rank.grade).toBe('E4');
      expect(component.readyForWrapupStep).toBe(false);
      await chooseText(fixture, '#rank-track', 'Officer');
      expect(component.rank.grade).toBe('O1');
      expect(component.readyForWrapupStep).toBe(true);
      expect(component.grantedTags).toContain('rank:officer');
      const saved = component.snapshot()!;
      expect(saved.rankTrack).toBe('officer');
      await chooseText(fixture, '#rank-track', 'Enlisted');
      expect(component.character.rankTrack).toBe('enlisted');
      expect(component.restore(saved)).toEqual([]);
      expect(component.character.rankTrack).toBe('officer');
      const original = component.character;
      component.character = new Character({ Option: Option.Create });
      expect(component.grantedTags).not.toContain('rank:officer');
      component.character = original;
      expect(component.grantedTags).toContain('rank:officer');
      tags.mockReturnValue([]);
      expect(component.readyForWrapupStep).toBe(false);
    });

    it('opens Wrap-up when time remains but no eligible next stage fits', async () => {
      await setCampaignYear(3076);
      await type(fixture, '#startingAge', '13', 'change');
      await finishChildhood();
      expect(component.stageTwo?.affYear).toBe(3075);
      expect(all(fixture, 'input[title="AddStage3"], input[title="AddStage4"]')).toHaveLength(0);
      one<HTMLInputElement>(fixture, 'input[title="Wrapup"]').click();
      await settle(fixture);
      expect(component.tabs.wrapup.active).toBe(true);
      const tabs = all(fixture, '.river-tab');
      tabs[0].click();
      await settle(fixture);
      expect(tabs.map(tab => tab.getAttribute('aria-selected'))).toEqual(['true', 'false']);
      expect(one<HTMLInputElement>(fixture, 'input[title="Wrapup"]').disabled).toBe(true);
      tabs[1].click();
      await settle(fixture);
      expect(tabs.map(tab => tab.getAttribute('aria-selected'))).toEqual(['false', 'true']);
      component.resetRealLife();
      expect(all(fixture, '.river-tab')).toHaveLength(0);
      expect(component.tabs.stages.active).toBe(true);
    });

    it('rejects a job ending in 3077, then accepts it when it ends at the 3076 cutoff', async () => {
      await setCampaignYear(3076);
      await type(fixture, '#startingAge', '16', 'change');
      await finishChildhood();
      expect(component.stageTwo?.affYear).toBe(3072);
      expect(all(fixture, 'input[title="AddStage3"]')).toHaveLength(1);
      expect(all(fixture, 'input[title="AddStage4"]')).toHaveLength(0);
      component.stage4Offer.add();
      expect(component.RealLife).toHaveLength(0);

      await type(fixture, '#startingAge', '17', 'change');
      expect(component.stageTwo?.affYear).toBe(3071);
      one<HTMLInputElement>(fixture, 'input[title="AddStage4"]').click();
      await settle(fixture);
      await chooseText(fixture, select(stage(2), '#bkg4'), 'Job');
      await chooseText(fixture, select(stage(2), '#bkgopt4'), 'Night shift');
      await acceptLifeEvent(stage(2));
      expect(component.latestStage?.affYear).toBe(3076);
      expect(all(fixture, 'input[title="AddStage3"], input[title="AddStage4"]')).toHaveLength(0);
      one<HTMLInputElement>(fixture, 'input[title="Wrapup"]').click();
      await settle(fixture);
      expect(component.tabs.wrapup.active).toBe(true);
      expect(component.Experience).toContainEqual({ Stat: 'trait:fortune', Quantity: 10 });
    });
  });

  describe('affiliations and stage labels', () => {
    beforeEach(setupCharacter);

    it('halves both affiliations’ XP when the character changes affiliation in stage 2', async () => {
      await finishStageZero();
      await chooseText(fixture, select(stage(0), '#bkg1'), 'Farm');
      await acceptLifeEvent(stage(0));
      await chooseText(fixture, select(stage(1), '#bkg2'), 'Schooling');
      stage(1).querySelector<HTMLInputElement>('#changeAff2')!.dispatchEvent(new Event('change'));
      await settle(fixture);
      await chooseText(fixture, select(stage(1), 'app-newaff #aff'), 'South');
      expect(component.affiliationExperience).toEqual([
        { Stat: 'attribute:might', Quantity: 50 },
        { Stat: 'skill:lore', Params: { subskill: 'north' }, Quantity: 10 },
        { Stat: 'skill:running', Quantity: 5 },
        { Stat: 'attribute:wit', Quantity: 25 }
      ]);
      expect(component.currentAffiliation?.primary.Id).toBe('affiliation:south');
      expect(component.ReqsForDisplay).toContainEqual({ Stat: 'attribute:wit', Op: '>=', Level: 2 });
    });

    it('gives the new affiliation’s XP in place of the first one’s on a change in stage 1, as the rule files set', async () => {
      await finishStageZero();
      await chooseText(fixture, select(stage(0), '#bkg1'), 'Farm');
      stage(0).querySelector<HTMLInputElement>('#changeAff1')!.dispatchEvent(new Event('change'));
      await settle(fixture);
      await chooseText(fixture, select(stage(0), 'app-newaff #aff'), 'South');
      expect(component.affiliationExperience).toEqual([{ Stat: 'attribute:wit', Quantity: 50 }]);
    });

    it('titles each stage from the rule files', async () => {
      await finishStageZero();
      expect(one(fixture, 'app-stage0 h1').textContent).toContain('Stage 0 - Arrival');
      expect(stage(0).querySelector('h1')!.textContent).toContain('Stage 1 - Small Years');
      expect(stage(0).textContent).toContain('Pick where the character grew up.');
      await chooseText(fixture, select(stage(0), '#bkg1'), 'Farm');
      await acceptLifeEvent(stage(0));
      expect(stage(1).querySelector('h1')!.textContent).toContain('Stage 2 - Growing Up');
    });
  });

  describe('saving and loading', () => {
    beforeEach(setupCharacter);

    it('persists raw wrap-up XP adjustments without duplicating them on reload', async () => {
      await finishChildhood();
      component.onWrapUpAdjustments([{ Stat: 'attribute:might', Quantity: 125, source: 'Wrap-up adjustment' }]);
      fixture.detectChanges();
      await settle(fixture);
      const saved = component.snapshot()!;
      const parsed = parseSavedCharacter(JSON.stringify(saved));
      if (!('character' in parsed)) throw new Error(parsed.problems.join());
      const { loaded, problems } = await load(parsed.character);
      expect(problems).toEqual([]);
      expect(loaded.TotalExp).toBe(component.TotalExp);
      expect(loaded.snapshot()).toEqual(saved);
    });

    it('keeps an overlong saved module editable without allowing Wrap-up', async () => {
      await finishChildhood();
      component.stage4Offer.add();
      await settle(fixture);
      await chooseText(fixture, select(stage(2), '#bkg4'), 'Job');
      await chooseText(fixture, select(stage(2), '#bkgopt4'), 'Night shift');
      await acceptLifeEvent(stage(2));
      const saved = component.snapshot()!;
      saved.vitals.startingYear = 93;
      saved.vitals.startingAge = 13;
      const { loaded, problems } = await load(saved);
      expect(loaded.snapshot()?.stages[2]).toMatchObject(saved.stages[2]);
      expect(loaded.readyForWrapupStep).toBe(false);
      expect(problems.join(' ')).toContain('campaign start year');
    });

    it('saves every choice by its ID and loads them into a new form', async () => {
      await finishChildhood();
      one<HTMLInputElement>(fixture, 'input[title="AddStage4"]').click();
      await settle(fixture);
      await chooseText(fixture, select(stage(2), '#bkg4'), 'Job');
      await chooseText(fixture, select(stage(2), '#bkgopt4'), 'Night shift');
      await acceptLifeEvent(stage(2));

      const saved = component.snapshot()!;
      expect(saved.stage0.affiliation).toMatchObject({ affiliation: 'affiliation:north' });
      expect(saved.stages.map(entry => entry.stage)).toEqual([1, 2, 4]);
      const parsed = parseSavedCharacter(JSON.stringify(saved));
      expect(parsed).toEqual({ character: saved });

      const { loaded, problems } = await load(saved);
      expect(problems).toEqual([]);
      expect(loaded.snapshot()).toEqual(saved);
      expect(loaded.TotalExp).toBe(component.TotalExp);
      expect(loaded.Experience).toEqual(component.Experience);
      expect(loaded.grantedTags).toEqual(component.grantedTags);
      expect(loaded.ReqsForDisplay).toEqual(component.ReqsForDisplay);
      expect(loaded.RealLife.map(entry => entry.stage)).toEqual([4]);
    });

    it('loads a change of affiliation', async () => {
      await finishStageZero();
      await chooseText(fixture, select(stage(0), '#bkg1'), 'Farm');
      stage(0).querySelector<HTMLInputElement>('#changeAff1')!.dispatchEvent(new Event('change'));
      await settle(fixture);
      await chooseText(fixture, select(stage(0), 'app-newaff #aff'), 'South');
      const saved = component.snapshot()!;
      expect(saved.stages[0].newAffiliation?.affiliation).toBe('affiliation:south');

      const { loaded, problems } = await load(saved);
      expect(problems).toEqual([]);
      expect(loaded.snapshot()).toEqual(saved);
      expect(loaded.affiliationExperience).toEqual(component.affiliationExperience);
    });

    it('reports a choice the rules no longer offer, and stops at that stage', async () => {
      await finishChildhood();
      const saved = component.snapshot()!;
      const [first, second] = saved.stages;
      if (first.stage === 3) throw new Error('Stage 1 is a module stage');
      const changed: SavedCharacter = { ...saved, stages: [{ ...first, module: 'module-1:castle' }, second] };
      const { loaded, problems } = await load(changed);
      expect(problems).toEqual([
        "Stage 1 - Small Years: the background 'module-1:castle' isn't offered",
        'The remaining 1 stage(s) couldn\u2019t be loaded, since the one before isn\u2019t complete.'
      ]);
      expect(loaded.stageOne?.hasSelection).toBe(false);
    });
  });
}

describe('birth phenotype persistence', () => {
  it('reloads raw purchased XP and zero-XP identity without applying the modifier or refund twice', async () => {
    const files = phenotypeWorld([
      { From: 1, Add: { Label: 'Custom', Attributes: { 'attribute:might': { Modifier: 2, Minimum: 1, Maximum: 9 } } } }
    ]);
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(files)] });
    const first = await newCharacter();
    await chooseText(first, 'app-stage0 #aff', 'North');
    await chooseText(first, 'app-stage0 #subaff', 'Coast');
    await chooseText(first, 'app-stage0 li.lang select', 'Northern');
    await chooseText(first, '#birth-phenotype', 'Custom');
    first.componentInstance.onWrapUpAdjustments([{ Stat: 'attribute:might', Quantity: 75, source: 'Wrap-up adjustment' }]);
    await settle(first);
    const saved = first.componentInstance.snapshot()!;
    expect(saved.stage0.phenotype).toBe('custom');
    expect(saved.adjustments).toEqual([{ Stat: 'attribute:might', Quantity: 75, source: 'Wrap-up adjustment' }]);
    const parsed = parseSavedCharacter(JSON.stringify(saved));
    if (!('character' in parsed)) throw new Error(parsed.problems.join());
    const second = await newCharacter();
    expect(second.componentInstance.restore(parsed.character)).toEqual([]);
    await settle(second);
    expect(second.componentInstance.snapshot()).toMatchObject({ stage0: saved.stage0, adjustments: saved.adjustments });
    expect(second.componentInstance.ledger.attributeState('attribute:might')).toMatchObject({ purchased: 2, modifier: 2, effective: 4 });
    expect(second.componentInstance.wrapUpState.xpPool).toBe(first.componentInstance.wrapUpState.xpPool);
  });
});
