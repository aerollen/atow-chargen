import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ReqDisplayComponent } from '../../../utils/reqs/requirement-display.component';
import { ReqPipe } from '../../../utils/requirement.pipe';
import { provideTestRules, testRules, testWorld } from '../../../rules-engine/testing/fixtures';
import { Award } from '../../../rules-engine/experience';
import { WrapUpStepComponent } from './wrap-up-step.component';
import { WrapUpStatRowComponent } from './wrap-up-stat-row.component';
import { bundledRules } from '../../../rules-engine/rules-files';
import { TagRegistry } from '../../../rules-engine/tags/tags';

describe('catalog-defined wrap-up actions', () => {
  async function setup(catalog: typeof testWorld.catalog, award: Award, pool: number) {
    await TestBed.configureTestingModule({
      declarations: [WrapUpStepComponent, WrapUpStatRowComponent, ReqDisplayComponent, ReqPipe],
      providers: [provideTestRules({ ...testWorld, catalog })],
    }).compileComponents();
    const fixture = TestBed.createComponent(WrapUpStepComponent);
    fixture.componentRef.setInput('Reqs', []);
    fixture.componentRef.setInput('BaseAwards', [{ ...award, source: 'Stage 1' }]);
    fixture.componentRef.setInput('XpPool', pool);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  it('buys and undoes a new Trait across a gap in its legal levels', async () => {
    const Stat = 'trait:foresight';
    const component = await setup({
      ...testWorld.catalog,
      Stats: [...testWorld.catalog.Stats, { Id: Stat, Label: 'Foresight', Levels: [1, 3] }],
    }, { Stat, Quantity: 100 }, 200);
    const row = () => component.TraitSummaries.find(item => item.ref.Stat === Stat)!;
    expect(row()).toMatchObject({ increaseTarget: 3, increaseCost: 200 });
    row().increase.run();
    expect(row()).toMatchObject({ level: 3, increase: { enabled: false }, undoXp: 200 });
    expect(component.remainingXpPool).toBe(0);
    row().decrease.run();
    expect(row().totalXp).toBe(100);
    expect(component.remainingXpPool).toBe(200);
  });

  it.each([3, 11])('uses the last Skill threshold as the maximum level (%i)', async maximum => {
    const Stat = 'skill:surveying';
    const Thresholds = Array.from({ length: maximum + 1 }, (_, level) => 20 + 10 * level);
    const component = await setup({
      ...testWorld.catalog,
      Kinds: testWorld.catalog.Kinds.map(kind => kind.Id === 'skill' ? { ...kind, Progression: { Thresholds } } : kind),
      Stats: [...testWorld.catalog.Stats, { Id: Stat, Label: 'Surveying' }],
    }, { Stat, Quantity: Thresholds[maximum - 1] }, 100);
    const row = () => component.SkillSummaries.find(item => item.ref.Stat === Stat)!;
    const before = row();
    expect(before.increase.enabled).toBe(true);
    before.increase.run();
    expect(row()).toMatchObject({ level: maximum, increase: { enabled: false, title: 'Maximum level' } });
    before.increase.run();
    expect(component.remainingXpPool).toBe(90);
    row().decrease.run();
    expect(component.remainingXpPool).toBe(100);
  });
});

describe('core trait requirements and purchases', () => {
  it('protects a stage requirement satisfied by a free phenotype trait', async () => {
    await TestBed.configureTestingModule({ declarations: [WrapUpStepComponent, WrapUpStatRowComponent, ReqDisplayComponent, ReqPipe], providers: [provideTestRules(bundledRules)] }).compileComponents();
    const fixture = TestBed.createComponent(WrapUpStepComponent);
    fixture.componentRef.setInput('Reqs', [{ requirement: { Stat: 'trait:glass-jaw', Op: '<=', Level: -3 }, source: 'Stage 2' }]);
    fixture.componentRef.setInput('Birth', { year: 3076, context: { registry: new TagRegistry([]), tags: [], known: 'all' } });
    fixture.componentRef.setInput('BaseAwards', [{ Stat: 'trait:phenotype', Params: { phenotype: 'aerospace' }, Quantity: 0, source: 'Birth' }]);
    fixture.componentRef.setInput('XpPool', 300);
    fixture.detectChanges();
    const glass = fixture.componentInstance.TraitSummaries.find(item => item.ref.Stat === 'trait:glass-jaw')!;
    expect(glass.level).toBe(-3);
    expect(glass.increase.enabled).toBe(false);
    expect(fixture.componentInstance.remainingXpPool).toBe(300);
  });

  it('charges once to remove a free phenotype drawback and restores it on undo', async () => {
    await TestBed.configureTestingModule({ declarations: [WrapUpStepComponent, WrapUpStatRowComponent, ReqDisplayComponent, ReqPipe], providers: [provideTestRules(bundledRules)] }).compileComponents();
    const fixture = TestBed.createComponent(WrapUpStepComponent);
    fixture.componentRef.setInput('Reqs', []);
    fixture.componentRef.setInput('Birth', { year: 3076, context: { registry: new TagRegistry([]), tags: [], known: 'all' } });
    fixture.componentRef.setInput('BaseAwards', [{ Stat: 'trait:phenotype', Params: { phenotype: 'aerospace' }, Quantity: 0, source: 'Birth' }]);
    fixture.componentRef.setInput('XpPool', 300);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    const glass = () => component.TraitSummaries.find(item => item.ref.Stat === 'trait:glass-jaw')!;
    expect(glass()).toMatchObject({ level: -3, increaseCost: 300, increase: { enabled: true } });
    glass().increase.run();
    expect(component.remainingXpPool).toBe(0);
    expect(glass().level).toBe(0);
    glass().decrease.run();
    expect(component.remainingXpPool).toBe(300);
    expect(glass().level).toBe(-3);
  });

  it('allows undoing a purchase that cancels a phenotype drawback through its opposing trait', async () => {
    await TestBed.configureTestingModule({ declarations: [WrapUpStepComponent, WrapUpStatRowComponent, ReqDisplayComponent, ReqPipe], providers: [provideTestRules(bundledRules)] }).compileComponents();
    const fixture = TestBed.createComponent(WrapUpStepComponent);
    fixture.componentRef.setInput('Reqs', []);
    fixture.componentRef.setInput('Birth', { year: 3076, context: { registry: new TagRegistry([]), tags: [], known: 'all' } });
    fixture.componentRef.setInput('BaseAwards', [{ Stat: 'trait:phenotype', Params: { phenotype: 'aerospace' }, Quantity: 0, source: 'Birth' }]);
    fixture.componentRef.setInput('Adjustments', [{ Stat: 'trait:toughness', Quantity: 300, source: 'Wrap-up adjustment' }]);
    fixture.componentRef.setInput('XpPool', 0);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    const toughness = component.TraitSummaries.find(item => item.ref.Stat === 'trait:toughness')!;
    expect(toughness.decrease.enabled).toBe(true);
    toughness.decrease.run();
    expect(component.remainingXpPool).toBe(300);
    expect(component.TraitSummaries.find(item => item.ref.Stat === 'trait:glass-jaw')?.level).toBe(-3);
  });

  it('uses effective requirements, translated ceilings and a visible birth-source breakdown', async () => {
    await TestBed.configureTestingModule({ declarations: [WrapUpStepComponent, WrapUpStatRowComponent, ReqDisplayComponent, ReqPipe], providers: [provideTestRules(bundledRules)] }).compileComponents();
    const fixture = TestBed.createComponent(WrapUpStepComponent);
    const component = fixture.componentInstance;
    fixture.componentRef.setInput('Reqs', [{ requirement: { Stat: 'attribute:strength', Op: '>=', Level: 8 }, source: 'Stage 2' }]);
    fixture.componentRef.setInput('BaseAwards', [{ Stat: 'trait:phenotype', Params: { phenotype: 'elemental' }, Quantity: 0, source: 'Birth' }, { Stat: 'attribute:strength', Quantity: 600, source: 'Stage 1' }]);
    fixture.componentRef.setInput('XpPool', 500);
    fixture.detectChanges();
    const row = () => component.AttributeSummaries.find(item => item.ref.Stat === 'attribute:strength')!;
    expect(row()).toMatchObject({ level: 6, effectiveLevel: 8, minLevel: 6, maxLevel: 7, decrease: { enabled: false } });
    expect(row().reqs[0].met).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('Level 8 / 9 (600 EXP)');
    row().increase.run();
    expect(row()).toMatchObject({ totalXp: 700, effectiveLevel: 9, increase: { enabled: false } });
    fixture.componentRef.setInput('BaseAwards', [{ Stat: 'trait:phenotype', Params: { phenotype: 'elemental' }, Quantity: 0, source: 'Birth' }, { Stat: 'attribute:strength', Quantity: 950, source: 'Stage 1' }]);
    fixture.detectChanges();
    const overcap = row();
    overcap.decrease.run();
    overcap.decrease.run(); // A stale row cannot refund the same correction twice.
    expect(row()).toMatchObject({ totalXp: 700, effectiveLevel: 9, increase: { enabled: false } });
    expect(component.remainingXpPool).toBe(750);
  });
});

describe('core trait removal and optimization', () => {
  it.each([[100, false], [101, true]] as const)(
    'accounts for removing Illiterate when buying Language 4 with %s XP', async (pool, affordable) => {
      await TestBed.configureTestingModule({
        declarations: [WrapUpStepComponent, WrapUpStatRowComponent, ReqDisplayComponent, ReqPipe],
        providers: [provideTestRules(bundledRules)],
      }).compileComponents();
      const fixture = TestBed.createComponent(WrapUpStepComponent);
      fixture.componentRef.setInput('Reqs', []);
      fixture.componentRef.setInput('BaseAwards', [
        { Stat: 'trait:illiterate', Quantity: -100, source: 'Stage 1' },
        { Stat: 'skill:language', Params: { subskill: 'English' }, Quantity: 131, source: 'Stage 1' },
      ]);
      fixture.componentRef.setInput('XpPool', pool);
      fixture.detectChanges();
      const component = fixture.componentInstance;
      const language = component.SkillSummaries.find(item => item.ref.Stat === 'skill:language')!;
      expect(language).toMatchObject({ level: 3, increaseCost: 101, increase: { enabled: affordable } });
      language.increase.run();
      if (!affordable) {
        expect(component.remainingXpPool).toBe(pool);
        return;
      }
      expect(component.remainingXpPool).toBe(0);
      expect(component.TraitSummaries.some(item => item.trait.Id === 'trait:illiterate')).toBe(false);
      expect(component.SkillSummaries.find(item => item.ref.Stat === 'skill:language'))
        .toMatchObject({ totalXp: 132, level: 4, decrease: { enabled: true } });
      component.SkillSummaries.find(item => item.ref.Stat === 'skill:language')!.decrease.run();
      expect(component.remainingXpPool).toBe(pool);
      expect(component.SkillSummaries.find(item => item.ref.Stat === 'skill:language'))
        .toMatchObject({ totalXp: 131, level: 3 });
      expect(component.TraitSummaries.some(item => item.trait.Id === 'trait:illiterate')).toBe(true);
    });

  it.each([
    ['trait:slow-learner', -250, -300, -3, 50],
    ['trait:bloodmark', -125, -200, -2, 75],
  ] as const)('optimizes partial %s and refunds its XP', async (Stat, Quantity, totalXp, level, refund) => {
    await TestBed.configureTestingModule({
      declarations: [WrapUpStepComponent, WrapUpStatRowComponent, ReqDisplayComponent, ReqPipe],
      providers: [provideTestRules(bundledRules)],
    }).compileComponents();
    const fixture = TestBed.createComponent(WrapUpStepComponent);
    fixture.componentRef.setInput('Reqs', []);
    fixture.componentRef.setInput('BaseAwards', [{ Stat, Quantity, source: 'Stage 1' }]);
    fixture.componentRef.setInput('XpPool', 0);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    const trait = component.TraitSummaries.find(item => item.trait.Id === Stat)!;
    expect(trait.decrease.enabled).toBe(true);
    trait.decrease.run();
    expect(component.TraitSummaries.find(item => item.trait.Id === trait.trait.Id))
      .toMatchObject({ totalXp, level, excessXp: 0, decrease: { enabled: false } });
    expect(component.remainingXpPool).toBe(refund);
  });
});

let component: WrapUpStepComponent;

let fixture: ComponentFixture<WrapUpStepComponent>;

const awards = (...entries: Award[]): Award[] => entries;

const setup = async () => {
  await TestBed.configureTestingModule({
    declarations: [WrapUpStepComponent, WrapUpStatRowComponent, ReqDisplayComponent, ReqPipe],
    providers: [provideTestRules()],
  }).compileComponents();

  fixture = TestBed.createComponent(WrapUpStepComponent);
  component = fixture.componentInstance;
  fixture.componentRef.setInput('Reqs', []);
  fixture.componentRef.setInput('BaseAwards', []);
  fixture.componentRef.setInput('Adjustments', []);
  fixture.componentRef.setInput('XpPool', 500);
  fixture.detectChanges();
};

describe('trait purchases', () => {
  beforeEach(setup);

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('records optional trait purchases separately and undoes them before optimizing', () => {
    fixture.componentRef.setInput('BaseAwards', [{ Stat: 'trait:fortune', Quantity: 25, source: 'Stage 1' }]);
    fixture.detectChanges();
    const row = () => component.TraitSummaries.find(item => item.ref.Stat === 'trait:fortune')!;
    const emitted = vi.fn();
    component.adjustmentsChange.subscribe(emitted);
    row().increase.run();
    expect(emitted).toHaveBeenLastCalledWith([{ Stat: 'trait:fortune', Quantity: 75, source: 'Wrap-up adjustment' }]);
    expect(row()).toMatchObject({ totalXp: 100, undoXp: 75, decrease: { enabled: true } });
    row().decrease.run();
    expect(row().totalXp).toBe(25);
    expect(component.remainingXpPool).toBe(500);
    expect(emitted).toHaveBeenLastCalledWith([]);
  });

  it('blocks a trait increase that breaks an already satisfied requirement', () => {
    fixture.componentRef.setInput('BaseAwards', [{ Stat: 'trait:fortune', Quantity: 100, source: 'Stage 1' }]);
    fixture.componentRef.setInput('Reqs', [{ requirement: { Stat: 'trait:fortune', Op: '<=', Level: 1 }, source: 'Stage 2' }]);
    fixture.detectChanges();
    const row = component.TraitSummaries.find(item => item.ref.Stat === 'trait:fortune')!;
    expect(row).toMatchObject({ increase: { enabled: false }, increaseCost: 100 });
    expect(row.increase.title).toBe('Would break a satisfied requirement');
    row.increase.run();
    expect(component.TraitSummaries.find(item => item.key === row.key)!.totalXp).toBe(100);
  });

  it('explains an unaffordable trait increase with its actual cost', () => {
    fixture.componentRef.setInput('BaseAwards', [{ Stat: 'trait:fortune', Quantity: 25, source: 'Stage 1' }]);
    fixture.componentRef.setInput('XpPool', 74);
    fixture.detectChanges();
    const row = component.TraitSummaries.find(item => item.ref.Stat === 'trait:fortune')!;
    expect(row.increase.enabled).toBe(false);
    expect(row.increase.title).toBe('Insufficient EXP: requires 75 EXP');
    row.increase.run();
    expect(component.remainingXpPool).toBe(74);
    fixture.componentRef.setInput('XpPool', 75);
    fixture.detectChanges();
    row.increase.run();
    expect(component.remainingXpPool).toBe(0);
    expect(component.TraitSummaries.find(item => item.key === row.key)?.totalXp).toBe(100);
  });
});

describe('skill purchases and reversals', () => {
  beforeEach(setup);

  it('targets the next legal fixed trait level and stops at its maximum', () => {
    const files = structuredClone(bundledRules);
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ declarations: [WrapUpStepComponent, WrapUpStatRowComponent, ReqDisplayComponent, ReqPipe], providers: [provideTestRules(files)] });
    const core = TestBed.createComponent(WrapUpStepComponent);
    core.componentRef.setInput('Reqs', []);
    core.componentRef.setInput('BaseAwards', [{ Stat: 'trait:exceptional-attribute', Params: { attribute: 'attribute:edge' }, Quantity: 50, source: 'Stage 0' }]);
    core.componentRef.setInput('XpPool', 150);
    core.detectChanges();
    const row = () => core.componentInstance.TraitSummaries.find(item => item.ref.Stat === 'trait:exceptional-attribute')!;
    expect(row()).toMatchObject({ increaseTarget: 2, increaseXp: 150, increase: { enabled: true } });
    row().increase.run();
    expect(row()).toMatchObject({ level: 2, increase: { enabled: false } });
  });

  it('undoes skill purchases at exact thresholds and retains original partial progress', () => {
    fixture.componentRef.setInput('BaseAwards', [{ Stat: 'skill:running', Quantity: 25, source: 'Stage 1' }]);
    fixture.detectChanges();
    const row = () => component.SkillSummaries.find(item => item.ref.Stat === 'skill:running')!;
    row().increase.run();
    expect(row()).toMatchObject({ totalXp: 30, decrease: { enabled: true }, undoXp: 5 });
    row().increase.run();
    expect(row().totalXp).toBe(50);
    row().decrease.run();
    expect(row().totalXp).toBe(30);
    const emitted = vi.fn();
    component.adjustmentsChange.subscribe(emitted);
    row().decrease.run();
    expect(row().totalXp).toBe(25);
    expect(component.remainingXpPool).toBe(500);
    expect(emitted).toHaveBeenLastCalledWith([]);
  });

  it.each([[150, -50, 100, 'Wrap-up adjustment'], [50, -150, -100, 'Optimization'], [100, -100, 0, 'Optimization']] as const)(
    'nets restored opposing adjustments %s and %s', (purchase, refund, net, source) => {
      fixture.componentRef.setInput('BaseAwards', [{ Stat: 'attribute:might', Quantity: 300, source: 'Stage 0' }]);
      fixture.componentRef.setInput('Adjustments', [
        { Stat: 'attribute:might', Quantity: purchase, source: 'Wrap-up adjustment' },
        { Stat: 'attribute:might', Quantity: refund, source: 'optimization' }
      ]);
      fixture.detectChanges();
      const row = component.AttributeSummaries.find(item => item.ref.Stat === 'attribute:might')!;
      expect(row.totalXp).toBe(300 + net);
      expect(row.exps.filter(entry => entry.source !== 'Stage 0')).toEqual(
        net ? [{ Stat: 'attribute:might', Quantity: net, source }] : []
      );
    }
  );

  it('cancels a restored wrap-up purchase instead of retaining an optimization row', () => {
    fixture.componentRef.setInput('BaseAwards', [{ Stat: 'attribute:might', Quantity: 100, source: 'Stage 0' }]);
    fixture.componentRef.setInput('Adjustments', [{ Stat: 'attribute:might', Quantity: 100, source: 'Wrap-up adjustment' }]);
    fixture.detectChanges();
    const emitted = vi.fn();
    component.adjustmentsChange.subscribe(emitted);
    component.AttributeSummaries.find(item => item.ref.Stat === 'attribute:might')!.decrease.run();
    expect(emitted).toHaveBeenLastCalledWith([]);
    expect(component.remainingXpPool).toBe(600);
    expect(component.AttributeSummaries.find(item => item.ref.Stat === 'attribute:might')!.exps)
      .toEqual([{ Stat: 'attribute:might', Quantity: 100, source: 'Stage 0' }]);
  });
});

