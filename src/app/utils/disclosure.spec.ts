import { expect, it } from 'vitest';
import { disclosure } from './disclosure';

it('shows the open indicator while locked without changing the collapse preference', () => {
  let enabled = true;
  const panel = disclosure(false, () => enabled);
  expect(panel.indicator()).toBe('▸');

  enabled = false;
  panel.toggle();
  expect(panel.expanded()).toBe(true);
  expect(panel.indicator()).toBe('▾');

  enabled = true;
  expect(panel.indicator()).toBe('▸');
  panel.toggle();
  expect(panel.indicator()).toBe('▾');
});
