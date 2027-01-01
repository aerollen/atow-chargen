import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { AffiliationInfo, SubaffiliationInfo, TimelineEvent } from '../src/app/rules-engine/rules-data.ts';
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

const FOLLOW_UP_NOTE = /\b(?:not yet modeled|remains? unmodeled|not currently applied)\b/i;

/** Surface Citation.Notes in src/rules/*.json that still flag unmodeled or unapplied rules. */
export function ruleFollowUpNotes(root: unknown, prefix = 'rules'): string[] {
  const warnings: string[] = [];
  const visit = (node: unknown, where: string): void => {
    if (Array.isArray(node)) {
      node.forEach((item, index) => visit(item, `${where}[${index}]`));
      return;
    }
    if (!node || typeof node !== 'object') return;
    const record = node as Record<string, unknown>;
    const id = typeof record['Id'] === 'string' ? record['Id'] : undefined;
    const nextWhere = id ?? where;
    if (Array.isArray(record['Notes'])) {
      for (const note of record['Notes']) {
        if (typeof note === 'string' && FOLLOW_UP_NOTE.test(note)) {
          warnings.push(`${nextWhere}: ${note}`);
        }
      }
    }
    for (const [key, value] of Object.entries(record)) {
      if (key !== 'Notes' && value && typeof value === 'object') visit(value, `${nextWhere}.${key}`);
    }
  };
  visit(root, prefix);
  return warnings;
}

function slug(heading: string): string {
  return heading.trim().toLowerCase()
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[`*_~]/g, '')
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .trim().replace(/\s/g, '-');
}

/** Verify ../atow-transcripts/rules/... links in audit markdown when the sibling repo is present. */
export function transcriptLinks(docs: Record<string, string>, repoRoot: string): string[] {
  const transcriptsRoot = resolve(repoRoot, '../atow-transcripts');
  if (!existsSync(transcriptsRoot)) return [];
  const errors: string[] = [];
  const headingCache = new Map<string, Set<string>>();
  const headingsFor = (filePath: string): Set<string> => {
    const cached = headingCache.get(filePath);
    if (cached) return cached;
    const set = new Set<string>();
    const counts = new Map<string, number>();
    for (const [, heading] of readFileSync(filePath, 'utf8').matchAll(/^#{1,6}\s+(.+)$/gm)) {
      const base = slug(heading);
      const count = counts.get(base) ?? 0;
      counts.set(base, count + 1);
      set.add(count === 0 ? base : `${base}-${count}`);
    }
    headingCache.set(filePath, set);
    return set;
  };
  for (const [docName, content] of Object.entries(docs)) {
    for (const [, target] of content.matchAll(/\]\((\.\.\/atow-transcripts\/rules\/[^)\s]+)\)/g)) {
      const [relPath, anchor] = target.split('#');
      const fullPath = resolve(repoRoot, relPath);
      if (!existsSync(fullPath)) {
        errors.push(`${docName}: missing transcript target ${relPath}`);
      } else if (anchor && !headingsFor(fullPath).has(anchor)) {
        errors.push(`${docName}: missing anchor #${anchor} in ${relPath}`);
      }
    }
  }
  return errors;
}

const PLACEHOLDER_TEXT = /\b(?:TODO|TBD|FIXME)\b/;

/** Surface Citation.Page === 0 and placeholder markers across src/rules/*.json. */
export function rulePlaceholders(root: unknown, prefix = 'rules'): string[] {
  const warnings: string[] = [];
  const visit = (node: unknown, where: string): void => {
    if (Array.isArray(node)) {
      node.forEach((item, index) => visit(item, `${where}[${index}]`));
      return;
    }
    if (typeof node === 'string') {
      if (PLACEHOLDER_TEXT.test(node)) warnings.push(`${where}: placeholder text "${node}"`);
      return;
    }
    if (!node || typeof node !== 'object') return;
    const record = node as Record<string, unknown>;
    const id = typeof record['Id'] === 'string' ? record['Id'] : undefined;
    const nextWhere = id ?? where;
    if (record['Page'] === 0) warnings.push(`${nextWhere}: unverified Page 0`);
    for (const [key, value] of Object.entries(record)) {
      visit(value, `${nextWhere}.${key}`);
    }
  };
  visit(root, prefix);
  return warnings;
}

