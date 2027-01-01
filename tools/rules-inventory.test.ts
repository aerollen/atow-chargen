import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { Rules } from '../src/app/rules-engine/rules';
import { bundledRules as files } from '../src/app/rules-engine/rules-files';
import { eventInfo } from '../src/app/rules-engine/timeline';
import { validateRules } from '../src/app/rules-engine/validate';

test('bundled references resolve', () => {
  // Registration can precede implementation, so unused books are advisory.
  const cited = new Set<string>();
  JSON.stringify(files, (key, value) => {
    if (key === 'Book') cited.add(value);
    return value;
  });
  const unused = files.books.Books.filter(book => !cited.has(book.Id));
  if (unused.length) console.log('Uncited books:', unused.map(book => book.Label).join(', '));
  expect(validateRules(new Rules(files))).toEqual([]);
});

test('current inventory matches the audit table', () => {
  const audit = readFileSync(new URL('../RULES-AUDIT.md', import.meta.url), 'utf8');
  const counts = {
    Affiliations: [files.affiliations.Affiliations.length, files.affiliations.Subaffiliations.length],
    Modules: [files.modules.Modules.length],
    Fields: [files.fields.Fields.length],
    Schools: [files.schools.Schools.length, files.schools.Levels.length],
    Catalog: [files.catalog.Stats.length, files.catalog.Kinds.length, files.catalog.Phenotypes?.Entities.length ?? 0],
    'Life events': [files.lifeEvents.Outcomes.length, files.lifeEvents.Modifiers.flatMap(m => m.Rules).length],
    Books: [files.books.Books.length],
    Archetypes: [files.archetypes.Archetypes.length],
    Tags: [files.tags.Tags.filter(tag => tag.Planned).length, files.tags.Exclusive?.length ?? 0]
  };
  const rows = audit.split('\n');
  for (const [label, actual] of Object.entries(counts)) {
    const present = rows.find(row => row.startsWith(`| [${label}](./src/rules/`))?.split('|')[2];
    console.log(label, actual.join(', '));
    expect.soft(present?.match(/\d+/g)?.map(Number), `RULES-AUDIT.md: ${label}`).toEqual(actual);
  }
});

test('shared overlay sets have consumers', () => {
  const used = new Set<string>();
  for (const sub of files.affiliations.Subaffiliations) {
    for (const event of sub.Timeline) {
      const info = eventInfo(event);
      if (info?.OverlaySet) used.add(info.OverlaySet);
      for (const ref of info?.AdditionalOverlaySets ?? []) used.add(typeof ref === 'string' ? ref : ref.Id);
    }
  }
  const defined = (files.affiliations.OverlaySets ?? []).map(set => set.Id);
  expect(defined.filter(id => !used.has(id))).toEqual([]);
});
