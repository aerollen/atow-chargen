import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { RulesService } from '../rules-engine/rules.service';
import { testRules } from '../rules-engine/testing/fixtures';
import { ArchtypePipe } from './archtype.pipe';

describe('archetype labels', () => {
  let pipe: ArchtypePipe;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [{ provide: RulesService, useValue: testRules() }],
    });
    pipe = TestBed.runInInjectionContext(() => new ArchtypePipe());
  });

  it('shows an archetype label, or the id when unknown', () => {
    expect(pipe.transform('archetype:hero')).toBe('Hero');
    expect(pipe.transform('archetype:unknown')).toBe('archetype:unknown');
  });

  it('turns text into an archetype id only when the rules define it', () => {
    const rules = testRules();
    expect(rules.archetype('archetype:hero')).toBe('archetype:hero');
    expect(rules.archetype('archetype:villain')).toBeUndefined();
    expect(rules.archetype('hero')).toBeUndefined();
  });
});