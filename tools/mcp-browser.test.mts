import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildChromeDevToolsArgs, findEdgeExecutable } from './mcp-browser.mts';

test('findEdgeExecutable picks installed Edge across platforms', () => {
  assert.equal(
    findEdgeExecutable(
      'win32',
      { PROGRAMFILES: 'C:\\Program Files' },
      (p) => p === 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    ),
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  );

  assert.equal(
    findEdgeExecutable(
      'darwin',
      {},
      (p) => p === '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    ),
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  );

  assert.equal(
    findEdgeExecutable('linux', {}, (p) => p === '/usr/bin/microsoft-edge'),
    '/usr/bin/microsoft-edge',
  );
});

test('findEdgeExecutable returns undefined when Edge is absent', () => {
  assert.equal(findEdgeExecutable('linux', {}, () => false), undefined);
});

test('buildChromeDevToolsArgs includes --executablePath only when Edge is found', () => {
  assert.deepEqual(
    buildChromeDevToolsArgs('C:\\Edge\\msedge.exe'),
    ['-y', 'chrome-devtools-mcp@latest', '--isolated', '--executablePath', 'C:\\Edge\\msedge.exe'],
  );

  assert.deepEqual(
    buildChromeDevToolsArgs(undefined),
    ['-y', 'chrome-devtools-mcp@latest', '--isolated'],
  );
});
