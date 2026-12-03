import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nativeManifest, registryKeys } from './installPlan.ts';
import { HOST_NAME } from '../../shared/protocol.ts';

test('nativeManifest allows only the given extension origins (Chromium) or IDs (Firefox)', () => {
  const chromium = nativeManifest('chromium', 'C:\\host\\host.bat', ['abc', 'def']);
  const firefox = nativeManifest('firefox', 'C:\\host\\host.bat', ['me@extension']);

  const common = { name: HOST_NAME, path: 'C:\\host\\host.bat', type: 'stdio' };
  assert.deepEqual(chromium, {
    ...common,
    description: 'Discord RPC for YouTube Music native host',
    allowed_origins: ['chrome-extension://abc/', 'chrome-extension://def/'],
  });
  assert.deepEqual(firefox, {
    ...common,
    description: 'Discord RPC for YouTube Music native host',
    allowed_extensions: ['me@extension'],
  });
});

test('registryKeys registers the host under every supported browser, per user', () => {
  const keys = registryKeys();

  assert.deepEqual(
    keys.map((k) => [k.browser, k.family]),
    [
      ['Chrome', 'chromium'],
      ['Edge', 'chromium'],
      ['Chromium', 'chromium'],
      ['Brave', 'chromium'],
      ['Firefox', 'firefox'],
    ],
  );
  for (const key of keys) {
    assert.ok(key.key.startsWith('HKCU\\Software\\'), key.key);
    assert.ok(key.key.endsWith(`\\NativeMessagingHosts\\${HOST_NAME}`), key.key);
  }
});
