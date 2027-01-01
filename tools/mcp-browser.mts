import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

function edgeCandidates(
  platform: NodeJS.Platform,
  env: NodeJS.ProcessEnv,
): string[] {
  if (platform === 'win32') {
    const roots = [
      env['PROGRAMFILES(X86)'] ?? 'C:\\Program Files (x86)',
      env['PROGRAMFILES'] ?? 'C:\\Program Files',
      env['LOCALAPPDATA'],
    ].filter((dir): dir is string => Boolean(dir));

    return roots.map((root) =>
      path.win32.join(root, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    );
  }

  if (platform === 'darwin') {
    return ['/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'];
  }

  return [
    '/usr/bin/microsoft-edge',
    '/usr/bin/microsoft-edge-stable',
    '/opt/microsoft/msedge/msedge',
  ];
}

/** Return the first installed Microsoft Edge binary path, or undefined to fall back to Chrome auto-discovery. */
export function findEdgeExecutable(
  platform: NodeJS.Platform = process.platform,
  env: NodeJS.ProcessEnv = process.env,
  exists: (candidate: string) => boolean = existsSync,
): string | undefined {
  return edgeCandidates(platform, env).find((candidate) => exists(candidate));
}

/** Build `npx` arguments for `chrome-devtools-mcp`, targeting Edge when found. */
export function buildChromeDevToolsArgs(edgePath?: string): string[] {
  const args = ['-y', 'chrome-devtools-mcp@latest', '--isolated'];
  if (edgePath) {
    args.push('--executablePath', edgePath);
  }
  return args;
}

function main(): void {
  const args = buildChromeDevToolsArgs(findEdgeExecutable());
  const child = spawn('npx', args, {
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });

  child.on('error', (error) => {
    console.error(error.message);
    process.exit(1);
  });

  child.on('exit', (code, signal) => {
    if (signal) {
      process.kill(process.pid, signal);
      return;
    }
    process.exit(code ?? 0);
  });
}

if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  main();
}
