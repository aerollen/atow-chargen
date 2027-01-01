import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readRules, rulesDir } from './rules-files.mts';

/** Emit shared constants for repeated JSON values, without a browser-side decoder. */
export function rulesModule(files: ReturnType<typeof readRules>): string {
  const counts = new Map<string, number>();
  function count(value: unknown) {
    if (value === null || typeof value !== 'object') return;
    const key = JSON.stringify(value);
    const seen = counts.get(key) ?? 0;
    counts.set(key, seen + 1);
    // A shared parent references its children only once.
    if (!seen) Object.values(value).forEach(count);
  }
  count(files);

  const names = new Map<string, string>();
  const lines: string[] = [];
  function emit(value: unknown): string {
    const key = JSON.stringify(value);
    if (value === null || typeof value !== 'object') return key;
    const previous = names.get(key);
    if (previous) return previous;
    const body = Array.isArray(value)
      ? '[' + value.map(emit).join(',') + ']'
      : '{' + Object.entries(value).map(([k, v]) =>
        (k === '__proto__' ? '["__proto__"]' : JSON.stringify(k)) + ':' + emit(v)).join(',') + '}';
    const name = 'r' + names.size;
    const declaration = `const ${name}=${body};`;
    // Brotli compresses small repeats better than hundreds of distinct variable names.
    const saved = (counts.get(key) ?? 1) * (body.length - name.length) - declaration.length;
    if (saved < 512) return body;
    names.set(key, name);
    lines.push(declaration);
    return name;
  }
  const root = emit(files);
  return [...lines, `export default ${root};`, ''].join('\n');
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  writeFileSync(join(rulesDir, 'packed.generated.ts'), rulesModule(readRules()));
}
