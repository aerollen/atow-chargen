/*
 * Writes the JSON Schemas for the rule files to src/rules/schema, from the rule
 * files themselves. Run it after adding a stat, tag, book, archetype, field or
 * level, so editors know the new id:
 *
 *   npm run rules:schema
 *   npm run rules:schema -- --check   (report drift without writing)
 *
 * Needs Node 22.7 or later (it runs TypeScript directly).
 */
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isNativeError } from 'node:util/types';
import type { RulesFiles } from '../src/app/rules-engine/rules-data.ts';
import { RULE_FILES, rulesSchemas } from '../src/app/rules-engine/schema.ts';

const rulesDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'rules');
const schemaDir = join(rulesDir, 'schema');

const files = Object.fromEntries(Object.entries(RULE_FILES).map(([key, name]) =>
  [key, JSON.parse(readFileSync(join(rulesDir, `${name}.json`), 'utf8'))])) as RulesFiles;
const schemas = rulesSchemas(files);

const check = process.argv.includes('--check');
if (!check) mkdirSync(schemaDir, { recursive: true });
for (const [name, schema] of Object.entries(schemas)) {
  const path = join(schemaDir, `${name}.schema.json`);
  const content = `${JSON.stringify(schema, null, 2)}\n`;
  let current: string | undefined;
  try {
    current = readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
  } catch (error) {
    if (!isNativeError(error) || !('code' in error) || error.code !== 'ENOENT') {
      throw error;
    }
  }
  if (current !== content) {
    if (check) {
      console.error(`${current === undefined ? 'missing' : 'stale'} ${name}.schema.json`);
      process.exitCode = 1;
      continue;
    }
    writeFileSync(path, content);
    console.log(`wrote ${name}.schema.json`);
  }
}

const wanted = new Set(Object.keys(schemas).map(name => `${name}.schema.json`));
if (check && !existsSync(schemaDir)) {
  console.error('Missing schema directory. Run npm run rules:schema.');
  process.exit(1);
}
for (const existing of readdirSync(schemaDir, { withFileTypes: true })) {
  if (existing.isFile() && existing.name.endsWith('.schema.json') && !wanted.has(existing.name)) {
    if (check) {
      console.error(`obsolete ${existing.name}`);
      process.exitCode = 1;
      continue;
    }
    rmSync(join(schemaDir, existing.name), { force: true });
    console.log(`removed ${existing.name}`);
  }
}
if (check && process.exitCode) console.error('Run npm run rules:schema to regenerate.');
