import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { provideTestRules } from '../../../rules-engine/testing/fixtures';
import { ReqPipe } from '../../../utils/requirement.pipe';
import { ReqDisplayComponent } from '../../../utils/reqs/requirement-display.component';
import { WrapUpStatRow, WrapUpStatRowComponent } from './wrap-up-stat-row.component';

describe('XP action limits', () => {
  it('holds stat display state and guarded XP actions', () => {
    const run = vi.fn();
    const row = new WrapUpStatRow(
      'Might',
      'Level 1 (125 XP)',
      [{ req: { Stat: 'attribute:might', Op: '>=', Level: 2 }, source: 'Stage 2', met: false }],
      [{ source: 'Training', Quantity: 150 }],
      { enabled: true, title: 'Raise to Minimum (+75 XP)', run },
      { enabled: false, title: 'Cannot optimize', run: vi.fn() },
    );
    expect(row.label).toBe('Might');
    expect(row.levelText).toBe('Level 1 (125 XP)');
    expect(row.increase.enabled).toBe(true);
    row.increase.run();
    expect(run).toHaveBeenCalledOnce();
    expect(row.decrease.enabled).toBe(false);
  });
});

describe('stat details and XP adjustments', () => {
  const row: WrapUpStatRow = {
    increase: { enabled: true, title: 'Raise to Minimum (+75 XP)', run: vi.fn() },
    decrease: { enabled: true, title: 'Optimize +25 XP', run: vi.fn() },
    label: 'Might',
    levelText: 'Level 1 (125 XP)',
    reqs: [
      { req: { Stat: 'attribute:might', Op: '>=', Level: 2 }, source: 'Stage 2', met: false },
      { req: { Stat: 'attribute:might', Op: '>=', Level: 1 }, source: 'Stage 1', met: true },
    ],
    exps: [{ source: 'Training', Quantity: 150 }, { source: 'Optimization', Quantity: -25 }],
  };
  let fixture: ComponentFixture<WrapUpStatRowComponent>;
  let host: HTMLElement;

  function show(overrides: Partial<WrapUpStatRow> = {}): void {
    fixture.componentRef.setInput('row', { ...row, ...overrides });
    fixture.detectChanges();
  }

  beforeEach(() => {
    vi.clearAllMocks();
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
    expect(row.increase.run).not.toHaveBeenCalled();
    expect(row.decrease.run).not.toHaveBeenCalled();
  });

  it.each([['Increase', 'increase'], ['Decrease', 'decrease']] as const)(
    'calls the row action for %s only when enabled',
    (label, direction) => {
      show();
      const button = host.querySelector<HTMLButtonElement>(`button[aria-label="${label} Might"]`)!;

      expect(button.title).toBe(row[direction].title);
      button.click();
      expect(row[direction].run).toHaveBeenCalledExactlyOnceWith();

      show({ [direction]: { ...row[direction], enabled: false } });
      expect(button.disabled).toBe(true);
      button.click();
      expect(row[direction].run).toHaveBeenCalledTimes(1);
    },
  );
});