/** Collect every entity Id defined in src/rules/*.json. */
function collectIds(root: unknown, out = new Set<string>()): Set<string> {
  if (Array.isArray(root)) {
    root.forEach(item => collectIds(item, out));
  } else if (root && typeof root === 'object') {
    const record = root as Record<string, unknown>;
    if (typeof record['Id'] === 'string') out.add(record['Id']);
    Object.values(record).forEach(value => collectIds(value, out));
  }
  return out;
}

/** Cross-check RULES-AUDIT-INVENTORY.md Present/Missing rows against src/rules/*.json IDs. */
export function inventorySync(inventoryMd: string, files: unknown): { errors: string[], warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  const defined = collectIds(files);
  for (const [, status, rest] of inventoryMd.matchAll(/^\|[^|\n]*\|[^|\n]*\|\s*\*\*(Present|Missing)[^*\n]*\*\*([^\n]*)\|/gm)) {
    for (const [, id] of rest.matchAll(/`((?:affiliation|subaffiliation|module-\d+|school|field):[a-z0-9-]+)`/g)) {
      if (status === 'Present' && !defined.has(id)) errors.push(`RULES-AUDIT-INVENTORY.md: Present ID '${id}' missing from rules JSON`);
      if (status === 'Missing' && defined.has(id)) warnings.push(`RULES-AUDIT-INVENTORY.md: Missing ID '${id}' already exists in rules JSON`);
    }
  }
  return { errors, warnings };
}

function markdownFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...markdownFiles(full));
    else if (entry.name.endsWith('.md')) out.push(full);
  }
  return out.sort();
}

const ATTR_MAP: Record<string, string> = {
  str: 'attribute:strength', bod: 'attribute:body', dex: 'attribute:dexterity', rfl: 'attribute:reflexes',
  int: 'attribute:intelligence', wil: 'attribute:willpower', cha: 'attribute:charisma', edg: 'attribute:edge',
};

function parseFixedXpRows(lines: string[], statByLabel: Map<string, string>): { stat: string, qty: number }[] {
  const awards: { stat: string, qty: number }[] = [];
  for (const line of lines) {
    const row = line.match(/^\|\s*\*\*(?:Attributes|Traits|Skills)\*\*\s*\|\s*(.+?)\s*\|$/i);
    if (!row) continue;
    for (const part of row[1].split(/<br\s*\/?>/i)) {
      if (/&emsp;|choose\b/i.test(part)) continue;
      const m = part.trim().match(/^-\s+(.+?)\s+\(([+-]?\d+)\s*XP\)$/i);
      if (!m) continue;
      const rawName = m[1].split('/')[0].trim().toLowerCase();
      const qty = Number(m[2]);
      const stat = ATTR_MAP[rawName] ?? statByLabel.get(rawName);
      if (stat) awards.push({ stat, qty });
    }
  }
  return awards;
}

