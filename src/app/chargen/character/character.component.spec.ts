import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bundledRules } from '../../rules-engine/rules-files';
import { SourcedAward, WrapUpStepComponent } from '../stages/wrap-up-step/wrap-up-step.component';
import { AppModule } from '../../app.module';
import { Character, Option } from '../../character/character';
import { provideTestRules, testWorld, year } from '../../rules-engine/testing/fixtures';
import { all, choose, chooseText, one, optionTexts, settle, type } from '../../testing/dom';
import { RngService } from '../../utils/rng.service';
import { CharacterComponent } from './character.component';
import { SavedCharacter, parseSavedCharacter } from '../../character/saved';
import { QueryList } from '@angular/core';
import { Stage3Component } from '../stages/stage3/stage3.component';
import { availableModules, civilianJobFieldMatches, ModuleStageComponent } from '../stages/module-stage/module-stage.component';
import { applicable } from '../../rules-engine/experience';
import { RulesService } from '../../rules-engine/rules.service';

async function fillChoices(fixture: ComponentFixture<CharacterComponent>, host: Element) {
  for (let i = 0; i < 30; i++) {
    const clanService = host.querySelector<HTMLInputElement>('input.clan-service:not(:checked)');
    if (clanService) {
      clanService.checked = true;
      clanService.dispatchEvent(new Event('change'));
      await settle(fixture);
      continue;
    }
    const input = [...host.querySelectorAll<HTMLInputElement>('input[type="text"]')].find(item => !item.value);
    if (input) { await type(fixture, input, 'Test'); continue; }
    const select = [...host.querySelectorAll<HTMLSelectElement>('select[title="or"], app-stat-choice select')].find(item => item.selectedIndex <= 0 && [...item.options].some((option, index) => index > 0 && !option.disabled));
    if (select) { await choose(fixture, select, [...select.options].findIndex((option, index) => index > 0 && !option.disabled)); continue; }
    break;
  }
}

describe('Free Rasalhague character persistence', () => {
  it.each(['Ghost Bear Dominion', 'Clan War Expatriate'])('restores %s and resolves both faction packages', async origin => {
    let die = 0;
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(bundledRules), { provide: RngService, useValue: { Roll: () => (die++ % 2) + 3 } }] });
    const create = async () => {
      const fixture = TestBed.createComponent(CharacterComponent);
      fixture.componentRef.setInput('character', new Character({ Option: Option.Create }));
      await settle(fixture);
      return fixture;
    };
    const fixture = await create();
    await type(fixture, '#startingYear', '3100', 'change');
    await type(fixture, '#startingAge', '24', 'change');
    await chooseText(fixture, 'app-stage0 #aff', 'Free Rasalhague Republic');
    await chooseText(fixture, 'app-stage0 #subaff', origin);
    await fillChoices(fixture, one(fixture, 'app-stage0'));
    expect(fixture.componentInstance.stageZero!.grantedTags).not.toContain('location:clan');
    const dominion = origin === 'Ghost Bear Dominion';
    expect(optionTexts(one(fixture, '#bkg1')).includes('Nobility')).toBe(!dominion);
    for (const stage of [1, 2]) {
      const host = all(fixture, 'app-module-stage')[stage - 1];
      if (stage === 2) expect(fixture.componentInstance.stageTwo!.modules.some(m => m.Id === 'module-2:clan-apprenticeship')).toBe(dominion);
      await chooseText(fixture, host.querySelector<HTMLSelectElement>('#bkg' + stage)!, 'Farm');
      await fillChoices(fixture, host);
      host.querySelector<HTMLInputElement>('#accept')!.click();
      await settle(fixture);
      await fillChoices(fixture, host);
    }
    fixture.componentInstance.addRealLife(4);
    await settle(fixture);
    await chooseText(fixture, '#bkg4', 'Guerilla Insurgent');
    const saved = fixture.componentInstance.snapshot()!;
    const awards = structuredClone(fixture.componentInstance.Experience);
    const total = fixture.componentInstance.TotalExp;
    const parsed = parseSavedCharacter(JSON.stringify(saved));
    if ('problems' in parsed) throw Error(parsed.problems.join('; '));
    const loaded = await create();
    expect(loaded.componentInstance.restore(parsed.character)).toEqual([]);
    await settle(loaded);
    expect(loaded.componentInstance.snapshot()).toEqual(saved);
    expect(loaded.componentInstance.Experience).toEqual(awards);
    expect(loaded.componentInstance.TotalExp).toEqual(total);
    const stage = loaded.componentInstance.realLife!.last as ModuleStageComponent;
    expect(stage.moduleExperience).toContainEqual({ Stat: 'trait:prosthetic', Quantity: 50 });
    const rules = TestBed.inject(RulesService);
    const options = (context: typeof stage.context) => availableModules(rules, rules.year(3092)!, 4, context, {});
    expect(options(stage.context).some(m => m.Id === 'module-4:covert-operations')).toBe(false);
    const trained = { ...stage.context, tags: [...stage.context.tags, 'school:police-academy' as const] };
    const covert = options(trained).find(m => m.Id === 'module-4:covert-operations')!;
    expect(applicable(covert.Experience, trained)).toContainEqual({ Stat: 'trait:alternative-id', Quantity: 35 });
    // The Independent/Mercenary destination is still a planned tag.
    const mercenary = { primary: { ...stage.affiliation.primary, Id: 'affiliation:independent-mercenary' as const } };
    const penalty = { Stat: 'trait:reputation', Quantity: -100 };
    expect(loaded.componentInstance.affiliationExperience).not.toContainEqual(penalty);
    vi.spyOn(stage, 'currentAffiliation', 'get').mockReturnValue(mercenary);
    expect(loaded.componentInstance.affiliationExperience).toContainEqual(penalty);
  });
});