describe('targets and adjustments', () => {
  beforeEach(setup);

  it.each([
    ['attribute:might', 25, 1, 100],
    ['trait:fortune', 25, 1, 100],
    ['skill:running', 5, 0, 20],
  ] as const)('uses the shared target and cost for %s', (Stat, Quantity, target, threshold) => {
    fixture.componentRef.setInput('BaseAwards', [{ Stat, Quantity, source: 'Stage 1' }]);
    fixture.componentRef.setInput('Reqs', [{ requirement: { Stat, Op: '>=', Level: target }, source: 'Stage 2' }]);
    fixture.componentRef.setInput('XpPool', threshold - Quantity);
    fixture.detectChanges();
    const summaries = () => [...component.AttributeSummaries, ...component.TraitSummaries, ...component.SkillSummaries];
    const before = summaries().find(item => item.ref.Stat === Stat)!;
    expect(before).toMatchObject({ increaseTarget: target, increaseCost: threshold - Quantity, increase: { enabled: true }, decrease: { enabled: false } });
    const increase = fixture.nativeElement.querySelector(
      `app-wrap-up-stat-row button[aria-label="Increase ${before.label}"]`
    ) as HTMLButtonElement;
    expect(increase.disabled).toBe(false);
    expect(increase.title).toBe(before.increase.title);
    increase.click();
    fixture.detectChanges();
    expect(summaries().find(item => item.ref.Stat === Stat)).toMatchObject({ level: target, totalXp: threshold });
    expect(component.remainingXpPool).toBe(0);
    before.increase.run(); // A stale row must not spend the same XP twice.
    expect(component.remainingXpPool).toBe(0);
  });

  it('does not apply a skill variant minimum to another variant', () => {
    fixture.componentRef.setInput('BaseAwards', ['wood', 'metal'].map(subskill => ({
      Stat: 'skill:craft', Params: { subskill }, Quantity: 20, source: 'Stage 1'
    })));
    fixture.componentRef.setInput('Reqs', [{ requirement: {
      Stat: 'skill:craft', Params: { subskill: 'wood' }, Op: '>=', Level: 2
    }, source: 'Stage 2' }]);
    fixture.detectChanges();
    const wood = () => component.SkillSummaries.find(item => item.ref.Params?.['subskill'] === 'wood')!;
    expect(wood()).toMatchObject({
      minLevel: 2, increaseTarget: 2, increaseCost: 30,
      reqs: [{ source: 'Stage 2', met: false }],
    });
    wood().increase.run();
    expect(wood().reqs).toMatchObject([{ source: 'Stage 2', met: true }]);
    expect(component.SkillSummaries.find(item => item.ref.Params?.['subskill'] === 'metal'))
      .toMatchObject({ minLevel: -1, increaseTarget: 1, increaseCost: 10, reqs: [] });
  });

  it('keeps mixed stat adjustments and provenance through parent persistence', () => {
    const base = [
      { Stat: 'attribute:might', Quantity: 125, source: 'Stage 1' },
      { Stat: 'trait:fortune', Quantity: 145, source: 'Stage 1' },
      { Stat: 'skill:craft', Params: { subskill: 'wood' }, Quantity: 27, source: 'Stage 1' }
    ];
    fixture.componentRef.setInput('BaseAwards', base);
    fixture.detectChanges();
    const emit = vi.spyOn(component.adjustmentsChange, 'emit');
    for (const section of ['attributes', 'traits', 'skills']) {
      const row = fixture.nativeElement.querySelector(
        `#wrapup-${section} app-wrap-up-stat-row`
      ) as HTMLElement;
      expect(row).not.toBeNull();
      const refund = row.querySelector('.attribute-controls button') as HTMLButtonElement;
      expect(refund.disabled).toBe(false);
      refund.click();
      fixture.detectChanges();
    }
    expect(component.remainingXpPool).toBe(577);
    const persisted = emit.mock.lastCall![0];
    expect(persisted).toEqual(expect.arrayContaining([
      expect.objectContaining({ Stat: 'attribute:might', Quantity: -25, source: 'Optimization' }),
      expect.objectContaining({ Stat: 'trait:fortune', Quantity: -45, source: 'Optimization' }),
      expect.objectContaining({ Stat: 'skill:craft', Params: { subskill: 'wood' }, Quantity: -7, source: 'Optimization' })
    ]));
    fixture.componentRef.setInput('Adjustments', persisted);
    fixture.componentRef.setInput('XpPool', 577);
    fixture.detectChanges();
    expect(component.remainingXpPool).toBe(577);
    expect(component.AttributeSummaries[0].totalXp).toBe(100);
    expect(component.TraitSummaries[0].totalXp).toBe(100);
    expect(component.SkillSummaries[0].totalXp).toBe(20);
  });
});

