import { describe, expect, it } from 'vitest';
import { AffiliationBenefits } from './affiliation-benefits';
import { testRules, year } from './testing/fixtures';

describe('affiliation XP and bindings', () => {
  it('binds affiliation experience and totals its awards', () => {
    const affiliation = testRules().affiliations(year(100))[0];
    const benefits = new AffiliationBenefits(affiliation);
    expect(benefits.experience).toContainEqual({ Stat: 'skill:lore', Params: { subskill: 'north' }, Quantity: 20 });
    expect(benefits.subtotal).toBe(120);
  });

  it('applies inherited bindings while allowing subaffiliation bindings to take precedence', () => {
    const subaffiliation = testRules().affiliations(year(100))[0].Subaffiliations[0];
    const benefits = new AffiliationBenefits({
      ...subaffiliation,
      Bindings: { home: 'coast' },
      Experience: [{ Stat: 'skill:lore', Params: { subskill: { Bind: 'home' } }, Quantity: 20 }]
    }, { home: 'north' });
    expect(benefits.experience).toEqual([{ Stat: 'skill:lore', Params: { subskill: 'coast' }, Quantity: 20 }]);
    expect(benefits.subtotal).toBe(20);
  });
});
