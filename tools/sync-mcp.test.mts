import assert from 'node:assert/strict';
import test from 'node:test';
import { renderAllTargets, type McpSource } from './sync-mcp.mts';

const sample: McpSource = {
  mcpServers: {
    'angular-cli': {
      command: 'node',
      args: ['node_modules/@angular/cli/bin/ng.js', 'mcp'],
    },
    context7: {
      command: 'npx',
      args: ['-y', '@upstash/context7-mcp'],
      env: { API_KEY: 'secret' },
    },
  },
};

test('renderAllTargets generates Claude, Codex, and VS Code MCP configs', () => {
  const targets = renderAllTargets(sample);

  assert.deepEqual(JSON.parse(targets['.mcp.json']), {
    mcpServers: sample.mcpServers,
  });

  assert.deepEqual(JSON.parse(targets['.vscode/mcp.json']), {
    servers: {
      'angular-cli': {
        command: 'node',
        args: ['node_modules/@angular/cli/bin/ng.js', 'mcp'],
        type: 'stdio',
      },
      context7: {
        command: 'npx',
        args: ['-y', '@upstash/context7-mcp'],
        env: { API_KEY: 'secret' },
        type: 'stdio',
      },
    },
  });

  assert.equal(
    targets['.codex/config.toml'],
    [
      '[mcp_servers.angular-cli]',
      'command = "node"',
      'args = ["node_modules/@angular/cli/bin/ng.js", "mcp"]',
      '',
      '[mcp_servers.context7]',
      'command = "npx"',
      'args = ["-y", "@upstash/context7-mcp"]',
      '',
      '[mcp_servers.context7.env]',
      'API_KEY = "secret"',
      '',
    ].join('\n'),
  );
});
