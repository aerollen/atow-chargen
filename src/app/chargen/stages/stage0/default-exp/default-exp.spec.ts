import { describe, expect, it } from 'vitest';
import { testRules } from '../../../../rules-engine/testing/fixtures';
import { DefaultExp } from './default-exp';

describe('DefaultExp', () => {
  it('returns the universal starting XP awards', () => {
    const model = new DefaultExp(testRules());
    expect(model.awards().length).toBeGreaterThan(0);
  });
});
