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

function run(quiet: boolean, ...args: string[]) {
  const result = spawnSync(process.execPath, args, quiet ? { encoding: 'utf8' } : { stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    if (quiet) {
      if (result.stdout) process.stdout.write(result.stdout);
      if (result.stderr) process.stderr.write(result.stderr);
    }
    process.exit(result.status ?? 1);
  }
}

function verify(args: string[]) {
  const quiet = args.includes('--failures-only');
  const rest = args.filter(a => a !== '--failures-only');
  const npm = process.env['npm_execpath']!;
  if (!rest.length) {
    run(quiet, npm, 'run', 'rules:verify:full');
    if (quiet) console.log('ALL PASSED');
    return;
  }
  let base = 'HEAD';
  if (rest.length === 2 && rest[0] === '--since' && rest[1]) {
    base = git('rev-parse', '--verify', '--end-of-options', rest[1] + '^{commit}')[0].trim();
  } else if (rest.length !== 1 || rest[0] !== '--changed') {
    throw Error('Usage: npm run rules:verify -- [--changed | --since <ref>] [--failures-only]');
  }
  const paths = [
    ...git('diff', '--name-only', '-z', base, '--'),
    ...git('ls-files', '--others', '--exclude-standard', '-z'),
  ];
  if (!paths.length) return console.log('No changes since ' + base);
  const specs = focusedSpecs(paths);
  if (!quiet) console.log('Focused verification: no production build; shared dependencies are not traced.');
  run(quiet, npm, 'run', 'rules:checks');
  if (!specs.length) {
    if (!paths.some(path => path.startsWith('src/'))) {
      console.log(quiet ? 'ALL PASSED' : 'No application changes; skipping Angular tests.');
      return;
    }
    if (!quiet) console.log('No matching specs for source changes; running all Angular tests.');
  } else if (!quiet) {
    console.log('Running only changed and adjacent specs:', specs.join(', '));
  }
  run(quiet, 'node_modules/@angular/cli/bin/ng.js', 'test', '--watch=false', ...specs.map(path => '--include=' + path));
  if (quiet) console.log('ALL PASSED');
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) verify(process.argv.slice(2));
