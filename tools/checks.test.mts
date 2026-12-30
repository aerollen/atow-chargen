import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { audit, auditReport, inventorySync, ruleFollowUpNotes, rulePlaceholders, timeline, transcriptSync } from './checks.mts';

test('expand ranges, detect contradictions and count drift', () => {
  const handoff = '**Open audit inventory:** 3 tracked finding IDs remain open or partial: A01–A02.\n## Recommended next work\n**Next: A01**';
  const result = audit('| A01 | Resolved: verified |\n| A02 | Partial |', handoff);
  assert.ok(result.some(x => x.includes('3') && x.includes('2')));
  assert.ok(result.some(x => x.includes('A01')));
  assert.deepEqual(audit('| A01 | Open |\n| A02 | Partial |', handoff.replace('3 tracked','2 tracked')), []);
});

test('distinguish intentional availability gaps from invalid transitions', () => {
  const add = { From: 3000, Add: { Label: 'A' } };
  const remove = { From: 3002, Remove: true };
  const result = timeline([add, remove, { ...add, From: 3010 }], ['Label'], 'test');
  assert.deepEqual(result.errors, []);
  assert.match(result.warnings.join(), /3002.*3009/);
  assert.deepEqual(timeline([add, remove, { From: 3010, Restore: 3000 }], ['Label'], 'test'), result);
  assert.ok(timeline([add, add], ['Label'], 'test').errors.length);
});

test('auditReport flags structural drift as errors and surfaces unmodeled JSON notes', () => {
  const broken = auditReport('| A01 | Open |', '**Open audit inventory:** 2 tracked: A01.');
  assert.ok(broken.errors.some(x => x.includes('Declared 2 open; listed 1')));

  const notes = ruleFollowUpNotes({
    Affiliations: [{ Id: 'affiliation:example', Citation: { Notes: ['Feature X is not yet modeled.', 'Ordinary note.'] } }],
  });
  assert.deepEqual(notes, ['affiliation:example.Citation: Feature X is not yet modeled.']);
});

test('rulePlaceholders and inventorySync detect Page 0, TODOs, and inventory ID drift', () => {
  const placeholders = rulePlaceholders({
    Affiliations: [{ Id: 'affiliation:a', Citation: { Page: 0, Notes: ['TODO verify'] } }],
  });
  assert.deepEqual(placeholders, [
    'affiliation:a.Citation: unverified Page 0',
    'affiliation:a.Citation.Notes[0]: placeholder text "TODO verify"',
  ]);

  const sync = inventorySync(
    '| 1 | A | **Present** — `affiliation:missing` |\n| 2 | B | **Missing** — `affiliation:present` |',
    { Affiliations: [{ Id: 'affiliation:present' }] },
  );
  assert.deepEqual(sync.errors, ["RULES-AUDIT-INVENTORY.md: Present ID 'affiliation:missing' missing from rules JSON"]);
  assert.deepEqual(sync.warnings, ["RULES-AUDIT-INVENTORY.md: Missing ID 'affiliation:present' already exists in rules JSON"]);

  const missingRepo = transcriptSync([], 'nonexistent-transcripts-path');
  assert.equal(missingRepo.checked, 0);
  assert.ok(missingRepo.warnings.length === 1);

  const dir = mkdtempSync(join(tmpdir(), 'tsync-'));
  try {
    mkdirSync(join(dir, 'rules'));
    writeFileSync(
      join(dir, 'rules/sample.md'),
      '### Test State\n* **Module Cost:** 150 XP\n| Category | Details |\n| --- | --- |\n| **Attributes** | - WIL (+50 XP) |\n',
    );
    const ok = transcriptSync(
      [{ Id: 'affiliation:test', Timeline: [{ From: 3000, Add: { Label: 'Test State', Cost: 150, Experience: [{ Stat: 'attribute:willpower', Quantity: 50 }] } as never }] }],
      dir,
      [],
      [{ Id: 'attribute:willpower', Label: 'Willpower' }],
    );
    assert.deepEqual(ok.warnings, []);
    const bad = transcriptSync(
      [{ Id: 'affiliation:test', Timeline: [{ From: 3000, Add: { Label: 'Test State', Cost: 150, Experience: [{ Stat: 'attribute:willpower', Quantity: 25 }] } as never }] }],
      dir,
      [],
      [{ Id: 'attribute:willpower', Label: 'Willpower' }],
    );
    assert.match(bad.warnings.join('\n'), /fixed XP rows differ/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