describe('section controls', () => {
  beforeEach(setup);

  it('does not remove an attained trait level on a second optimization click', () => {
    fixture.componentRef.setInput('BaseAwards', [{ Stat: 'trait:fortune', Quantity: 145, source: 'Stage 1' }]);
    fixture.detectChanges();
    const row = fixture.nativeElement.querySelector('#wrapup-traits .attribute-header') as HTMLElement;
    const button = row.querySelector('.attribute-controls button') as HTMLButtonElement;
    button.click();
    fixture.detectChanges();
    expect(component.TraitSummaries[0]).toMatchObject({ totalXp: 100, level: 1, decrease: { enabled: false } });
    expect(button.disabled).toBe(true);
    button.click();
    fixture.detectChanges();
    expect(component.TraitSummaries[0]).toMatchObject({ totalXp: 100, level: 1 });
    expect(fixture.nativeElement.querySelector('#wrapup-traits .attribute-header strong')?.textContent).toBe('Fortune');
    expect(component.remainingXpPool).toBe(545);
  });

  it('opens and closes the Natural Aptitude choice without spending XP', () => {
    const picker = component.naturalAptitude;
    const button = fixture.nativeElement.querySelector('#wrapup-traits > button');
    expect(picker.expanded()).toBe(false);
    button.click();
    expect(picker.expanded()).toBe(true);
    button.click();
    expect(picker.expanded()).toBe(false);
    expect(component.remainingXpPool).toBe(500);
  });

  it('toggles sections and rows without changing XP', () => {
    const section = fixture.nativeElement.querySelector('button[aria-controls="wrapup-attributes"]') as HTMLButtonElement;
    section.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#wrapup-attributes').hidden).toBe(true);
    expect(section.getAttribute('aria-expanded')).toBe('false');
    expect(fixture.nativeElement.querySelector('#wrapup-skills').hidden).toBe(false);
    expect(fixture.nativeElement.querySelector('#wrapup-traits').hidden).toBe(false);
    component.sections[0].toggle();
    fixture.detectChanges();
    expect(section.getAttribute('aria-expanded')).toBe('true');
    expect(fixture.nativeElement.querySelector('#wrapup-attributes').hidden).toBe(false);
    const row = fixture.nativeElement.querySelector('.attribute-row') as HTMLElement;
    const toggle = row.querySelector('.row-toggle') as HTMLButtonElement;
    toggle.click();
    fixture.detectChanges();
    expect(row.classList.contains('collapsed')).toBe(true);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(component.remainingXpPool).toBe(500);
  });

  it('orders requirement and experience provenance chronologically for every stat kind', () => {
    const sources = ['Wrap-up adjustment', 'Stage 10 - Later', 'Stage 2 - First', 'Stage 0 - Introduction', 'Character defaults', 'Stage 2 - Second', 'optimization'];
    const expected = ['Character defaults', 'Stage 0 - Introduction', 'Stage 2 - First', 'Stage 2 - Second', 'Stage 10 - Later', 'Wrap-up adjustment', 'optimization'];
    const stats = ['attribute:might', 'trait:fortune', 'skill:running'] as const;
    fixture.componentRef.setInput('BaseAwards', stats.flatMap(Stat => sources.map(source => ({ Stat, Quantity: 10, source }))));
    fixture.componentRef.setInput('Reqs', stats.flatMap(Stat => sources.map((source, index) => ({
      requirement: { Or: [{ Stat, Op: '>=' as const, Level: index }] }, source
    }))));
    fixture.detectChanges();
    const summaries = [component.AttributeSummaries.find(item => item.ref.Stat === 'attribute:might')!,
      component.TraitSummaries[0], component.SkillSummaries[0]];
    for (const summary of summaries) {
      expect(summary.exps.map(entry => entry.source)).toEqual(expected);
      expect(summary.reqs.map(entry => entry.source)).toEqual(expected);
    }
  });
});

