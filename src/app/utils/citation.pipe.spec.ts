import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { RulesService } from '../rules-engine/rules.service';
import { testRules } from '../rules-engine/testing/fixtures';
import { CitationPipe } from './citation.pipe';

describe('book and page formatting', () => {
  let pipe: CitationPipe;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [{ provide: RulesService, useValue: testRules() }],
    });
    pipe = TestBed.runInInjectionContext(() => new CitationPipe());
  });

  it('names the book and page', () => {
    expect(pipe.transform({ Book: 'book:core', Page: 12 })).toBe('See Core, pg: 12');
  });

  it('says when there is no citation', () => {
    expect(pipe.transform(undefined)).toBe('No Citation given!');
  });
});