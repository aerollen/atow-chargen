import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export type McpServer = {
  command: string;
  args: string[];
  env?: Record<string, string>;
};

export type McpSource = {
  mcpServers: Record<string, McpServer>;
};

const SOURCE_PATH = '.antigravity/mcp.json';
const TARGET_PATHS = {
  claude: '.mcp.json',
  codex: '.codex/config.toml',
  vscode: '.vscode/mcp.json',
} as const;

/** Formats `.mcp.json` (Claude Code) from the canonical Antigravity MCP config. */
export function renderClaudeMcp(source: McpSource): string {
  return JSON.stringify({ mcpServers: source.mcpServers }, null, 2) + '\n';
}

/** Formats `.vscode/mcp.json` (VS Code / Copilot) from the canonical Antigravity MCP config. */
export function renderVscodeMcp(source: McpSource): string {
  const servers: Record<string, McpServer & { type: 'stdio' }> = {};
  for (const [name, server] of Object.entries(source.mcpServers)) {
    servers[name] = { ...server, type: 'stdio' };
  }
  return JSON.stringify({ servers }, null, '\t') + '\n';
}

/** Formats `.codex/config.toml` (Codex) from the canonical Antigravity MCP config. */
export function renderCodexMcp(source: McpSource): string {
  const sections: string[] = [];
  for (const [name, server] of Object.entries(source.mcpServers)) {
    const key = /^[A-Za-z0-9_-]+$/.test(name) ? name : JSON.stringify(name);
    const lines = [
      `[mcp_servers.${key}]`,
      `command = ${JSON.stringify(server.command)}`,
      `args = [${server.args.map(arg => JSON.stringify(arg)).join(', ')}]`,
    ];
    if (server.env && Object.keys(server.env).length > 0) {
      lines.push('', `[mcp_servers.${key}.env]`);
      for (const [envKey, envValue] of Object.entries(server.env)) {
        const k = /^[A-Za-z0-9_-]+$/.test(envKey) ? envKey : JSON.stringify(envKey);
        lines.push(`${k} = ${JSON.stringify(envValue)}`);
      }
    }
    sections.push(lines.join('\n'));
  }
  return sections.join('\n\n') + '\n';
}

/** Builds all target MCP config file contents from the canonical source. */
export function renderAllTargets(source: McpSource): Record<string, string> {
  return {
    [TARGET_PATHS.claude]: renderClaudeMcp(source),
    [TARGET_PATHS.codex]: renderCodexMcp(source),
    [TARGET_PATHS.vscode]: renderVscodeMcp(source),
  };
}

function normalizeLf(text: string): string {
  return text.replace(/\r\n/g, '\n');
}

function main(args: string[]) {
  const check = args.includes('--check');
  if (args.some(a => a !== '--check')) {
    throw new Error('Usage: node --experimental-strip-types tools/sync-mcp.mts [--check]');
  }
  const source = JSON.parse(readFileSync(SOURCE_PATH, 'utf8')) as McpSource;
  const targets = renderAllTargets(source);
  const drifted: string[] = [];
  for (const [path, expected] of Object.entries(targets)) {
    let current = '';
    try {
      current = normalizeLf(readFileSync(path, 'utf8'));
    } catch {
      // Missing target is treated as drifted.
    }
    if (current === expected) continue;
    if (check) {
      drifted.push(path);
    } else {
      writeFileSync(path, expected, 'utf8');
      console.log(`Updated ${path}`);
    }
  }
  if (check && drifted.length > 0) {
    console.error(`MCP config out of sync with ${SOURCE_PATH}: ${drifted.join(', ')}`);
    console.error('Run: npm run sync:mcp');
    process.exit(1);
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main(process.argv.slice(2));
}