/** Compare Module Cost and Category/Details XP awards in atow-transcripts against src/rules/affiliations.json. */
export function transcriptSync(
  affiliations: { Id: string, Timeline: TimelineEvent<AffiliationInfo>[] }[],
  transcriptsRoot: string,
  subaffiliations: { Id: string, Timeline: TimelineEvent<SubaffiliationInfo>[] }[] = [],
  catalogStats: { Id: string, Label: string }[] = [],
): { checked: number, warnings: string[] } {
  const rulesDir = resolve(transcriptsRoot, 'rules');
  if (!existsSync(rulesDir)) return { checked: 0, warnings: ['Missing sibling ../atow-transcripts/rules'] };
  const statByLabel = new Map(catalogStats.map(s => [s.Label.toLowerCase(), s.Id]));
  const byLabel = new Map<string, { cost?: number, xp: { stat: string, qty: number }[] }[]>();
  const addTimeline = (timeline: TimelineEvent<{ Label?: string, Cost?: number, Experience?: { Stat?: string, Quantity?: number }[] }>[]) => {
    for (const ev of timeline) {
      const info = 'Add' in ev ? ev.Add : 'Set' in ev ? ev.Set : undefined;
      if (!info?.Label) continue;
      const key = info.Label.toLowerCase();
      const xp = (info.Experience ?? [])
        .filter((e): e is { Stat: string, Quantity: number } => typeof e.Stat === 'string' && typeof e.Quantity === 'number')
        .map(e => ({ stat: e.Stat, qty: e.Quantity }));
      byLabel.set(key, [...(byLabel.get(key) ?? []), { cost: info.Cost, xp }]);
    }
  };
  affiliations.forEach(a => addTimeline(a.Timeline as TimelineEvent<{ Label?: string, Cost?: number, Experience?: { Stat?: string, Quantity?: number }[] }>[]));
  subaffiliations.forEach(s => addTimeline(s.Timeline as TimelineEvent<{ Label?: string, Cost?: number, Experience?: { Stat?: string, Quantity?: number }[] }>[]));

  const warnings: string[] = [];
  let checked = 0;
  for (const full of markdownFiles(rulesDir)) {
    const rel = relative(transcriptsRoot, full).replaceAll('\\', '/');
    const lines = readFileSync(full, 'utf8').split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const h = lines[i].match(/^(###|#####)\s+(.+)$/);
      if (!h) continue;
      const depth = h[1].length;
      const name = h[2].replace(/\s*\([^)]*\)\s*$/, '').trim().toLowerCase();
      const entries = byLabel.get(name);
      if (!entries) continue;
      let end = lines.length;
      for (let j = i + 1; j < lines.length; j++) {
        const next = lines[j].match(/^(#{1,5})\s+/);
        if (next && (next[1].length <= depth || (depth === 3 && next[1].length === 4 && /Sub-?Affiliations/i.test(lines[j])))) {
          end = j;
          break;
        }
      }
      const section = lines.slice(i + 1, end);
      if (depth === 3) {
        const costLine = section.find(l => /^\*\s+\*\*Module Cost:\*\*\s*(\d+)\s*XP\b/i.test(l));
        const m = costLine?.match(/^\*\s+\*\*Module Cost:\*\*\s*(\d+)\s*XP\b/i);
        if (m) {
          checked++;
          const expected = Number(m[1]);
          const costs = entries.map(e => e.cost).filter((c): c is number => typeof c === 'number');
          if (costs.length && !costs.includes(expected)) {
            warnings.push(`${rel}: '${name}' Module Cost ${expected} XP not found in affiliations.json (${costs.join(', ')})`);
          }
        }
      }
      const parsedXp = parseFixedXpRows(section, statByLabel);
      if (parsedXp.length && statByLabel.size) {
        checked++;
        const matchedAnySnapshot = entries.some(entry =>
          parsedXp.every(p => entry.xp.some(e => e.stat === p.stat && e.qty === p.qty)));
        if (!matchedAnySnapshot) {
          warnings.push(`${rel}:${i + 1} '${name}' fixed XP rows differ from affiliations.json`);
        }
      }
    }
  }
  return { checked, warnings };
}

export function auditReport(source: string, handoff: string, repoRoot?: string) {
  const issues = audit(source, handoff);
  const warnings = issues.filter(x => x.includes('occurs in completed and further work'));
  const errors = issues.filter(x => !x.includes('occurs in completed and further work'));
  if (repoRoot) {
    const files = readRules();
    errors.push(...transcriptLinks({ 'RULES-AUDIT.md': source, 'RULES-HANDOFF.md': handoff }, repoRoot));
    warnings.push(...ruleFollowUpNotes(files));
    warnings.push(...rulePlaceholders(files));
    const inventoryPath = resolve(repoRoot, 'RULES-AUDIT-INVENTORY.md');
    if (existsSync(inventoryPath)) {
      const sync = inventorySync(readFileSync(inventoryPath, 'utf8'), files);
      errors.push(...sync.errors);
      warnings.push(...sync.warnings);
    }
  }
  return { checked: 2, errors, warnings };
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
  if (command !== 'check-audit' && command !== 'check-timelines' && command !== 'check-transcript-sync') {
    throw Error('Expected check-audit, check-timelines, or check-transcript-sync');
  }
  const repoRoot = resolve(new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
  const result = command === 'check-timelines'
    ? timelines()
    : command === 'check-transcript-sync'
      ? (() => {
          const rules = readRules();
          return {
            ...transcriptSync(rules.affiliations.Affiliations, resolve(repoRoot, '../atow-transcripts'), rules.affiliations.Subaffiliations, rules.catalog.Stats),
            errors: [] as string[],
          };
        })()
      : auditReport(read('RULES-AUDIT.md'), read('RULES-HANDOFF.md'), repoRoot);
  if (process.argv.includes('--json')) console.log(JSON.stringify(result));
  else {
    console.log(command + ': ' + result.checked + ' checked');
    result.errors.forEach(x => console.error('ERROR:', x));
    result.warnings.forEach(x => console.warn('Review:', x));
  }
  if (result.errors.length) process.exitCode = 1;
}
