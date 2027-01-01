import assert from 'node:assert/strict';
import { test } from 'node:test';
import { focusedSpecs } from './verify.mts';

test('select changed tests and adjacent specs once, ignoring deleted files', () => {
  const files = ['src/a.spec.ts', 'src/b.spec.ts', 'src/new.spec.ts'];
  assert.deepEqual(focusedSpecs([
    'src/a.componentless.ts', 'src/a.ts', 'src/a.spec.ts', 'src/b.html',
    'src/b.scss', 'src/new.spec.ts', 'src/deleted.spec.ts', 'README.md',
  ], path => files.includes(path)), files);
});

test('shared data alone does not select unrelated specs', () => {
  assert.deepEqual(focusedSpecs(['src/rules/modules.json'], () => true), []);
});
