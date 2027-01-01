import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rulesModule } from './rules-bundle.mts';
import { readRules } from './rules-files.mts';

test('the compact module preserves every bundled rule and shares repeated definitions', async () => {
  const files = readRules();
  const source = rulesModule(files);
  const { default: packed } = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
  assert.deepEqual(packed, files);
  assert.ok(source.length < JSON.stringify(files).length);
  assert.equal(source, rulesModule(files));
});
