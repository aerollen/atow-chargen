import { describe, expect, it } from 'vitest';
import { testRules } from '../../../../rules-engine/testing/fixtures';
import { DefaultReqs } from './default-reqs';

describe('DefaultReqs', () => {
  it('returns the universal character requirements', () => {
    const model = new DefaultReqs(testRules());
    const prereq = testRules().files.defaults.Prereq;
    expect(model.reqs()).toEqual(prereq ? [prereq] : []);
  });
});
