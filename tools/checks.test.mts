import { test } from 'node:test';
import assert from 'node:assert/strict';
import { audit, auditReport, ruleFollowUpNotes, timeline } from './checks.mts';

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
