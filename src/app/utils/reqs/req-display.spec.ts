import { describe, expect, it } from 'vitest';
import { ReqDisplay } from './req-display';

describe('requirement visibility', () => {
  it('reports visibility for undefined vs present requirements', () => {
    expect(new ReqDisplay(undefined).isVisible()).toBe(false);
    expect(new ReqDisplay({ Stat: 'attr:str', Op: '>=', Level: 3 }).isVisible()).toBe(true);
  });
});