describe('bundled Sibko career character persistence', () => {
  async function startSibko(caste: string) {
    const fixture = TestBed.createComponent(CharacterComponent);
    fixture.componentRef.setInput('character', new Character({ Option: Option.Create }));
    await settle(fixture);
    await type(fixture, '#startingYear', '3100', 'change');
    await type(fixture, '#startingAge', '24', 'change');
    await chooseText(fixture, 'app-stage0 #aff', 'Inner Sphere Clans');
    await chooseText(fixture, 'app-stage0 #subaff', "Hell's Horses");
    await chooseText(fixture, 'app-stage0 #caste', caste);
    const fill = (host: Element) => fillChoices(fixture, host);
    await fill(one(fixture, 'app-stage0'));
    await settle(fixture);
    expect(fixture.componentInstance.stageZero?.currentAffiliation?.primary.Id).toBe('affiliation:invading-clan');
    expect(fixture.componentInstance.stageZero?.isComplete).toBe(true);
    await chooseText(fixture, 'app-module-stage #bkg1', 'Farm');
    const first = all(fixture, 'app-module-stage')[0];
    await fill(first);
    one<HTMLInputElement>(fixture, 'app-module-stage #accept').click();
    await settle(fixture);
    await fill(first);
    expect(fixture.componentInstance.stageOne?.isComplete).toBe(true);
    const second = all(fixture, 'app-module-stage')[1];
    await chooseText(fixture, second.querySelector<HTMLSelectElement>('#bkg2')!, 'Freeborn Sibko');
    await chooseText(fixture, second.querySelector<HTMLSelectElement>('#bkgopt2')!, 'Cavalry');
    await fill(second);
    second.querySelector<HTMLInputElement>('#accept')!.click();
    await settle(fixture);
    await fill(second);
    expect(fixture.componentInstance.stageTwo?.isComplete).toBe(true);
    expect(fixture.componentInstance.stageTwo?.fieldRebate).toBe(86);
    expect(fixture.componentInstance.stageTwo?.acquiredFieldGroups.map(group => group.id)).toContain('field:clan-cavalry');
    fixture.componentInstance.addRealLife(4);
    await settle(fixture);
    return fixture;
  }

  it('restores Cloister picks from both Basic Training and Cavalry', async () => {
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(bundledRules)] });
    const fixture = await startSibko('Warrior (Other)');
    const host = all(fixture, 'app-module-stage')[2];
    await chooseText(fixture, host.querySelector<HTMLSelectElement>('#bkg4')!, 'Cloister Training');
    await fillChoices(fixture, host);
    const stage = fixture.componentInstance.realLife!.last as ModuleStageComponent;
    const picks = [{ option: 'skill:martial-arts' }, { option: 'skill:artillery' },
      { option: 'skill:driving', params: { subskill: 'ground' } }];
    stage.exp!.pickChoices.last.restore(picks, message => { throw new Error(message); });
    await settle(fixture);
    expect(stage.clanWarriorPicksSatisfied).toBe(true);
    const saved = parseSavedCharacter(JSON.stringify(fixture.componentInstance.snapshot()));
    if (!('character' in saved)) throw new Error(saved.problems.join());
    const loaded = TestBed.createComponent(CharacterComponent);
    loaded.componentRef.setInput('character', new Character({ Option: Option.Create }));
    await settle(loaded);
    expect(loaded.componentInstance.restore(saved.character)).toEqual([]);
    await settle(loaded);
    const restored = loaded.componentInstance.realLife!.last as ModuleStageComponent;
    expect(restored.modulePickFields).toHaveLength(1);
    expect(restored.exp!.pickChoices.last.snapshot()).toEqual(picks);
    expect(restored.exp!.pickChoices.last.experience).toEqual([
      { Stat: 'skill:martial-arts', Quantity: 25 }, { Stat: 'skill:artillery', Quantity: 25 },
      { Stat: 'skill:driving', Params: { subskill: 'ground' }, Quantity: 25 }
    ]);
  }, 30000);

  it('restores choice-bearing Sibko Fields before Civilian Job and Tour of Duty', async () => {
    let die = 0;
    const files = structuredClone(bundledRules);
    const farm = files.modules.Modules.find(item => item.Id === 'module-1:farm')!.Timeline[0];
    if (!('Add' in farm)) throw new Error('missing Farm module');
    farm.Add.Tags = [...(farm.Add.Tags ?? []), 'residence:solaris-vii'];
    // Keep the fixture's full multi-stage path within the campaign cutoff.
    for (const event of files.modules.Modules.find(item => item.Id === 'module-4:solaris-insider')!.Timeline)
      if ('Add' in event) event.Add.Duration = 2;
    for (const event of files.modules.Modules.find(item => item.Id === 'module-4:to-serve-and-protect')!.Timeline)
      if ('Add' in event) event.Add.Duration = 2;
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(files), { provide: RngService, useValue: { Roll: () => (die++ % 2) + 3 } }] });
    let fixture = await startSibko('Merchant');
    const fill = (host: Element) => fillChoices(fixture, host);
    const jobHost = all(fixture, 'app-module-stage')[2];
    await chooseText(fixture, jobHost.querySelector<HTMLSelectElement>('#bkg4')!, 'Civilian Job');
    await fill(jobHost);
    jobHost.querySelector<HTMLInputElement>('#accept')!.click();
    await settle(fixture);
    await fill(jobHost);
    const job = fixture.componentInstance.realLife!.last as ModuleStageComponent;
    expect(job.civilianJobFieldSatisfied).toBe(true);
    expect(job.exp!.pickChoices.last.pickers.first.options.map(ref => ref.Stat)).not.toContain('skill:negotiation');
    const validPicks = [
      { option: 'skill:artillery' }, { option: 'skill:driving', params: { subskill: 'ground' } },
      { option: 'skill:gunnery', params: { subskill: 'ground' } }, { option: 'skill:sensor-operations' }
    ];
    const reports: string[] = [];
    job.exp!.pickChoices.last.restore(validPicks, issue => reports.push(issue));
    await settle(fixture);
    expect(reports).toEqual([]);
    expect(job.civilianJobFieldSatisfied).toBe(true);
    expect(job.isComplete).toBe(true);
    const saved = fixture.componentInstance.snapshot()!;
    const parsed = parseSavedCharacter(JSON.stringify(saved));
    if (!('character' in parsed)) throw new Error(parsed.problems.join());
    const loaded = TestBed.createComponent(CharacterComponent);
    loaded.componentRef.setInput('character', new Character({ Option: Option.Create }));
    await settle(loaded);
    expect(loaded.componentInstance.restore(parsed.character)).toEqual([]);
    await settle(loaded);
    const restored = loaded.componentInstance.realLife!.last as ModuleStageComponent;
    expect(loaded.componentInstance.snapshot()).toEqual(saved);
    expect(restored.isComplete).toBe(true);
    expect(restored.civilianJobFieldSatisfied).toBe(true);
    expect(restored.careerFieldSkills).toEqual(job.careerFieldSkills);
    expect(restored.previousTags).toContain('module-2:freeborn-sibko');
    expect(restored.exp!.pickChoices.last.snapshot()).toEqual(validPicks);
    restored.exp!.pickChoices.last.restore([{ option: 'skill:small-arms' }, ...validPicks.slice(1)], issue => reports.push(issue));
    await settle(loaded);
    expect(reports.splice(0)).toContainEqual(expect.stringContaining('no longer offered'));
    expect(restored.civilianJobFieldSatisfied).toBe(false);
    expect(restored.isComplete).toBe(false);

    const host = all(loaded, 'app-module-stage')[2];
    await chooseText(loaded, host.querySelector<HTMLSelectElement>('#bkg4')!, 'Clan Warrior Washout');
    await chooseText(loaded, host.querySelector<HTMLSelectElement>('#bkgopt4')!, 'Merchant Caste');
    await fillChoices(loaded, host);
    restored.exp!.pickChoices.last.restore(validPicks.slice(0, 2), message => { throw new Error(message); });
    await settle(loaded);
    const washoutSave = parseSavedCharacter(JSON.stringify(loaded.componentInstance.snapshot()));
    if (!('character' in washoutSave)) throw new Error(washoutSave.problems.join());
    const washoutView = TestBed.createComponent(CharacterComponent);
    washoutView.componentRef.setInput('character', new Character({ Option: Option.Create }));
    await settle(washoutView);
    expect(washoutView.componentInstance.restore(washoutSave.character)).toEqual([]);
    await settle(washoutView);
    const losses = (washoutView.componentInstance.realLife!.last as ModuleStageComponent).exp!.pickChoices.last;
    expect(losses.snapshot()).toEqual(validPicks.slice(0, 2));
    expect(losses.experience).toEqual([
      { Stat: 'skill:artillery', Quantity: -30 },
      { Stat: 'skill:driving', Params: { subskill: 'ground' }, Quantity: -30 }
    ]);
    expect(losses.pickers.first.options.map(skill => skill.Stat)).not.toContain('skill:martial-arts');
    washoutView.destroy();

    fixture.componentInstance.removeRealLife();
    fixture.componentInstance.addRealLife(4);
    await settle(fixture);
    const tourHost = all(fixture, 'app-module-stage')[2];
    await chooseText(fixture, tourHost.querySelector<HTMLSelectElement>('#bkg4')!, 'Tour of Duty');
    await chooseText(fixture, tourHost.querySelector<HTMLSelectElement>('#bkgopt4')!, 'Clan Tour');
    const tour = fixture.componentInstance.realLife!.last as ModuleStageComponent;
    tour.changeTourSkillCount(2);
    await settle(fixture);
    await fill(tourHost);
    tourHost.querySelector<HTMLInputElement>('#accept')!.click();
    await settle(fixture);
    await fill(tourHost);
    const tourPicks = [validPicks[0], validPicks[1]];
    tour.optionalexp!.pickChoices.last.restore(tourPicks, issue => reports.push(issue));
    await settle(fixture);
    expect(tour.tourSkillPicksSatisfied).toBe(true);
    expect(tour.isComplete).toBe(true);
    const tourSaved = fixture.componentInstance.snapshot()!;
    const tourParsed = parseSavedCharacter(JSON.stringify(tourSaved));
    if (!('character' in tourParsed)) throw new Error(tourParsed.problems.join());
    const tourLoaded = TestBed.createComponent(CharacterComponent);
    tourLoaded.componentRef.setInput('character', new Character({ Option: Option.Create }));
    await settle(tourLoaded);
    expect(tourLoaded.componentInstance.restore(tourParsed.character)).toEqual([]);
    await settle(tourLoaded);
    const restoredTour = tourLoaded.componentInstance.realLife!.last as ModuleStageComponent;
    expect(tourLoaded.componentInstance.snapshot()).toEqual(tourSaved);
    expect(restoredTour.effectiveTourSkillCount).toBe(2);
    expect(restoredTour.tourSkillPicksSatisfied).toBe(true);
    restoredTour.optionalexp!.pickChoices.last.restore([{ option: 'skill:negotiation' }, validPicks[1]], issue => reports.push(issue));
    await settle(tourLoaded);
    expect(reports.splice(0)).toEqual([expect.stringContaining('skill:negotiation')]);
    expect(restoredTour.tourSkillPicksSatisfied).toBe(false);
    expect(restoredTour.isComplete).toBe(false);
    const legacy = structuredClone(tourSaved);
    const legacyTour = legacy.stages[2];
    if (legacyTour.stage === 3) throw new Error('expected Tour of Duty');
    delete legacyTour.tourSkillCount;
    const old = TestBed.createComponent(CharacterComponent);
    old.componentRef.setInput('character', new Character({ Option: Option.Create }));
    await settle(old);
    expect(old.componentInstance.restore(legacy)).toEqual([]);
    await settle(old);
    const oldTour = old.componentInstance.realLife!.last as ModuleStageComponent;
    expect(oldTour.effectiveTourSkillCount).toBe(10);
    expect(oldTour.optionalexp!.pickChoices.last.snapshot().slice(0, 2)).toEqual(tourPicks);
    expect(oldTour.isComplete).toBe(false);

    fixture.componentInstance.removeRealLife();
    fixture.componentInstance.addRealLife(4);
    await settle(fixture);
    const solarisHost = all(fixture, 'app-module-stage')[2];
    await chooseText(fixture, solarisHost.querySelector<HTMLSelectElement>('#bkg4')!, 'Solaris VII Games');
    await fill(solarisHost);
    solarisHost.querySelector<HTMLInputElement>('#accept')!.click();
    await settle(fixture);
    await fill(solarisHost);
    const solaris = fixture.componentInstance.realLife!.last as ModuleStageComponent;
    const solarisPicks = [...validPicks, { option: 'skill:martial-arts' }, { option: 'skill:melee-weapons' }];
    solaris.exp!.pickChoices.last.restore(solarisPicks, issue => reports.push(issue));
    await settle(fixture);
    expect(solaris.solarisFieldPicksSatisfied).toBe(true);
    expect(solaris.clanServiceConfirmed).toBe(true);
    expect(solaris.isComplete).toBe(true);
    fixture.componentInstance.addRealLife(4);
    await settle(fixture);
    const repeatHost = all(fixture, 'app-module-stage')[3];
    await chooseText(fixture, repeatHost.querySelector<HTMLSelectElement>('#bkg4')!, 'Solaris VII Games');
    await fill(repeatHost);
    repeatHost.querySelector<HTMLInputElement>('#accept')!.click();
    await settle(fixture);
    await fill(repeatHost);
    const repeat = fixture.componentInstance.realLife!.last as ModuleStageComponent;
    repeat.exp!.pickChoices.last.restore(solarisPicks, issue => reports.push(issue));
    await settle(fixture);
    expect(repeat.moduleExperience).toContainEqual({ Stat: 'trait:in-for-life', Quantity: -150 });
    expect(repeat.isComplete).toBe(true);
    const solarisSaved = fixture.componentInstance.snapshot()!;
    const solarisLoaded = TestBed.createComponent(CharacterComponent);
    solarisLoaded.componentRef.setInput('character', new Character({ Option: Option.Create }));
    await settle(solarisLoaded);
    expect(solarisLoaded.componentInstance.restore(solarisSaved)).toEqual([]);
    await settle(solarisLoaded);
    expect(solarisLoaded.componentInstance.snapshot()).toEqual(solarisSaved);
    const restoredRepeat = solarisLoaded.componentInstance.realLife!.last as ModuleStageComponent;
    expect(restoredRepeat.moduleExperience).toContainEqual({ Stat: 'trait:in-for-life', Quantity: -150 });
    expect(restoredRepeat.moduleExperience).toContainEqual({
      Set: { Options: [{ AnyOf: 'attribute' }, { AnyOf: 'trait' }, { AnyOf: 'skill' }] }, Quantity: 125
    });
    expect(restoredRepeat.solarisFieldPicksSatisfied).toBe(true);
    restoredRepeat.exp!.pickChoices.last.restore([{ option: 'skill:negotiation' }, ...solarisPicks.slice(1)], issue => reports.push(issue));
    await settle(solarisLoaded);
    expect(restoredRepeat.solarisFieldPicksSatisfied).toBe(false);
    const originalTags = restoredRepeat.priorTags;
    const originalIds = restoredRepeat.careerFieldIds;
    const originalSkills = restoredRepeat.careerFieldSkills;
    restoredRepeat.priorTags = [...restoredRepeat.priorTags, 'field:officer-training'];
    restoredRepeat.careerFieldIds = [...restoredRepeat.careerFieldIds, 'field:officer-training'];
    restoredRepeat.careerFieldSkills = [...restoredRepeat.careerFieldSkills, [{ Stat: 'skill:negotiation' }]];
    expect(restoredRepeat.solarisFieldProvenanceComplete).toBe(true);
    expect(restoredRepeat.solarisFieldPicksSatisfied).toBe(false);
    restoredRepeat.priorTags = [...restoredRepeat.priorTags, 'field:engineer'];
    expect(restoredRepeat.solarisFieldProvenanceComplete).toBe(false);
    expect(restoredRepeat.exp!.pickChoices.last.snapshot()[0]).toEqual({});
    expect(restoredRepeat.modulePickFields).toBeUndefined();
    expect(restoredRepeat.solarisFieldPicksSatisfied).toBe(false);
    restoredRepeat.priorTags = originalTags;
    restoredRepeat.careerFieldIds = originalIds;
    restoredRepeat.careerFieldSkills = originalSkills;
    solarisLoaded.detectChanges(false);
    fixture = TestBed.createComponent(CharacterComponent);
    fixture.componentRef.setInput('character', new Character({ Option: Option.Create }));
    await settle(fixture);
    expect(fixture.componentInstance.restore({ ...tourSaved, stages: tourSaved.stages.slice(0, 2) })).toEqual([]);
    await settle(fixture);
    fixture.componentInstance.addRealLife(4);
    await settle(fixture);
    const insiderHost = all(fixture, 'app-module-stage')[2];
    await chooseText(fixture, insiderHost.querySelector<HTMLSelectElement>('#bkg4')!, 'Solaris Insider');
    await fill(insiderHost);
    insiderHost.querySelector<HTMLInputElement>('#accept')!.click();
    await settle(fixture);
    await fill(insiderHost);
    const insider = fixture.componentInstance.realLife!.last as ModuleStageComponent;
    const insiderPicks = [{ option: 'skill:protocol', params: { subskill: 'Solaris VII' } },
      ...['administration', 'leadership', 'negotiation', 'training', 'sensor-operations'].map(id => ({ option: `skill:${id}` }))];
    const insiderPicker = insider.exp!.pickChoices.last;
    insiderPicker.restore(insiderPicks, issue => reports.push(issue));
    await settle(fixture);
    expect(insider.insiderFieldPicksSatisfied).toBe(true);
    expect(insider.isComplete).toBe(true);
    const insiderSaved = fixture.componentInstance.snapshot()!;
    const insiderLoaded = TestBed.createComponent(CharacterComponent);
    insiderLoaded.componentRef.setInput('character', new Character({ Option: Option.Create }));
    await settle(insiderLoaded);
    expect(insiderLoaded.componentInstance.restore(insiderSaved)).toEqual([]);
    await settle(insiderLoaded);
    expect(insiderLoaded.componentInstance.snapshot()).toEqual(insiderSaved);
    const restoredInsider = insiderLoaded.componentInstance.realLife!.last as ModuleStageComponent;
    expect(restoredInsider.insiderFieldPicksSatisfied).toBe(true);
    expect(restoredInsider.exp!.pickChoices.last.experience[0]).toEqual({
      Stat: 'skill:protocol', Params: { subskill: 'Solaris VII' }, Quantity: 25
    });
    fixture.componentInstance.addRealLife(4);
    await settle(fixture);
    const merchantHost = all(fixture, 'app-module-stage').at(-1)!;
    await chooseText(fixture, merchantHost.querySelector<HTMLSelectElement>('#bkg4')!, 'Merchant');
    await chooseText(fixture, merchantHost.querySelector<HTMLSelectElement>('#bkgopt4')!, 'Free Trader');
    await fill(merchantHost);
    merchantHost.querySelector<HTMLInputElement>('#accept')!.click();
    await settle(fixture);
    await fill(merchantHost);
    const trader = fixture.componentInstance.realLife!.last as ModuleStageComponent;
    const traderPicks = [{ option: 'skill:streetwise', params: { subskill: 'Solaris VII' } },
      { option: 'skill:technician', params: { subskill: 'jets' } },
      ...['administration', 'appraisal', 'negotiation'].map(id => ({ option: `skill:${id}` }))];
    trader.optionalexp!.pickChoices.last.restore(traderPicks, message => { throw new Error(message); });
    await settle(fixture);
    expect(trader.isComplete).toBe(true);
    const traderSave = parseSavedCharacter(JSON.stringify(fixture.componentInstance.snapshot()));
    if (!('character' in traderSave)) throw new Error(traderSave.problems.join());
    fixture.destroy();
    fixture = TestBed.createComponent(CharacterComponent);
    fixture.componentRef.setInput('character', new Character({ Option: Option.Create }));
    await settle(fixture);
    expect(fixture.componentInstance.restore(traderSave.character)).toEqual([]);
    await settle(fixture);
    const restoredTrader = fixture.componentInstance.realLife!.last as ModuleStageComponent;
    expect(restoredTrader.optionalexp!.pickChoices.last.snapshot()).toEqual(traderPicks);
    expect(restoredTrader.optionalexp!.pickChoices.last.experience.map(skill => skill.Quantity)).toEqual([20, 20, 20, 20, 20]);
    fixture.destroy();
    restoredInsider.exp!.pickChoices.last.restore([{ option: 'skill:small-arms' }, ...insiderPicks.slice(1)], issue => reports.push(issue));
    await settle(insiderLoaded);
    expect(restoredInsider.insiderFieldPicksSatisfied).toBe(false);
    fixture = TestBed.createComponent(CharacterComponent);
    fixture.componentRef.setInput('character', new Character({ Option: Option.Create }));
    await settle(fixture);
    expect(fixture.componentInstance.restore(insiderSaved)).toEqual([]);
    await settle(fixture);
    fixture.componentInstance.addRealLife(3);
    await settle(fixture);
    const schoolHost = one(fixture, 'app-stage3');
    await chooseText(fixture, schoolHost.querySelector<HTMLSelectElement>('#bkg3')!, 'Solaris Internship');
    await chooseText(fixture, schoolHost.querySelector<HTMLSelectElement>('#field-0')!, 'Communications');
    await fill(schoolHost);
    schoolHost.querySelector<HTMLInputElement>('#accept')!.click();
    await settle(fixture);
    await fill(schoolHost);
    const school = fixture.componentInstance.realLife!.last as Stage3Component;
    expect(school.isComplete).toBe(true);
    expect(school.internshipFieldSkills).toHaveLength(6);
    fixture.componentInstance.addRealLife(4);
    await settle(fixture);
    const internshipInsiderHost = all(fixture, 'app-module-stage').at(-1)!;
    await chooseText(fixture, internshipInsiderHost.querySelector<HTMLSelectElement>('#bkg4')!, 'Solaris Insider');
    await fill(internshipInsiderHost);
    internshipInsiderHost.querySelector<HTMLInputElement>('#accept')!.click();
    await settle(fixture);
    await fill(internshipInsiderHost);
    const internshipInsider = fixture.componentInstance.realLife!.last as ModuleStageComponent;
    expect(internshipInsider.moduleExperience).toContainEqual({ Stat: 'trait:in-for-life', Quantity: -100 });
    const internshipPicks = school.internshipFieldSkills.map(skill => ({ option: skill.Stat, ...(skill.Params ? { params: skill.Params as Record<string, string> } : {}) }));
    const internshipPicker = internshipInsider.exp!.pickChoices.last;
    expect(internshipPicker.pickers.first.options.map(skill => skill.Stat)).toEqual(internshipPicks.map(pick => pick.option));
    internshipPicker.restore(internshipPicks, issue => reports.push(issue));
    await settle(fixture);
    expect(internshipInsider.insiderFieldPicksSatisfied).toBe(true);
    expect(internshipInsider.isComplete).toBe(true);
    const internshipSaved = fixture.componentInstance.snapshot()!;
    const internshipLoaded = TestBed.createComponent(CharacterComponent);
    internshipLoaded.componentRef.setInput('character', new Character({ Option: Option.Create }));
    await settle(internshipLoaded);
    expect(internshipLoaded.componentInstance.restore(internshipSaved)).toEqual([]);
    await settle(internshipLoaded);
    expect(internshipLoaded.componentInstance.snapshot()).toEqual(internshipSaved);
    const restoredInternshipInsider = internshipLoaded.componentInstance.realLife!.last as ModuleStageComponent;
    expect(restoredInternshipInsider.moduleExperience).toContainEqual({ Stat: 'trait:in-for-life', Quantity: -100 });
    expect(restoredInternshipInsider.insiderFieldPicksSatisfied).toBe(true);
    expect(restoredInternshipInsider.exp!.pickChoices.last.experience).toEqual(
      school.internshipFieldSkills.map(skill => ({ ...skill, Quantity: 25 })));
    restoredInternshipInsider.internshipSkills = [];
    expect(restoredInternshipInsider.insiderFieldProvenanceComplete).toBe(false);
    expect(restoredInternshipInsider.insiderFieldPicksSatisfied).toBe(true);
    internshipLoaded.destroy();
    insiderLoaded.destroy();
    solarisLoaded.destroy();
    tourLoaded.destroy();
    loaded.destroy();
    old.destroy();
    fixture.destroy();

    fixture = TestBed.createComponent(CharacterComponent);
    fixture.componentRef.setInput('character', new Character({ Option: Option.Create }));
    await settle(fixture);
    expect(fixture.componentInstance.restore(insiderSaved)).toEqual([]);
    await settle(fixture);
    fixture.componentInstance.addRealLife(3);
    await settle(fixture);
    const policeHost = one(fixture, 'app-stage3');
    await chooseText(fixture, policeHost.querySelector<HTMLSelectElement>('#bkg3')!, 'Police Academy');
    await chooseText(fixture, policeHost.querySelector<HTMLSelectElement>('#field-0')!, 'Police Officer');
    await fill(policeHost);
    policeHost.querySelector<HTMLInputElement>('#accept')!.click();
    await settle(fixture);
    await fill(policeHost);
    const policeSchool = fixture.componentInstance.realLife!.last as Stage3Component;
    expect(policeSchool.isComplete).toBe(true);
    const policeSkills = policeSchool.acquiredFieldSkills[0];
    expect(policeSkills.length).toBeGreaterThanOrEqual(4);
    fixture.componentInstance.addRealLife(4);
    await settle(fixture);
    const serveHost = all(fixture, 'app-module-stage').at(-1)!;
    await chooseText(fixture, serveHost.querySelector<HTMLSelectElement>('#bkg4')!, 'To Serve and Protect');
    await choose(fixture, serveHost.querySelector<HTMLSelectElement>('#bkgopt4')!, 1);
    await fill(serveHost);
    serveHost.querySelector<HTMLInputElement>('#accept')!.click();
    await settle(fixture);
    await fill(serveHost);
    const serve = fixture.componentInstance.realLife!.last as ModuleStageComponent;
    const policePicks = policeSkills.slice(0, 4).map(skill => ({ option: skill.Stat, ...(skill.Params ? { params: skill.Params as Record<string, string> } : {}) }));
    const policePicker = serve.exp!.pickChoices.last;
    policePicker.selections = Array(4).fill(-1);
    policePicker.pickers.forEach(picker => { picker.selectedIndex = 0; });
    fixture.detectChanges(false);
    policePicker.restore(policePicks, issue => reports.push(issue));
    await settle(fixture);
    expect(serve.policeFieldPicksSatisfied).toBe(true);
    expect(serve.isComplete).toBe(true);
    const policeSaved = fixture.componentInstance.snapshot()!;
    const policeLoaded = TestBed.createComponent(CharacterComponent);
    policeLoaded.componentRef.setInput('character', new Character({ Option: Option.Create }));
    await settle(policeLoaded);
    expect(policeLoaded.componentInstance.restore(policeSaved)).toEqual([]);
    await settle(policeLoaded);
    expect(policeLoaded.componentInstance.snapshot()).toEqual(policeSaved);
    const restoredServe = policeLoaded.componentInstance.realLife!.last as ModuleStageComponent;
    expect(restoredServe.policeFieldPicksSatisfied).toBe(true);
    restoredServe.exp!.pickChoices.last.restore([{ option: 'skill:artillery' }, ...policePicks.slice(1)], issue => reports.push(issue));
    await settle(policeLoaded);
    expect(restoredServe.policeFieldPicksSatisfied).toBe(false);
    restoredServe.careerFieldIds = [];
    expect(restoredServe.policeFieldProvenanceComplete).toBe(false);
    expect(restoredServe.exp!.pickChoices.last.snapshot()[0]).toEqual({});
    expect(restoredServe.modulePickFields).toBeUndefined();
    expect(restoredServe.policeFieldPicksSatisfied).toBe(false);
  }, 120000);
});

