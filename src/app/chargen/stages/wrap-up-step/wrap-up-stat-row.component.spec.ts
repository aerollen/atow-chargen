import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { provideTestRules } from '../../../rules-engine/testing/fixtures';
import { ReqPipe } from '../../../utils/requirement.pipe';
import { ReqDisplayComponent } from '../../../utils/reqs/requirement-display.component';
import { WrapUpStatRowComponent, type WrapUpStatRow } from './wrap-up-stat-row.component';

describe('WrapUpStatRowComponent', () => {
  const row: WrapUpStatRow = {
    key: 'attribute:might',
    label: 'Might',
    levelText: 'Level 1 (125 XP)',
    reqs: [
      { req: { Stat: 'attribute:might', Op: '>=', Level: 2 }, source: 'Stage 2', met: false },
      { req: { Stat: 'attribute:might', Op: '>=', Level: 1 }, source: 'Stage 1', met: true },
    ],
    exps: [{ source: 'Training', Quantity: 150 }, { source: 'Optimization', Quantity: -25 }],
    canIncrease: true,
    canDecrease: true,
    increaseTitle: 'Raise to Minimum (+75 XP)',
    decreaseTitle: 'Optimize +25 XP',
  };
  let fixture: ComponentFixture<WrapUpStatRowComponent>;
  let host: HTMLElement;

  function show(overrides: Partial<WrapUpStatRow> = {}): void {
    fixture.componentRef.setInput('row', { ...row, ...overrides });
    fixture.detectChanges();
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [WrapUpStatRowComponent, ReqDisplayComponent, ReqPipe],
      providers: [provideTestRules()],
    });
    fixture = TestBed.createComponent(WrapUpStatRowComponent);
    host = fixture.nativeElement;
  });

  it('shows requirements and signed XP with their sources, marking only unmet requirements', () => {
    show();
    const requirements = [...host.querySelectorAll('.attribute-req-line')];
    expect(requirements.map(line => line.querySelector('.req-source')?.textContent)).toEqual(['Stage 2', 'Stage 1']);
    expect(requirements[0].querySelector('.req-item')?.textContent).toContain('2');
    expect(requirements[0].querySelector('.req-item.incomplete')).not.toBeNull();
    expect(requirements[1].querySelector('.req-item.incomplete')).toBeNull();
    expect([...host.querySelectorAll('.exp-source')].map(source => source.textContent)).toEqual(['Training', 'Optimization']);
    expect([...host.querySelectorAll('.exp-number')].map(amount => amount.textContent)).toEqual(['+150', '-25']);
    expect(host.querySelector('.level-status')?.textContent).toContain(row.levelText);
  });

  it('collapses and expands the XP details without emitting an adjustment', () => {
    show();
    const adjustment = vi.fn();
    fixture.componentInstance.adjustment.subscribe(adjustment);
    const toggle = host.querySelector<HTMLButtonElement>('button[aria-label="Might experience"]')!;

    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    toggle.click();
    fixture.detectChanges();
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(host.querySelector('.collapsed .attribute-exps')).not.toBeNull();
    toggle.click();
    fixture.detectChanges();
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(host.querySelector('.collapsed')).toBeNull();
    expect(adjustment).not.toHaveBeenCalled();
  });

  it.each([['Increase', 'increase'], ['Decrease', 'decrease']] as const)(
    'emits the row key and direction for %s only when enabled',
    (label, direction) => {
      show();
      const adjustment = vi.fn();
      fixture.componentInstance.adjustment.subscribe(adjustment);
      const button = host.querySelector<HTMLButtonElement>(`button[aria-label="${label} Might"]`)!;

      expect(button.title).toBe(row[`${direction}Title`]);
      button.click();
      expect(adjustment).toHaveBeenCalledExactlyOnceWith({ key: row.key, direction });

      show(direction === 'increase' ? { canIncrease: false } : { canDecrease: false });
      expect(button.disabled).toBe(true);
      button.click();
      expect(adjustment).toHaveBeenCalledTimes(1);
    },
  );
});
