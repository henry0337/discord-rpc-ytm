import { test, mock, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { PresenceController, type ActivitySink } from './presenceController.ts';
import type { Track } from '../../shared/protocol.ts';

const MIN_INTERVAL_MS = 2000;

function track(overrides: Partial<Track> = {}): Track {
  return {
    kind: 'listening',
    live: false,
    title: 'Song',
    artist: 'Artist',
    artistUrl: null,
    imageUrl: null,
    artworkUrl: null,
    imageText: null,
    playbackText: null,
    repositoryLabel: null,
    button: null,
    startTimestampMs: 1_000_000,
    endTimestampMs: 1_200_000,
    paused: false,
    ...overrides,
  };
}

function setup() {
  mock.timers.reset();
  mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const calls: string[] = [];
  const titles: string[] = [];
  const sink: ActivitySink = {
    async set(activity) {
      calls.push('set');
      titles.push(String(activity.details));
    },
    async clear() {
      calls.push('clear');
    },
  };
  const controller = new PresenceController(sink, {
    minIntervalMs: MIN_INTERVAL_MS,
    log: () => {},
  });
  return { calls, titles, controller };
}

/** Shows `first`, waits out the throttle, then offers `second`; returns what reached Discord. */
async function offer(first: Track, second: Track | null): Promise<string[]> {
  const { calls, controller } = setup();
  controller.setConnected(true);
  controller.setTrack(first);
  await Promise.resolve();
  mock.timers.tick(MIN_INTERVAL_MS);

  controller.setTrack(second);
  await Promise.resolve();
  return calls;
}

afterEach(() => mock.timers.reset());

test('applies a track immediately when Discord is connected', async () => {
  const { calls, controller } = setup();
  controller.setConnected(true);

  controller.setTrack(track());
  await Promise.resolve();

  assert.deepEqual(calls, ['set']);
});

test('holds a track while Discord is disconnected and applies it once connected', async () => {
  const { calls, controller } = setup();

  controller.setTrack(track());
  await Promise.resolve();
  assert.deepEqual(calls, []);

  controller.setConnected(true);
  await Promise.resolve();
  assert.deepEqual(calls, ['set']);
});

test('clears the activity when the track goes away, but sends no clear when nothing is displayed', async () => {
  assert.deepEqual(await offer(track(), null), ['set', 'clear']);

  const { calls, controller } = setup();
  controller.setConnected(true);
  controller.setTrack(null);
  await Promise.resolve();
  assert.deepEqual(calls, []);
});

test('skips a heartbeat that only drifts the timestamps slightly, or has no timestamps at all', async () => {
  const drifted = track({ startTimestampMs: 1_000_500, endTimestampMs: 1_200_500 });
  assert.deepEqual(await offer(track(), drifted), ['set']);

  const noBar = { startTimestampMs: null, endTimestampMs: null };
  assert.deepEqual(await offer(track(noBar), track(noBar)), ['set']);
});

test('applies an update when something shown on Discord changes', async () => {
  const link = 'https://music.youtube.com/channel/UCvG6SZfCwSCCjifUpGHw1EA';
  const button = (label: string) => ({ label, url: 'https://music.youtube.com/watch?v=abc' });
  const changes: [string, Partial<Track>, Partial<Track>?][] = [
    ['a seek moving the timestamps', { startTimestampMs: 990_000, endTimestampMs: 1_190_000 }],
    ['pausing', { paused: true }],
    ['switching between song and video', { kind: 'watching' }],
    ['a stream going live-only', { live: true, endTimestampMs: null }],
    ['the progress bar going away', { startTimestampMs: null, endTimestampMs: null }],
    ['the artist link appearing', { artistUrl: link }],
    ['the album link appearing', { imageUrl: 'https://music.youtube.com/browse/MPREb_nWA3z8K9P9T' }],
    ['the artwork text', { imageText: 'Miss You' }],
    ['the playback text', { playbackText: 'Playing' }],
    ['the repository label', { repositoryLabel: 'Kho lưu trữ GitHub' }],
    ['the play button appearing', { button: button('Play') }],
    ['the button label, such as after a language switch', { button: button('Phát') }, { button: button('Play') }],
  ];

  for (const [name, change, before] of changes) {
    assert.deepEqual(await offer(track(before), track({ ...before, ...change })), ['set', 'set'], name);
  }
});

test('throttles rapid updates and sends only the latest one afterwards', async () => {
  const { calls, titles, controller } = setup();
  controller.setConnected(true);
  controller.setTrack(track({ title: 'First' }));
  await Promise.resolve();

  controller.setTrack(track({ title: 'Second' }));
  controller.setTrack(track({ title: 'Third' }));
  await Promise.resolve();
  assert.deepEqual(calls, ['set'], 'updates inside the interval are deferred');

  mock.timers.tick(MIN_INTERVAL_MS);
  await Promise.resolve();

  assert.deepEqual(calls, ['set', 'set']);
  assert.deepEqual(titles, ['First', 'Third']);
});

test('re-applies the current track after Discord reconnects', async () => {
  const { calls, controller } = setup();
  controller.setConnected(true);
  controller.setTrack(track());
  await Promise.resolve();

  controller.setConnected(false);
  mock.timers.tick(MIN_INTERVAL_MS);
  controller.setConnected(true);
  await Promise.resolve();

  assert.deepEqual(calls, ['set', 'set']);
});

test('keeps working after the sink throws, retrying on the next update', async () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  let shouldFail = true;
  const calls: string[] = [];
  const logged: string[] = [];
  const controller = new PresenceController(
    {
      async set() {
        calls.push('set');
        if (shouldFail) throw new Error('pipe closed');
      },
      async clear() {},
    },
    { minIntervalMs: MIN_INTERVAL_MS, log: (m) => logged.push(m) },
  );
  controller.setConnected(true);
  controller.setTrack(track());
  await new Promise<void>((resolve) => setImmediate(resolve));
  assert.equal(logged.length, 1);

  shouldFail = false;
  mock.timers.tick(MIN_INTERVAL_MS);
  controller.setTrack(track());
  await Promise.resolve();

  assert.deepEqual(calls, ['set', 'set']);
});