describe('CharacterComponent resolved core experience', () => {
  it('carries an earlier module Field to Civilian Job without using later Fields', () => {
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(bundledRules)] });
    const character = TestBed.createComponent(CharacterComponent).componentInstance;
    const sibko = TestBed.createComponent(ModuleStageComponent).componentInstance;
    const civilian = TestBed.createComponent(ModuleStageComponent).componentInstance;
    const later = TestBed.createComponent(ModuleStageComponent).componentInstance;
    const skills = [
      { Stat: 'skill:artillery' as const, Quantity: 50 },
      { Stat: 'skill:sensor-operations' as const, Quantity: 50 },
      { Stat: 'skill:gunnery' as const, Params: { subskill: 'land' }, Quantity: 50 },
      { Stat: 'skill:driving' as const, Params: { subskill: 'tracked' }, Quantity: 50 }
    ];
    vi.spyOn(sibko, 'acquiredFieldGroups', 'get').mockReturnValue([{ id: 'field:clan-cavalry', skills }]);
    vi.spyOn(civilian, 'acquiredFieldGroups', 'get').mockReturnValue([]);
    vi.spyOn(later, 'acquiredFieldGroups', 'get').mockReturnValue([{ id: 'field:infantry', skills: [{ Stat: 'skill:small-arms', Quantity: 50 }] }]);
    Object.assign(character, { stageTwo: sibko });
    const realLife = new QueryList<ModuleStageComponent>();
    realLife.reset([civilian, later]);
    character.realLife = realLife;
    expect(character.careerFieldIdsThrough(sibko)).toEqual(['field:clan-cavalry']);
    const fields = character.careerFieldsThrough(sibko);
    expect(civilianJobFieldMatches(skills.map(skill => ({ ...skill, Quantity: 20 })), fields)).toBe(true);
    expect(civilianJobFieldMatches([...skills.slice(0, 3), { Stat: 'skill:small-arms', Quantity: 20 }], fields)).toBe(false);
  });
  it('adds field rebates to the wrap-up pool without changing awarded skill XP', () => {
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(bundledRules)] });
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
  it('exposes the field aptitude modifier for matching character skills', () => {
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(bundledRules)] });
    const component = TestBed.createComponent(CharacterComponent).componentInstance;
    Object.assign(component, { vitals: { yearOfBirth: 3076, startingYear: 3096 } });
    const raw: SourcedAward[] = [{ Stat: 'trait:phenotype', Params: { phenotype: 'elemental' }, Quantity: 0, source: 'Birth' }];
    vi.spyOn(component as unknown as { baseAwards: SourcedAward[] }, 'baseAwards', 'get').mockReturnValue(raw);
    expect(component.aptitudeModifier({ Stat: 'skill:small-arms', Quantity: 20 })).toBe(-1);
    expect(component.aptitudeModifier({ Stat: 'skill:negotiation', Quantity: 20 })).toBe(0);
    raw[0].Params = { phenotype: 'aerospace' };
    expect(component.aptitudeUnresolved).toBe(false);
    expect(component.aptitudeModifier({ Stat: 'skill:sensor-operations', Quantity: 20 })).toBe(-1);
    expect(component.aptitudeModifier({ Stat: 'skill:small-arms', Quantity: 20 })).toBe(0);
  });
  it('retains raw purchases when phenotype and cap-trait rules are edited', () => {
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(bundledRules)] });
    const component = TestBed.createComponent(CharacterComponent).componentInstance;
    const raw: SourcedAward[] = [{ Stat: 'trait:phenotype', Params: { phenotype: 'elemental' }, Quantity: 0, source: 'Birth' }, { Stat: 'attribute:strength', Quantity: 600, source: 'Stage 1' }, { Stat: 'trait:exceptional-attribute', Params: { attribute: 'attribute:strength' }, Quantity: 199, source: 'Stage 1' }];
    vi.spyOn(component as unknown as { baseAwards: SourcedAward[] }, 'baseAwards', 'get').mockReturnValue(raw);
    component.onWrapUpAdjustments([{ Stat: 'attribute:strength', Quantity: 75, source: 'Wrap-up adjustment' }]);
    expect(component.ledger.attributeState('attribute:strength')).toMatchObject({ effective: 8, effectiveMax: 9 });
    raw[2].Quantity = 200;
    expect(component.ledger.attributeState('attribute:strength')).toMatchObject({ effective: 8, effectiveMax: 10 });
    raw[0].Params = { phenotype: 'aerospace' };
    expect(component.ledger.attributeState('attribute:strength')).toMatchObject({ purchased: 6, effective: 5, effectiveMax: 8 });
    expect(component.ledger.xp({ Stat: 'attribute:strength' })).toBe(675);
  });
  it('keeps biology birth-bound across campaign and later affiliation edits, but resolves birth edits', () => {
    const files = structuredClone(bundledRules);
    files.catalog.Phenotypes!.Entities.push({ Id: 'phenotype:custom', Timeline: [
      { From: 3000, Add: { Label: 'Custom', Eligibility: { Tag: 'location:clan' }, Attributes: { 'attribute:strength': { Modifier: 1, Minimum: 1, Maximum: 8 } } } },
      { From: 3060, Set: { Attributes: { 'attribute:strength': { Modifier: 2, Minimum: 1, Maximum: 9 } } } },
      { From: 3070, Remove: true }
    ] });
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(files)] });
    const component = TestBed.createComponent(CharacterComponent).componentInstance;
    const vitals = { yearOfBirth: 3059, startingYear: 3075 };
    const origin = { currentAffiliation: { primary: { Id: 'affiliation:clan-wolf', Tags: ['location:clan'] } }, experience: [] };
    const stageOne = { currentAffiliation: origin.currentAffiliation, grantedTags: [], experience: [] };
    Object.assign(component, { vitals, stageZero: origin, stageOne });
    const raw: SourcedAward[] = [{ Stat: 'trait:phenotype', Params: { phenotype: 'custom' }, Quantity: 0, source: 'Birth' }, { Stat: 'attribute:strength', Quantity: 600, source: 'Stage 1' }];
    vi.spyOn(component as unknown as { baseAwards: SourcedAward[] }, 'baseAwards', 'get').mockReturnValue(raw);
    component.onWrapUpAdjustments([{ Stat: 'attribute:strength', Quantity: 25, source: 'Wrap-up adjustment' }]);
    expect(component.ledger.level({ Stat: 'attribute:strength' })).toBe(7);
    vitals.startingYear = 3090;
    stageOne.currentAffiliation = { primary: { Id: 'affiliation:other', Tags: [] } };
    expect(component.ledger.level({ Stat: 'attribute:strength' })).toBe(7);
    expect(component.ledger.phenotype.problems).toEqual([]);
    vitals.yearOfBirth = 3060;
    expect(component.ledger.level({ Stat: 'attribute:strength' })).toBe(8);
    expect(component.ledger.xp({ Stat: 'attribute:strength' })).toBe(625);
    origin.currentAffiliation.primary.Tags = [];
    expect(component.ledger.phenotype.problems.join()).toContain('not eligible');
  });
  it('shares resolved Illiterate state across the ledger and wrap-up and can restore it', async () => {
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(bundledRules)] });
    const fixture = TestBed.createComponent(CharacterComponent);
    const component = fixture.componentInstance;
    const language = { Stat: 'skill:language' as const, Params: { subskill: 'English' }, Quantity: 131, source: 'Stage 1' };
    const base: SourcedAward[] = [language, { Stat: 'trait:illiterate', Quantity: -100, source: 'Stage 1' }];
    vi.spyOn(component as unknown as { baseAwards: SourcedAward[] }, 'baseAwards', 'get').mockReturnValue(base);
    expect(component.ledger.level(language)).toBe(3);
    expect(component.wrapUpState.xpPool).toBe(4969);
    component.onWrapUpAdjustments([{ ...language, Quantity: 1, source: 'Wrap-up adjustment' }]);
    expect(component.ledger.xp({ Stat: 'trait:illiterate' })).toBe(0);
    expect(component.ledger.xp(language)).toBe(132);
    expect(component.wrapUpState.xpPool).toBe(4868);
    component.onWrapUpAdjustments([]);
    expect(component.ledger.xp({ Stat: 'trait:illiterate' })).toBe(-100);
    expect(component.wrapUpState.xpPool).toBe(4969);
  });

  it('returns positive negative-trait XP to the pool exactly once', () => {
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(bundledRules)] });
    const component = TestBed.createComponent(CharacterComponent).componentInstance;
    vi.spyOn(component as unknown as { baseAwards: SourcedAward[] }, 'baseAwards', 'get')
      .mockReturnValue([{ Stat: 'trait:bloodmark', Quantity: 50, source: 'Stage 1' }]);
    expect(component.wrapUpState.xpPool).toBe(5000);
    expect(component.ledger.xp({ Stat: 'trait:bloodmark' })).toBe(0);
  });
});