describe('parameterized skills and attributes', () => {
  beforeEach(setup);

  it('optimizes and raises separate skill variants using discounted thresholds', () => {
    fixture.componentRef.setInput('BaseAwards', [
      { Stat: 'trait:fast-learner', Quantity: 100, source: 'Stage 1' },
      { Stat: 'skill:craft', Params: { subskill: 'wood' }, Quantity: 27, source: 'Stage 1' },
      { Stat: 'skill:craft', Params: { subskill: 'metal' }, Quantity: 20, source: 'Stage 2' }
    ]);
    fixture.detectChanges();
    const emit = vi.spyOn(component.adjustmentsChange, 'emit');
    const wood = component.SkillSummaries.find(item => item.ref.Params?.['subskill'] === 'wood')!;
    expect(wood).toMatchObject({ level: 1, excessXp: 3, increaseCost: 13 });
    wood.decrease.run();
    expect(component.SkillSummaries.find(item => item.key === wood.key)?.totalXp).toBe(24);
    expect(emit).toHaveBeenLastCalledWith(expect.arrayContaining([
      { Stat: 'skill:craft', Params: { subskill: 'wood' }, Quantity: -3, source: 'Optimization' }
    ]));
    component.SkillSummaries.find(item => item.key === wood.key)!.increase.run();
    expect(component.SkillSummaries.find(item => item.key === wood.key)?.level).toBe(2);
    expect(component.SkillSummaries.find(item => item.ref.Params?.['subskill'] === 'metal')?.totalXp).toBe(20);
  });

  it.each([
    ['trait:fast-learner', 'skill:running', 16],
    ['trait:slow-learner', 'skill:running', 24],
    ['trait:tech-empathy', 'skill:technician', 20],
    ['trait:gremlins', 'skill:technician', 20]
  ] as const)('uses %s when matching skill requirements', (trait, skill, threshold) => {
    fixture.componentRef.setInput('BaseAwards', [
      { Stat: trait, Quantity: 100, source: 'Stage 1' },
      { Stat: skill, Quantity: 5, source: 'Stage 1' }
    ]);
    fixture.componentRef.setInput('Reqs', [{ requirement: { Stat: skill, Op: '>=', Level: 0 }, source: 'Stage 2' }]);
    fixture.detectChanges();
    const emit = vi.spyOn(component.adjustmentsChange, 'emit');
    const item = component.SkillSummaries.find(item => item.ref.Stat === skill)!;
    expect(item.increaseCost).toBe(threshold - 5);
    expect(item.decrease.enabled).toBe(false);
    item.increase.run();
    expect(component.SkillSummaries.find(item => item.ref.Stat === skill)?.level).toBe(0);
    expect(emit).toHaveBeenLastCalledWith(expect.arrayContaining([
      expect.objectContaining({ Stat: skill, Quantity: threshold - 5, source: 'Requirements' })
    ]));
  });

  it('summarizes attributes and renders the available pool', () => {
    fixture.componentRef.setInput('BaseAwards', awards(
      { Stat: 'attribute:might', Quantity: 125 },
      { Stat: 'attribute:wit', Quantity: 100 }
    ));
    fixture.componentRef.setInput('XpPool', 200);
    fixture.detectChanges();

    const might = component.AttributeSummaries.find(item => item.ref.Stat === 'attribute:might');
    expect(might).toMatchObject({ level: 1, totalXp: 125, excessXp: 25, decrease: { enabled: true }, increase: { enabled: true } });
    expect(fixture.nativeElement.textContent).toContain('Available XP Pool: 200 XP');
    expect(fixture.nativeElement.textContent).toContain('Might');
  });

  it('renders each attribute experience amount with its provenance', () => {
    fixture.componentRef.setInput('BaseAwards', [{
      Stat: 'attribute:might', Quantity: 125, source: 'Stage 1 - Early Childhood'
    }]);
    fixture.detectChanges();

    const line = fixture.nativeElement.querySelector('.attribute-exp-line') as HTMLElement;
    expect(line.children[0].className).toBe('exp-source');
    expect(line.children[1].className).toBe('exp-amount');
    expect(line.querySelector('.exp-number')?.textContent?.trim()).toBe('+125');
    expect(line.querySelector('.exp-unit')?.textContent?.trim()).toBe('EXP');
    expect(line.querySelector('.exp-source')?.textContent?.trim()).toBe('Stage 1 - Early Childhood');
  });
});

