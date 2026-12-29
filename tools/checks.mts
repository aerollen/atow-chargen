import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import type { TimelineEvent } from '../src/app/rules-engine/rules-data.ts';
import { checkTimeline } from '../src/app/rules-engine/timeline.ts';
import { REQUIRED_KEYS } from '../src/app/rules-engine/schema.ts';
import { readRules } from './rules-files.mts';

function ids(text: string) {
  const result: string[] = [];
  for (const [, prefix, first, last] of text.matchAll(/\b([A-Z])(\d{2})(?:[–-]\1?(\d{2}))?\b/g)) {
    for (let n = Number(first); n <= Number(last ?? first); n++) result.push(prefix + String(n).padStart(2, '0'));
  }
  return result;
}

// The handoff is a snapshot. Never infer resolution from a passing test or a
// historical mention of the word "fixed" (e.g. fixed XP).
export function audit(source: string, handoff: string) {
  const issues: string[] = [];
  const rows = new Map<string, string>();
  for (const [, id, text] of source.matchAll(/^\| ([A-Z]\d\d) \| (.*)$/gm)) {
    if (rows.has(id)) issues.push('Duplicate finding: ' + id);
    rows.set(id, text);
  }
  const inventory = handoff.match(/^\*\*Open audit inventory:\*\* (\d+) [^:\n]+: ([^.\n]+)/m);
  if (!inventory) return ['Missing or unreadable open audit inventory'];
  const listed = ids(inventory[2]);
  const open = new Set(listed);
  if (open.size !== Number(inventory[1])) issues.push('Declared ' + inventory[1] + ' open; listed ' + open.size);
  if (open.size !== listed.length) issues.push('Repeated ID in open inventory');
  const next = new Set(ids(handoff.match(/^\*\*Next: (.*?)\*\*/m)?.[1] ?? ''));
  for (const id of new Set([...open, ...next])) {
    const text = rows.get(id);
    if (!text) issues.push('Unknown finding: ' + id);
    else if (/^(?:resolved|completed?|closed|fixed)(?:\b[:.|]|$)/i.test(text.replaceAll('*', '')))
      issues.push(id + ' marked complete but still listed as open or next');
    if (next.has(id) && !open.has(id)) issues.push(id + ' is next but absent from open inventory');
  }
  for (const [id, text] of rows) {
    if (/^(open|partial|unresolved)\b/i.test(text) && !open.has(id)) issues.push(id + ' absent from open inventory');
  }
  const remaining = handoff.split('### Further Breakdown')[1] ?? '';
  const completed = handoff.split('## Completed')[1]?.split('## Recommended next work')[0] ?? '';
  for (const id of new Set(ids(remaining.split('## Verification')[0]))) {
    if (!open.has(id) && ids(completed).includes(id)) issues.push(id + ' occurs in completed and further work but not open; review scope');
  }
  return issues;
}

export function timeline<T extends object>(events: TimelineEvent<T>[], keys: readonly (keyof T)[], id: string) {
  const errors = checkTimeline(events, keys, id);
  const warnings: string[] = [];
  events.forEach((event, i) => {
    const next = events[i + 1];
    if ('Remove' in event && next && ('Add' in next || 'Restore' in next))
      warnings.push(id + ': unavailable ' + event.From + '–' + (next.From - 1) + '; confirm intentional gap');
  });
  return { errors, warnings };
}

function timelines() {
  const files = readRules();
  const errors: string[] = [], warnings: string[] = [];
  let checked = 0;
  function scan<T extends object>(entities: {Id: string; Timeline: TimelineEvent<T>[]}[], keys: readonly (keyof T)[], parent = '') {
    for (const item of entities) {
      checked++;
      const result = timeline(item.Timeline, keys, parent + item.Id);
      errors.push(...result.errors);
      warnings.push(...result.warnings);
    }
  }
  scan(files.affiliations.Affiliations, REQUIRED_KEYS.affiliation);
  scan(files.affiliations.Subaffiliations, REQUIRED_KEYS.subaffiliation);
  scan(files.catalog.Phenotypes?.Entities ?? [], ['Label', 'Attributes']);
  scan(files.schools.Schools, REQUIRED_KEYS.school);
  scan(files.fields.Fields, REQUIRED_KEYS.field);
  scan(files.modules.Modules, REQUIRED_KEYS.module);
  for (const module of files.modules.Modules) scan(module.Options ?? [], REQUIRED_KEYS.moduleOption, module.Id + '/');
  for (const aff of files.affiliations.Affiliations) {
    const profiles = aff.CampaignProfiles ?? [];
    profiles.forEach((a, i) => {
      const throughAge = a.MaxAge ?? Infinity;
      if (a.From > a.Through || a.MinAge > throughAge) errors.push(aff.Id + ': reversed profile ' + i);
      profiles.slice(0, i).forEach((b, j) => {
        if (a.From <= b.Through && b.From <= a.Through && a.MinAge <= (b.MaxAge ?? Infinity) && b.MinAge <= throughAge)
          warnings.push(aff.Id + ': campaign profiles ' + j + ' and ' + i + ' overlap in year and age');
      });
    });
  }
  return { checked, errors, warnings };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const read = (name: string) => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
  const command = process.argv[2];
  if (command !== 'check-audit' && command !== 'check-timelines') throw Error('Expected check-audit or check-timelines');
  const result = command === 'check-timelines' ? timelines() :
    { checked: 2, errors: [] as string[], warnings: audit(read('RULES-AUDIT.md'), read('RULES-HANDOFF.md')) };
  if (process.argv.includes('--json')) console.log(JSON.stringify(result));
  else {
    console.log(command + ': ' + result.checked + ' checked');
    result.errors.forEach(x => console.error('ERROR:', x));
    result.warnings.forEach(x => console.warn('Review:', x));
  }
  if (result.errors.length) process.exitCode = 1;
}