/*
 * Walks a character through the test setting: born in 80 (starting in 100 at
 * age 20), to the northern realm's coast, through two childhood stages and
 * into a real-life stage. The dice always make a life event without XP.
 */
describe('CharacterComponent', () => {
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

  beforeEach(async () => {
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
    fixture = TestBed.createComponent(CharacterComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('character', new Character({ Option: Option.Create }));
    await settle(fixture);
  });

  it('starts with the XP every character gets and what every character must meet', () => {
    expect(component.TotalExp).toBe(25);
    expect(component.Experience).toEqual([{ Stat: 'attribute:might', Quantity: 25 }]);
    expect(component.ReqsForDisplay).toEqual([
      { Stat: 'attribute:might', Op: '>=', Level: 1 },
      { Stat: 'attribute:wit', Op: '>=', Level: 1 }
    ]);
    expect(all(fixture, 'app-module-stage').length).toBe(0);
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
    wrapup.componentInstance.increaseTrait(wrapup.componentInstance.TraitSummaries.find(item => item.ref.Stat === 'trait:fortune')!);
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
    wrapup.componentInstance.decreaseTrait(wrapup.componentInstance.TraitSummaries.find(item => item.ref.Stat === 'trait:fortune')!);
    loaded.componentInstance.onWrapUpAdjustments(purchase.mock.lastCall![0]);
    expect(loaded.componentInstance.ledger.xp({ Stat: 'trait:fortune' })).toBe(25);
    expect(loaded.componentInstance.wrapUpState.xpPool).toBe(originalPool - 25);
    expect(purchase.mock.lastCall![0]).toEqual([{ Stat: 'trait:fortune', Quantity: 25, source: 'Requirements' }]);
  });

  it('recalculates the wrap-up pool when target experience changes', async () => {
    const target = one<HTMLInputElement>(fixture, '#targetExperience');
    target.valueAsNumber = 8000;
    target.dispatchEvent(new Event('change'));
    await settle(fixture);

    expect(component.wrapUpState.xpPool).toBe(7975);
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

  it('suggests life-event modifiers from every stage’s tags', async () => {
    await finishStageZero();
    expect(component.modifiersFor(year(80), component.stageOne!.affiliation)).toEqual([]);
    await chooseText(fixture, select(stage(0), '#bkg1'), 'Manor');
    expect(component.modifiersFor(year(80), component.stageOne!.affiliation)).toEqual([{ label: 'Privileged upbringing', value: 1 }]);
    expect(stage(0).querySelector('.modifier-list')?.textContent).toContain('Privileged upbringing (+1)');
  });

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
    component.addRealLife(4);
    expect(component.RealLife).toHaveLength(0);
  });

  it('requires a specified next stage before allowing wrap-up', async () => {
    await finishChildhood();
    vi.spyOn(component.stageTwo!, 'nextStage', 'get').mockReturnValue(4);
    expect(component.canOfferRealLifeStage(3)).toBe(false);
    expect(component.canOfferRealLifeStage(4)).toBe(true);
    await setCampaignYear(93);
    expect(component.canOfferRealLifeStage(4)).toBe(false);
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

  it('requires an explicit officer choice for Officer Training and restores the selected track', async () => {
    await setCampaignYear(3076);
    await type(fixture, '#startingAge', '13', 'change');
    await finishChildhood();
    const tags = vi.spyOn(component.stageTwo!, 'grantedTags', 'get').mockReturnValue(['field:officer-training']);
    vi.spyOn(component, 'rankLevel', 'get').mockReturnValue(4);
    component.selectRiverTab('stages');
    await settle(fixture);
    expect(component.readyForWrapupStep).toBe(false);
    await chooseText(fixture, '#rank-track', 'Enlisted');
    expect(component.rankGrade).toBe('E4');
    expect(component.readyForWrapupStep).toBe(false);
    await chooseText(fixture, '#rank-track', 'Officer');
    expect(component.rankGrade).toBe('O1');
    expect(component.readyForWrapupStep).toBe(true);
    expect(component.grantedTags).toContain('rank:officer');
    const saved = component.snapshot()!;
    expect(saved.rankTrack).toBe('officer');
    await chooseText(fixture, '#rank-track', 'Enlisted');
    expect(component.rankTrack).toBe('enlisted');
    expect(component.restore(saved)).toEqual([]);
    expect(component.rankTrack).toBe('officer');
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
    expect(component.activeRiverTab).toBe('wrapup');
  });

  it('rejects a job ending in 3077, then accepts it when it ends at the 3076 cutoff', async () => {
    await setCampaignYear(3076);
    await type(fixture, '#startingAge', '16', 'change');
    await finishChildhood();
    expect(component.stageTwo?.affYear).toBe(3072);
    expect(all(fixture, 'input[title="AddStage3"]')).toHaveLength(1);
    expect(all(fixture, 'input[title="AddStage4"]')).toHaveLength(0);
    component.addRealLife(4);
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
    expect(component.activeRiverTab).toBe('wrapup');
    expect(component.Experience).toContainEqual({ Stat: 'trait:fortune', Quantity: 10 });
  });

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

  describe('saving and loading', () => {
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
    const load = async (saved: SavedCharacter) => {
      const second = TestBed.createComponent(CharacterComponent);
      second.componentRef.setInput('character', new Character({ Option: Option.Create }));
      await settle(second);
      const problems = second.componentInstance.restore(saved);
      await settle(second);
      return { loaded: second.componentInstance, problems };
    };

    it('keeps an overlong saved module editable without allowing Wrap-up', async () => {
      await finishChildhood();
      component.addRealLife(4);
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
});

 describe('Character birth phenotype persistence', () => {
  it('reloads raw purchased XP and zero-XP identity without applying the modifier or refund twice', async () => {
    const files = structuredClone(testWorld);
    files.catalog.Stats.push({ Id: 'trait:phenotype', Label: 'Phenotype', Levels: [0], Params: { phenotype: { Entities: 'phenotypes' } } });
    files.catalog.Phenotypes = { Default: 'human', Selection: { Stat: 'trait:phenotype', Param: 'phenotype' }, Entities: [
      { Id: 'phenotype:human', Timeline: [{ From: 0, Add: { Label: 'Human', Attributes: { 'attribute:might': { Modifier: 0, Minimum: 1, Maximum: 8 } } } }] },
      { Id: 'phenotype:custom', Timeline: [{ From: 0, Add: { Label: 'Custom', Attributes: { 'attribute:might': { Modifier: 2, Minimum: 1, Maximum: 9 } } } }] }
    ] };
    TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(files)] });
    const first = TestBed.createComponent(CharacterComponent);
    first.componentRef.setInput('character', new Character({ Option: Option.Create }));
    await settle(first);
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
    const second = TestBed.createComponent(CharacterComponent);
    second.componentRef.setInput('character', new Character({ Option: Option.Create }));
    await settle(second);
    expect(second.componentInstance.restore(parsed.character)).toEqual([]);
    await settle(second);
    expect(second.componentInstance.snapshot()).toMatchObject({ stage0: saved.stage0, adjustments: saved.adjustments });
    expect(second.componentInstance.ledger.attributeState('attribute:might')).toMatchObject({ purchased: 2, modifier: 2, effective: 4 });
    expect(second.componentInstance.wrapUpState.xpPool).toBe(first.componentInstance.wrapUpState.xpPool);
  });
});
