import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function focusedSpecs(paths: string[], exists: (path: string) => boolean = existsSync) {
  const specs = new Set<string>();
  for (const path of paths) {
    if (!path.startsWith('src/') || !/\.(ts|html|s?css|sass|less)$/.test(path)) continue;
    const spec = /\.(spec|test)\.ts$/.test(path) ? path : path.replace(/\.[^.]+$/, '.spec.ts');
    if (exists(spec)) specs.add(spec);
  }
  return [...specs].sort();
}

function git(...args: string[]) {
  return execFileSync('git', args, { encoding: 'utf8' }).split('\0').filter(Boolean);
}

function run(...args: string[]) {
  const result = spawnSync(process.execPath, args, { stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

function verify(args: string[]) {
  const npm = process.env['npm_execpath']!;
  if (!args.length) return run(npm, 'run', 'rules:verify:full');
  let base = 'HEAD';
  if (args.length === 2 && args[0] === '--since' && args[1]) {
    base = git('rev-parse', '--verify', '--end-of-options', args[1] + '^{commit}')[0].trim();
  } else if (args.length !== 1 || args[0] !== '--changed') {
    throw Error('Usage: npm run rules:verify -- [--changed | --since <ref>]');
  }
  const paths = [
    ...git('diff', '--name-only', '-z', base, '--'),
    ...git('ls-files', '--others', '--exclude-standard', '-z'),
  ];
  if (!paths.length) return console.log('No changes since ' + base);
  const specs = focusedSpecs(paths);
  console.log('Focused verification: no production build; shared dependencies are not traced.');
  run(npm, 'run', 'rules:checks');
  if (!specs.length) {
    if (!paths.some(path => path.startsWith('src/'))) return console.log('No application changes; skipping Angular tests.');
    console.log('No matching specs for source changes; running all Angular tests.');
  } else {
    console.log('Running only changed and adjacent specs:', specs.join(', '));
  }
  run('node_modules/@angular/cli/bin/ng.js', 'test', '--watch=false', ...specs.map(path => '--include=' + path));
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) verify(process.argv.slice(2));
