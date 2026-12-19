import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { bundledRules } from '../../../rules-engine/rules-files';
import { provideTestRules } from '../../../rules-engine/testing/fixtures';
import { ReqDisplayComponent } from '../../../utils/reqs/requirement-display.component';
import { ReqPipe } from '../../../utils/requirement.pipe';
import { WrapUpStepComponent } from './wrap-up-step.component';
import { WrapUpStatRowComponent } from './wrap-up-stat-row.component';

describe('trait instance wrap-up', () => {
  async function setup() {
    await TestBed.configureTestingModule({
      declarations: [WrapUpStepComponent, WrapUpStatRowComponent, ReqDisplayComponent, ReqPipe],
      providers: [provideTestRules(bundledRules)],
    }).compileComponents();
    const fixture = TestBed.createComponent(WrapUpStepComponent);
    fixture.componentRef.setInput('Reqs', []);
    fixture.componentRef.setInput('BaseAwards', [
      { Stat: 'trait:exceptional-attribute', Params: { attribute: 'attribute:strength' }, Quantity: 150, source: 'Stage 1' },
      { Stat: 'trait:exceptional-attribute', Params: { attribute: 'attribute:dexterity' }, Quantity: 200, source: 'Stage 2' },
      { Stat: 'trait:enemy', Params: { identity: 'Rival A' }, Quantity: -125, source: 'Stage 1' },
      { Stat: 'trait:enemy', Params: { identity: 'Rival B' }, Quantity: -100, source: 'Stage 2' },
      { Stat: 'trait:natural-aptitude', Params: { skill: 'skill:computers' }, Quantity: 300, source: 'Stage 1' },
    ]);
    fixture.componentRef.setInput('XpPool', 0);
    fixture.detectChanges();
    return fixture;
  }

  it('displays and optimizes each instance independently, retaining source and parameters', async () => {
    const fixture = await setup();
    const component = fixture.componentInstance;
    expect(component.TraitSummaries).toHaveLength(5);
    expect(fixture.nativeElement.textContent).toContain('Exceptional Attribute/Strength');
    const strength = component.TraitSummaries.find(item => item.totalXp === 150)!;
    expect(strength).toMatchObject({ level: 0, excessXp: 150, canDecrease: true });
    const emit = vi.spyOn(component.adjustmentsChange, 'emit');
    component.statRow(strength).decrease();
    expect(component.remainingXpPool).toBe(150);
    expect(emit).toHaveBeenLastCalledWith(expect.arrayContaining([
      { Stat: 'trait:exceptional-attribute', Params: { attribute: 'attribute:strength' }, Quantity: -150, source: 'Optimization' }
    ]));
    const enemy = component.TraitSummaries.find(item => item.totalXp === -125)!;
    component.statRow(enemy).decrease();
    expect(component.remainingXpPool).toBe(225);
    expect(component.TraitSummaries.filter(item => item.trait.Id === 'trait:enemy').map(item => item.totalXp)).toEqual([-200, -100]);
    const aptitude = component.TraitSummaries.find(item => item.trait.Id === 'trait:natural-aptitude')!;
    expect(aptitude).toMatchObject({ level: 0, excessXp: 300 });
    component.statRow(aptitude).decrease();
    expect(component.remainingXpPool).toBe(525);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Exceptional Attribute/Dexterity');
  });

  it('buys and reverses multiple variable levels without losing initial partial EXP', async () => {
    const fixture = await setup();
    fixture.componentRef.setInput('BaseAwards', [{ Stat: 'trait:implant', Quantity: 150, source: 'Stage 1' }]);
    fixture.componentRef.setInput('XpPool', 150);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    const row = () => component.TraitSummaries.find(item => item.ref.Stat === 'trait:implant')!;
    component.statRow(row()).increase();
    expect(row()).toMatchObject({ level: 2, totalXp: 200 });
    component.statRow(row()).increase();
    expect(row()).toMatchObject({ level: 3, totalXp: 300, canIncrease: false });
    expect(component.remainingXpPool).toBe(0);
    component.statRow(row()).decrease();
    expect(row().totalXp).toBe(200);
    component.statRow(row()).decrease();
    expect(row()).toMatchObject({ level: 1, totalXp: 150 });
    expect(component.remainingXpPool).toBe(150);
  });

  it('undoes a parameterized purchase without changing another instance', async () => {
    const fixture = await setup();
    fixture.componentRef.setInput('XpPool', 50);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    const strength = () => component.TraitSummaries.find(item => item.ref.Params?.['attribute'] === 'attribute:strength')!;
    const dexterity = () => component.TraitSummaries.find(item => item.ref.Params?.['attribute'] === 'attribute:dexterity')!;
    component.statRow(strength()).increase();
    expect(strength()).toMatchObject({ totalXp: 200, undoXp: 50 });
    expect(dexterity()).toMatchObject({ totalXp: 200, undoXp: 0 });
    component.statRow(strength()).decrease();
    expect(strength().totalXp).toBe(150);
    expect(dexterity().totalXp).toBe(200);
    expect(component.remainingXpPool).toBe(50);
  });

  it('uses the correct instance and fully valid purchase level to match requirements', async () => {
    const fixture = await setup();
    fixture.componentRef.setInput('XpPool', 200);
    fixture.componentRef.setInput('Reqs', [{ requirement: {
      Stat: 'trait:natural-aptitude', Params: { skill: 'skill:computers' }, Op: '>=', Level: 1
    }, source: 'Stage 3' }]);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    const aptitude = component.TraitSummaries.find(item => item.trait.Id === 'trait:natural-aptitude')!;
    expect(aptitude).toMatchObject({ minLevel: 5, canIncrease: true, canDecrease: false });
    component.statRow(aptitude).increase();
    expect(component.TraitSummaries.find(item => item.trait.Id === 'trait:natural-aptitude')).toMatchObject({ level: 5, totalXp: 500 });
    expect(component.remainingXpPool).toBe(0);
  });

  it('purchases a specific Natural Aptitude subskill and rejects an unspecified subskill', async () => {
    const fixture = await setup();
    fixture.componentRef.setInput('BaseAwards', [{ Stat: 'attribute:intelligence', Quantity: 400, source: 'Stage 1' }]);
    fixture.componentRef.setInput('XpPool', 500);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    const emit = vi.spyOn(component.adjustmentsChange, 'emit');
    component.naturalAptitude.purchase({ Stat: 'trait:natural-aptitude', Params: { skill: 'skill:technician' } });
    expect(emit).not.toHaveBeenCalled();
    component.naturalAptitude.purchase({ Stat: 'trait:natural-aptitude', Params: { skill: 'skill:technician', subskill: 'mechanical' } });
    expect(emit).toHaveBeenCalledWith(expect.arrayContaining([{ Stat: 'trait:natural-aptitude', Params: { skill: 'skill:technician', subskill: 'mechanical' }, Quantity: 500, source: 'Wrap-up adjustment' }]));
    expect(component.remainingXpPool).toBe(0);
  });

  it('restores raw awards on undo and does not change totals on repeated renders', async () => {
    const fixture = await setup();
    const component = fixture.componentInstance;
    const enemy = component.TraitSummaries.find(item => item.totalXp === -125)!;
    const emit = vi.spyOn(component.adjustmentsChange, 'emit');
    component.statRow(enemy).decrease();
    expect(component.remainingXpPool).toBe(75);
    fixture.componentRef.setInput('Adjustments', emit.mock.calls.at(-1)![0]);
    fixture.componentRef.setInput('XpPool', 75);
    fixture.detectChanges();
    for (let i = 0; i < 3; i++) {
      fixture.detectChanges();
      expect(component.remainingXpPool).toBe(75);
      expect(component.TraitSummaries.find(item => item.key === enemy.key)?.totalXp).toBe(-200);
    }
    fixture.componentRef.setInput('Adjustments', []);
    fixture.componentRef.setInput('XpPool', 0);
    fixture.detectChanges();
    expect(component.TraitSummaries.find(item => item.key === enemy.key)?.totalXp).toBe(-125);
    expect(component.remainingXpPool).toBe(0);
  });

  it('does not optimize a learning trait if that would reduce an attained skill level', async () => {
    const fixture = await setup();
    fixture.componentRef.setInput('BaseAwards', [
      { Stat: 'trait:slow-learner', Quantity: -250, source: 'Stage 1' },
      { Stat: 'skill:computers', Quantity: 120, source: 'Stage 1' },
    ]);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    expect(component.SkillSummaries[0].level).toBe(4);
    const trait = component.TraitSummaries[0];
    expect(trait.canDecrease).toBe(false);
    component.statRow(trait).decrease();
    expect(component.SkillSummaries[0].level).toBe(4);
    expect(component.remainingXpPool).toBe(0);
  });

  it('matches signed trait requirements without affecting another identity', async () => {
    const fixture = await setup();
    fixture.componentRef.setInput('BaseAwards', [
      { Stat: 'trait:enemy', Params: { identity: 'A' }, Quantity: -225, source: 'Stage 1' },
      { Stat: 'trait:enemy', Params: { identity: 'B' }, Quantity: -100, source: 'Stage 2' },
    ]);
    fixture.componentRef.setInput('Reqs', [{ requirement: {
      Stat: 'trait:enemy', Params: { identity: 'A' }, Op: '>=', Level: -1
    }, source: 'Stage 3' }]);
    fixture.componentRef.setInput('XpPool', 125);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    const a = component.TraitSummaries.find(item => item.ref.Params?.['identity'] === 'A')!;
    const b = component.TraitSummaries.find(item => item.ref.Params?.['identity'] === 'B')!;
    expect(a).toMatchObject({ minLevel: -1, increaseXp: 125, canIncrease: true });
    expect(b.reqs).toHaveLength(0);
    expect(b.canIncrease).toBe(true);
    component.statRow(a).increase();
    expect(component.TraitSummaries.map(item => item.totalXp)).toEqual([-100, -100]);
    expect(component.remainingXpPool).toBe(0);
  });
});
