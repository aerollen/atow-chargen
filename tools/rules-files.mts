import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { RulesFiles } from '../src/app/rules-engine/rules-data.ts';
import { RULE_FILES } from '../src/app/rules-engine/schema.ts';

export const rulesDir = join(import.meta.dirname, '..', 'src', 'rules');
export function readRules(): RulesFiles {
  return Object.fromEntries(Object.entries(RULE_FILES).map(([key, name]) =>
    [key, JSON.parse(readFileSync(join(rulesDir, name + '.json'), 'utf8'))])) as RulesFiles;
}