describe('XP and trait requirements', () => {
  beforeEach(setup);

  it('combines experience entries by provenance and removes zero totals', () => {
    fixture.componentRef.setInput('BaseAwards', [
      { Stat: 'attribute:might', Quantity: 100, source: 'Optimization' },
      { Stat: 'attribute:might', Quantity: -100, source: 'Optimization' },
      { Stat: 'attribute:might', Quantity: 125, source: 'Requirements' },
      { Stat: 'attribute:might', Quantity: -25, source: 'Requirements' },
      { Stat: 'attribute:might', Quantity: 50, source: 'Wrap-up adjustment' },
      { Stat: 'attribute:might', Quantity: 25, source: 'Wrap-up adjustment' }
    ]);
    fixture.detectChanges();

    const lines = [...fixture.nativeElement.querySelectorAll('.attribute-exp-line')] as HTMLElement[];
    expect(lines.map(line => [
      line.querySelector('.exp-source')?.textContent?.trim(),
      line.querySelector('.exp-number')?.textContent?.trim()
    ])).toEqual([['Requirements', '+100'], ['Wrap-up adjustment', '+75']]);
  });

  it('renders trait requirements and experience with provenance', () => {
    fixture.componentRef.setInput('Reqs', [{
      requirement: { Stat: 'trait:fortune', Op: '>=', Level: 1 },
      source: 'Stage 2'
    }]);
    fixture.componentRef.setInput('BaseAwards', [{
      Stat: 'trait:fortune', Quantity: 25, source: 'Stage 1'
    }]);
    fixture.detectChanges();

    const traitRow = [...fixture.nativeElement.querySelectorAll('.attribute-row')]
      .find(row => row.querySelector('strong')?.textContent?.trim() === 'Fortune') as HTMLElement;
    expect(traitRow).toBeTruthy();
    expect(traitRow.querySelector('.req-source')?.textContent?.trim()).toBe('Stage 2');
    expect([...traitRow.querySelectorAll('.exp-source')]
      .map(source => source.textContent?.trim())
      .find(Boolean)).toBe('Stage 1');
    expect(traitRow.querySelector('.exp-number')?.textContent?.trim()).toBe('+25');
    expect(traitRow.querySelector('.req-item.incomplete')).not.toBeNull();
    const refund = traitRow.querySelector('.attribute-controls button') as HTMLButtonElement;
    expect(refund.disabled).toBe(true);
    const adjustments = vi.fn();
    component.adjustmentsChange.subscribe(adjustments);
    refund.click();
    expect(adjustments).not.toHaveBeenCalled();
    const traitDetails = traitRow.querySelector('.attribute-details') as HTMLElement;
    expect([...traitDetails.children].map(child => child.className)).toEqual([
      'attribute-reqs',
      'attribute-exps'
    ]);
  });

  it('excludes traits with zero total experience', () => {
    fixture.componentRef.setInput('BaseAwards', [{
      Stat: 'trait:fortune', Quantity: 25, source: 'Stage 1'
    }]);
    fixture.detectChanges();

    const traitRows = [...fixture.nativeElement.querySelectorAll('.attribute-row')]
      .filter(row => row.querySelector('strong')?.textContent?.trim() === 'Alternative ID');
    expect(traitRows).toHaveLength(0);
  });
});

