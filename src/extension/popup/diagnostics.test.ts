import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatDiagnostics } from './diagnostics.ts';
import type { Status } from '../status.ts';
import { DEFAULT_SETTINGS } from '../../shared/settings.ts';

const status: Status = {
  settings: DEFAULT_SETTINGS,
  host: 'connected',
  hostError: null,
  discordConnected: true,
  reconnecting: false,
  now: {
    kind: 'listening',
  live: false,
  title: 'Lycoris',
    artist: 'auritni',
    artistUrl: 'https://music.youtube.com/channel/UCvG6SZfCwSCCjifUpGHw1EA',
    imageUrl: null,
    artworkUrl: 'https://img/1',
    imageText: null,
    playbackText: null,
    repositoryLabel: null,
    button: { label: 'Play', url: 'https://music.youtube.com/watch?v=abc' },
    startTimestampMs: 1000,
    endTimestampMs: 2000,
    paused: false,
  },
  shown: true,
  buttonLanguage: 'vi',
  tabs: 1,
  version: '0.1.0',
};
const env = { userAgent: 'Mozilla/5.0 TestBrowser/1.0', browserLanguage: 'vi-VN' };

test('formatDiagnostics reports the version, connections, settings and what is playing, without the links themselves', () => {
  const text = formatDiagnostics(status, env);

  assert.match(text, /Version: 0\.1\.0/);
  assert.match(text, /Browser language: vi-VN/);
  assert.match(text, /Native host: connected/);
  assert.match(text, /Discord: connected/);
  for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
    assert.ok(text.includes(`${key}: ${String(value)}`), key);
  }
  assert.match(text, /Now playing: Lycoris — auritni \(playing, listening, progress bar\)/);
  assert.match(text, /Artist link: yes/);
  assert.ok(!text.includes('UCvG6SZfCwSCCjifUpGHw1EA'), 'a link is not shared');
});

test('formatDiagnostics says so when nothing is playing, and includes a host error', () => {
  const idle = formatDiagnostics({ ...status, now: null, shown: false }, env);
  const broken = formatDiagnostics(
    { ...status, host: 'unavailable', hostError: 'Specified native messaging host not found.', discordConnected: false },
    env,
  );

  assert.match(idle, /Now playing: nothing/);
  assert.ok(!idle.includes('Artist link'));
  assert.match(broken, /Native host: unavailable \(Specified native messaging host not found\.\)/);
  assert.match(broken, /Discord: not connected/);
});

test('formatDiagnostics says when the track is a live stream with an elapsed clock, so a stale extension shows', () => {
  const live = { ...status.now!, kind: 'watching' as const, live: true, endTimestampMs: null };
  const text = formatDiagnostics({ ...status, now: live }, env);

  assert.match(text, /\(playing, watching, live, elapsed clock\)/);
});
