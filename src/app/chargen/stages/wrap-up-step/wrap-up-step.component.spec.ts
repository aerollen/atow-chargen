import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ReqDisplayComponent } from '../../../utils/reqs/requirement-display.component';
import { ReqPipe } from '../../../utils/requirement.pipe';
import { provideTestRules, testRules } from '../../../rules-engine/testing/fixtures';
import { Award } from '../../../rules-engine/experience';
import { WrapUpStepComponent } from './wrap-up-step.component';

describe('WrapUpStepComponent', () => {
  let component: WrapUpStepComponent;
  let fixture: ComponentFixture<WrapUpStepComponent>;
  const awards = (...entries: Award[]): Award[] => entries;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [WrapUpStepComponent, ReqDisplayComponent, ReqPipe],
      providers: [provideTestRules()],
    }).compileComponents();

    fixture = TestBed.createComponent(WrapUpStepComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('Reqs', []);
    fixture.componentRef.setInput('BaseAwards', []);
    fixture.componentRef.setInput('Adjustments', []);
    fixture.componentRef.setInput('XpPool', 500);
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('summarizes attributes and renders the available pool', () => {
    fixture.componentRef.setInput('BaseAwards', awards(
      { Stat: 'attribute:might', Quantity: 125 },
      { Stat: 'attribute:wit', Quantity: 100 }
    ));
    fixture.componentRef.setInput('XpPool', 200);
    fixture.detectChanges();

    const might = component.AttributeSummaries.find(item => item.attribute.Id === 'attribute:might');
    expect(might).toMatchObject({ level: 1, totalXp: 125, excessXp: 25, canDecrease: true, canIncrease: true });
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

  it('combines experience entries by provenance and removes zero totals', () => {
    fixture.componentRef.setInput('BaseAwards', [
      { Stat: 'attribute:might', Quantity: 100, source: 'optimization' },
      { Stat: 'attribute:might', Quantity: -100, source: 'optimization' },
      { Stat: 'attribute:might', Quantity: 125, source: 'requirements' },
      { Stat: 'attribute:might', Quantity: -25, source: 'requirements' },
      { Stat: 'attribute:might', Quantity: 50, source: 'Wrap-up adjustment' },
      { Stat: 'attribute:might', Quantity: 25, source: 'Wrap-up adjustment' }
    ]);
    fixture.detectChanges();

    const lines = [...fixture.nativeElement.querySelectorAll('.attribute-exp-line')] as HTMLElement[];
    expect(lines.map(line => [
      line.querySelector('.exp-source')?.textContent?.trim(),
      line.querySelector('.exp-number')?.textContent?.trim()
    ])).toEqual([['requirements', '+100'], ['Wrap-up adjustment', '+75']]);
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
    expect(traitRow.querySelector('.attribute-controls')).toBeNull();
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

  it('renders an empty requirement row and trait level controls', () => {
    fixture.componentRef.setInput('BaseAwards', [{
      Stat: 'trait:fortune', Quantity: 125, source: 'Stage 1'
    }]);
    fixture.detectChanges();

    const traitRow = [...fixture.nativeElement.querySelectorAll('.attribute-row')]
      .find(row => row.querySelector('strong')?.textContent?.trim() === 'Fortune') as HTMLElement;
    expect(traitRow.querySelector('.attribute-req-line')?.textContent?.trim()).toBe('');
    expect(traitRow.querySelector('.trait-controls')?.textContent).toContain('Level 1');
    expect(traitRow.querySelectorAll('.trait-controls button')).toHaveLength(2);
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

    const might = component.AttributeSummaries.find(item => item.attribute.Id === 'attribute:might')!;
    expect(might.canIncrease).toBe(true);
    component.increaseAttribute(might);

    expect(component.remainingXpPool).toBe(0);
    expect(component.AttributeSummaries.find(item => item.attribute.Id === 'attribute:might')!.totalXp).toBe(100);
  });

  it('emits adjustments and refunds optimized excess XP', () => {
    const pool = vi.fn();
    const adjustments = vi.fn();
    component.xpPoolChange.subscribe(pool);
    component.adjustmentsChange.subscribe(adjustments);
    fixture.componentRef.setInput('BaseAwards', awards({ Stat: 'attribute:might', Quantity: 125 }));
    fixture.componentRef.setInput('XpPool', 0);
    fixture.detectChanges();

    (fixture.nativeElement.querySelector('.attribute-row button:first-of-type') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(component.remainingXpPool).toBe(25);
    expect(pool).toHaveBeenLastCalledWith(25);
    expect(adjustments).toHaveBeenLastCalledWith([{
      Stat: 'attribute:might', Quantity: -25, source: 'optimization'
    }]);
    expect(component.AttributeSummaries.find(item => item.attribute.Id === 'attribute:might')?.exps)
      .toContainEqual({ Stat: 'attribute:might', Quantity: -25, source: 'optimization' });
    expect(fixture.nativeElement.textContent).toContain('optimization');
  });

  it('updates the attribute and XP pool when the increment and decrement buttons are clicked', () => {
    fixture.componentRef.setInput('BaseAwards', awards({ Stat: 'attribute:might', Quantity: 125 }));
    fixture.componentRef.setInput('XpPool', 75);
    fixture.detectChanges();

    const row = fixture.nativeElement.querySelector('.attribute-row') as HTMLElement;
    const [decrement, increment] = row.querySelectorAll('button');

    (increment as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(component.AttributeSummaries.find(item => item.attribute.Id === 'attribute:might')?.totalXp).toBe(200);
    expect(component.remainingXpPool).toBe(0);

    // The parent persists the adjustment and sends the resulting ledger back.
    fixture.componentRef.setInput('BaseAwards', awards({ Stat: 'attribute:might', Quantity: 125 }));
    fixture.componentRef.setInput('Adjustments', awards({ Stat: 'attribute:might', Quantity: 75 }));
    fixture.componentRef.setInput('XpPool', 0);
    fixture.detectChanges();
    expect(component.AttributeSummaries.find(item => item.attribute.Id === 'attribute:might')?.totalXp).toBe(200);

    (fixture.nativeElement.querySelector('.attribute-row button:first-of-type') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(component.AttributeSummaries.find(item => item.attribute.Id === 'attribute:might')?.totalXp).toBe(100);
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

    const might = component.AttributeSummaries.find(item => item.attribute.Id === 'attribute:might')!;
    expect(might.level).toBe(2);
    expect(might.totalXp).toBe(200);
    expect(component.remainingXpPool).toBe(0);
    expect(adjustments).toHaveBeenLastCalledWith([
      { Stat: 'attribute:might', Quantity: 200, source: 'requirements' }
    ]);
  });

  it('disables decrement when reducing would leave the attribute below its minimum', () => {
    fixture.componentRef.setInput('Reqs', [{ Stat: 'attribute:might', Op: '>=', Level: 2 }]);
    fixture.componentRef.setInput('BaseAwards', awards({ Stat: 'attribute:might', Quantity: 190 }));
    fixture.componentRef.setInput('XpPool', 0);
    fixture.detectChanges();

    const might = component.AttributeSummaries.find(item => item.attribute.Id === 'attribute:might')!;
    const decrement = fixture.nativeElement.querySelector('.attribute-row button:first-of-type') as HTMLButtonElement;
    expect(might.level).toBe(1);
    expect(might.canDecrease).toBe(false);
    expect(decrement.disabled).toBe(true);

    fixture.componentRef.setInput('BaseAwards', awards({ Stat: 'attribute:might', Quantity: 200 }));
    fixture.detectChanges();
    expect(component.AttributeSummaries.find(item => item.attribute.Id === 'attribute:might')!.canDecrease).toBe(false);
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

        const sourceDecrement = rowFor(source.Label).querySelector('button:first-of-type') as HTMLButtonElement;
        const targetDecrement = rowFor(target.Label).querySelector('button:first-of-type') as HTMLButtonElement;
        expect(sourceDecrement.disabled, `${source.Label} should be optimizable`).toBe(false);
        expect(targetDecrement.disabled, `${target.Label} should not be optimizable`).toBe(true);

        sourceDecrement.click();
        fixture.detectChanges();
        expect(targetDecrement.disabled, `${source.Label} must not enable ${target.Label}`).toBe(true);

        // Simulate the parent persisting the source adjustment and re-rendering the child.
        fixture.componentRef.setInput('BaseAwards', baseAwards);
        fixture.componentRef.setInput('Adjustments', awards({ Stat: source.Id, Quantity: -75 }));
        fixture.detectChanges();
        const updatedTargetDecrement = rowFor(target.Label).querySelector('button:first-of-type') as HTMLButtonElement;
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

    expect(component.AttributeSummaries.find(item => item.attribute.Id === 'attribute:might')).toMatchObject({ totalXp: 125, level: 1, minLevel: 2 });
    expect(component.minimumFixCost).toBe(75);
    expect(component.canFixMinimums).toBe(true);
    component.fixAttributeMinimums();
    expect(component.remainingXpPool).toBe(0);
    expect(component.AttributeSummaries.find(item => item.attribute.Id === 'attribute:might')!.level).toBe(2);
  });

  it('clears wrap-up adjustments when the ledger or awards input changes', () => {
    fixture.componentRef.setInput('BaseAwards', awards({ Stat: 'attribute:might', Quantity: 125 }));
    fixture.componentRef.setInput('XpPool', 100);
    fixture.detectChanges();
    component.increaseAttribute(component.AttributeSummaries.find(item => item.attribute.Id === 'attribute:might')!);
    expect(component.remainingXpPool).toBe(25);

    fixture.componentRef.setInput('Adjustments', [{ Stat: 'attribute:wit', Quantity: 10 }]);
    fixture.detectChanges();
    expect(component.remainingXpPool).toBe(100);
  });

  it('reflects an increase in the requirement status', () => {
    fixture.componentRef.setInput('Reqs', [{ Stat: 'attribute:might', Op: '>=', Level: 1 }]);
    fixture.componentRef.setInput('BaseAwards', []);
    fixture.componentRef.setInput('XpPool', 100);
    fixture.detectChanges();
    const before = component.AttributeSummaries.find(item => item.attribute.Id === 'attribute:might')!;
    expect(before.reqs[0].met).toBe(false);

    component.increaseAttribute(before);
    expect(component.AttributeSummaries.find(item => item.attribute.Id === 'attribute:might')!.reqs[0].met).toBe(true);
  });
});