describe('requirement display', () => {
  beforeEach(setup);

  it('renders an empty requirement row and trait level controls', () => {
    fixture.componentRef.setInput('BaseAwards', [{
      Stat: 'trait:fortune', Quantity: 125, source: 'Stage 1'
    }]);
    fixture.detectChanges();

    const traitRow = [...fixture.nativeElement.querySelectorAll('.attribute-row')]
      .find(row => row.querySelector('strong')?.textContent?.trim() === 'Fortune') as HTMLElement;
    expect(traitRow.querySelector('.attribute-req-line')?.textContent?.trim()).toBe('');
    expect(traitRow.querySelector('.attribute-controls')?.textContent).toContain('Level 1');
    expect(traitRow.querySelectorAll('.attribute-controls button')).toHaveLength(2);
  });

  it('renders the source after each requirement operator', () => {
    fixture.componentRef.setInput('Reqs', [{
      requirement: { And: [{ Stat: 'attribute:might', Op: '>=', Level: 1 }] },
      source: 'Stage 1 - Small Years'
    }]);
    fixture.detectChanges();

    const line = fixture.nativeElement.querySelector('.attribute-req-line') as HTMLElement;
    expect(line.querySelector('.compact-label.stat-label')).toBeNull();
    expect(line.textContent).toContain('>= 1');
    expect(line.textContent).toContain('Stage 1 - Small Years');
  });

  it('renders requirements in the attribute header without repeating the attribute label', () => {
    fixture.componentRef.setInput('Reqs', [{
      requirement: { Stat: 'attribute:might', Op: '>=', Level: 1 },
      source: 'Stage 1 - Small Years'
    }]);
    fixture.detectChanges();

    const row = fixture.nativeElement.querySelector('.attribute-row') as HTMLElement;
    const header = row.querySelector('.attribute-header') as HTMLElement;
    expect(header.querySelector('.attribute-reqs')).toBeTruthy();
    expect(header.querySelector('.compact-label.stat-label')).toBeNull();
    expect(header.textContent).toContain('>= 1');
    expect(header.textContent).toContain('Stage 1 - Small Years');
    expect(row.querySelector('.attribute-header + .attribute-reqs')).toBeNull();
  });

  it('uses only XP above level zero when calculating the first attribute increase', () => {
    fixture.componentRef.setInput('BaseAwards', awards({ Stat: 'attribute:might', Quantity: 25 }));
    fixture.componentRef.setInput('XpPool', 75);
    fixture.detectChanges();

    const might = component.AttributeSummaries.find(item => item.ref.Stat === 'attribute:might')!;
    expect(might.increase.enabled).toBe(true);
    might.increase.run();

    expect(component.remainingXpPool).toBe(0);
    expect(component.AttributeSummaries.find(item => item.ref.Stat === 'attribute:might')!.totalXp).toBe(100);
  });
});

