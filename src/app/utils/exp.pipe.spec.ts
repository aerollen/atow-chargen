import { beforeEach, describe, expect, it } from 'vitest';
import { testRules } from '../rules-engine/testing/fixtures';
import { ExpPipe } from './exp.pipe';
import { RulesService } from '../rules-engine/rules.service';
import { TestBed } from '@angular/core/testing';

describe('signed XP labels', () => {
  let pipe: ExpPipe;

  beforeEach(() => {  
    TestBed.configureTestingModule({
      providers: [{ provide: RulesService, useValue: testRules() }],
    });
    pipe = TestBed.runInInjectionContext(() => new ExpPipe());
  });

  it('shows an award as label and signed amount', () => {
    expect(pipe.transform({ Stat: 'attribute:might', Quantity: 25 })).toBe('Might +25 EXP');
    expect(pipe.transform({ Stat: 'attribute:wit', Quantity: -10 })).toBe('Wit -10 EXP');
  });

  it('shows either half when asked, letting long labels break after a slash', () => {
    const award = { Stat: 'skill:craft', Params: { subskill: 'wood' }, Quantity: 30 } as const;
    expect(pipe.transform(award, 'label')).toBe('Craft/​Wood');
    expect(pipe.transform(award, 'amount')).toBe('+30 EXP');
  });

  it('shows nothing for nothing', () => {
    expect(pipe.transform(undefined)).toBe('');
  });
});