describe('adjustment events', () => {
  beforeEach(setup);

  it('emits adjustments and refunds optimized excess XP', () => {
    const pool = vi.fn();
    const adjustments = vi.fn();
    component.xpPoolChange.subscribe(pool);
    component.adjustmentsChange.subscribe(adjustments);
    fixture.componentRef.setInput('BaseAwards', awards({ Stat: 'attribute:might', Quantity: 125 }));
    fixture.componentRef.setInput('XpPool', 0);
    fixture.detectChanges();

    (fixture.nativeElement.querySelector('.attribute-controls button:first-of-type') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(component.remainingXpPool).toBe(25);
    expect(pool).toHaveBeenLastCalledWith(25);
    expect(adjustments).toHaveBeenLastCalledWith([{
      Stat: 'attribute:might', Quantity: -25, source: 'Optimization'
    }]);
    expect(component.AttributeSummaries.find(item => item.ref.Stat === 'attribute:might')?.exps)
      .toContainEqual({ Stat: 'attribute:might', Quantity: -25, source: 'Optimization' });
    expect(fixture.nativeElement.textContent).toContain('Optimization');
  });

  it('updates the attribute and XP pool when the increment and decrement buttons are clicked', () => {
    fixture.componentRef.setInput('BaseAwards', awards({ Stat: 'attribute:might', Quantity: 125 }));
    fixture.componentRef.setInput('XpPool', 75);
    fixture.detectChanges();

    const row = fixture.nativeElement.querySelector('.attribute-row') as HTMLElement;
    const [decrement, increment] = row.querySelectorAll('.attribute-controls button');

    (increment as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(component.AttributeSummaries.find(item => item.ref.Stat === 'attribute:might')?.totalXp).toBe(200);
    expect(component.remainingXpPool).toBe(0);

    // The parent persists the adjustment and sends the resulting ledger back.
    fixture.componentRef.setInput('BaseAwards', awards({ Stat: 'attribute:might', Quantity: 125 }));
    fixture.componentRef.setInput('Adjustments', awards({ Stat: 'attribute:might', Quantity: 75 }));
    fixture.componentRef.setInput('XpPool', 0);
    fixture.detectChanges();
    expect(component.AttributeSummaries.find(item => item.ref.Stat === 'attribute:might')?.totalXp).toBe(200);

    (fixture.nativeElement.querySelector('.attribute-controls button:first-of-type') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(component.AttributeSummaries.find(item => item.ref.Stat === 'attribute:might')?.totalXp).toBe(100);
    expect(component.remainingXpPool).toBe(100);
  });

  it('raises an attribute to its minimum requirement with one increment click', () => {
    const adjustments = vi.fn();
    component.adjustmentsChange.subscribe(adjustments);
    fixture.componentRef.setInput('Reqs', [{ Stat: 'attribute:might', Op: '>=', Level: 2 }]);
    fixture.componentRef.setInput('BaseAwards', []);
    fixture.componentRef.setInput('XpPool', 200);
    fixture.detectChanges();

    const row = fixture.nativeElement.querySelector('.attribute-row') as HTMLElement;
    (row.querySelector('button[title^="Raise"]') as HTMLButtonElement).click();
    fixture.detectChanges();

    const might = component.AttributeSummaries.find(item => item.ref.Stat === 'attribute:might')!;
    expect(might.level).toBe(2);
    expect(might.totalXp).toBe(200);
    expect(component.remainingXpPool).toBe(0);
    expect(adjustments).toHaveBeenLastCalledWith([
      { Stat: 'attribute:might', Quantity: 200, source: 'Requirements' }
    ]);
  });
});

describe('minimums and limits', () => {
  beforeEach(setup);

  it('disables decrement when reducing would leave the attribute below its minimum', () => {
    fixture.componentRef.setInput('Reqs', [{ Stat: 'attribute:might', Op: '>=', Level: 2 }]);
    fixture.componentRef.setInput('BaseAwards', awards({ Stat: 'attribute:might', Quantity: 190 }));
    fixture.componentRef.setInput('XpPool', 0);
    fixture.detectChanges();

    const might = component.AttributeSummaries.find(item => item.ref.Stat === 'attribute:might')!;
    const decrement = fixture.nativeElement.querySelector('.attribute-controls button:first-of-type') as HTMLButtonElement;
    expect(might.level).toBe(1);
    expect(might.decrease.enabled).toBe(false);
    expect(decrement.disabled).toBe(true);

    fixture.componentRef.setInput('BaseAwards', awards({ Stat: 'attribute:might', Quantity: 200 }));
    fixture.detectChanges();
    expect(component.AttributeSummaries.find(item => item.ref.Stat === 'attribute:might')!.decrease.enabled).toBe(false);
    expect(decrement.disabled).toBe(true);
  });

  it('does not enable another attribute optimization for any attribute pair', () => {
    const attributes = testRules().catalog.statsOfKind('attribute');
    const rows = () => [...fixture.nativeElement.querySelectorAll('.attribute-row')] as HTMLElement[];
    const rowFor = (label: string) => rows().find(
      row => row.querySelector('strong')?.textContent?.trim() === label
    )!;

    for (const source of attributes) {
      for (const target of attributes) {
        if (source.Id === target.Id) continue;

        const baseAwards = awards(
          { Stat: source.Id, Quantity: 175 },
          { Stat: target.Id, Quantity: 100 }
        );
        fixture.componentRef.setInput('BaseAwards', baseAwards);
        fixture.componentRef.setInput('XpPool', 0);
        fixture.detectChanges();

    const sourceDecrement = rowFor(source.Label).querySelector('.attribute-controls button:first-of-type') as HTMLButtonElement;
    const targetDecrement = rowFor(target.Label).querySelector('.attribute-controls button:first-of-type') as HTMLButtonElement;
        expect(sourceDecrement.disabled, `${source.Label} should be optimizable`).toBe(false);
        expect(targetDecrement.disabled, `${target.Label} should not be optimizable`).toBe(true);

        sourceDecrement.click();
        fixture.detectChanges();
        expect(targetDecrement.disabled, `${source.Label} must not enable ${target.Label}`).toBe(true);

        // Simulate the parent persisting the source adjustment and re-rendering the child.
        fixture.componentRef.setInput('BaseAwards', baseAwards);
        fixture.componentRef.setInput('Adjustments', awards({ Stat: source.Id, Quantity: -75 }));
        fixture.detectChanges();
    const updatedTargetDecrement = rowFor(target.Label).querySelector('.attribute-controls button:first-of-type') as HTMLButtonElement;
        expect(updatedTargetDecrement.disabled, `${source.Label} must not enable ${target.Label} after persistence`).toBe(true);
      }
    }
  });

  it('fixes minimum attributes using available pool and reports its cost', () => {
    fixture.componentRef.setInput('Reqs', [{ Stat: 'attribute:might', Op: '>=', Level: 2 }]);
    fixture.componentRef.setInput('BaseAwards', awards(
      { Stat: 'attribute:might', Quantity: 125 },
      { Stat: 'attribute:wit', Quantity: 100 }
    ));
    fixture.componentRef.setInput('XpPool', 75);
    fixture.detectChanges();

    expect(component.AttributeSummaries.find(item => item.ref.Stat === 'attribute:might')).toMatchObject({ totalXp: 125, level: 1, minLevel: 2 });
    const minimums = component.attributeMinimums;
    const emit = vi.spyOn(component.adjustmentsChange, 'emit');
    expect(minimums.cost).toBe(75);
    expect(minimums.canFix).toBe(true);
    minimums.fix();
    expect(minimums.cost).toBe(0);
    expect(minimums.canFix).toBe(false);
    minimums.fix();
    expect(emit).toHaveBeenCalledExactlyOnceWith([
      { Stat: 'attribute:might', Quantity: 75, source: 'Requirements' },
    ]);
    expect(component.remainingXpPool).toBe(0);
    expect(component.AttributeSummaries.find(item => item.ref.Stat === 'attribute:might')!.level).toBe(2);
  });
});

describe('adjustment resets', () => {
  beforeEach(setup);

  it('clears wrap-up adjustments when the ledger or awards input changes', () => {
    fixture.componentRef.setInput('BaseAwards', awards({ Stat: 'attribute:might', Quantity: 125 }));
    fixture.componentRef.setInput('XpPool', 100);
    fixture.detectChanges();
    component.AttributeSummaries.find(item => item.ref.Stat === 'attribute:might')!.increase.run();
    expect(component.remainingXpPool).toBe(25);

    fixture.componentRef.setInput('Adjustments', [{ Stat: 'attribute:wit', Quantity: 10 }]);
    fixture.detectChanges();
    expect(component.remainingXpPool).toBe(100);
    const emit = vi.spyOn(component.adjustmentsChange, 'emit');
    component.AttributeSummaries.find(item => item.ref.Stat === 'attribute:might')!.increase.run();
    expect(emit).toHaveBeenCalledExactlyOnceWith([
      { Stat: 'attribute:wit', Quantity: 10 },
      { Stat: 'attribute:might', Quantity: 75, source: 'Wrap-up adjustment' },
    ]);
  });

  it('reflects an increase in the requirement status', () => {
    fixture.componentRef.setInput('Reqs', [{ Stat: 'attribute:might', Op: '>=', Level: 1 }]);
    fixture.componentRef.setInput('BaseAwards', []);
    fixture.componentRef.setInput('XpPool', 100);
    fixture.detectChanges();
    const before = component.AttributeSummaries.find(item => item.ref.Stat === 'attribute:might')!;
    expect(before.reqs[0].met).toBe(false);

    before.increase.run();
    expect(component.AttributeSummaries.find(item => item.ref.Stat === 'attribute:might')!.reqs[0].met).toBe(true);
  });
});
