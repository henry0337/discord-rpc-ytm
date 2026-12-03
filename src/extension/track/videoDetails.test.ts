import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isLiveStream, parseVideoDetails, withLive } from './videoDetails.ts';

const CHANNEL = 'UCuAXFkgsw1L7xaCfnd5JJOw';

const response = {
  videoDetails: {
    videoId: 'dQw4w9WgXcQ',
    title: 'Rick Astley - Never Gonna Give You Up (Official Video) (4K Remaster)',
    author: 'Rick Astley',
    channelId: CHANNEL,
    lengthSeconds: '213',
  },
};

test('parseVideoDetails reads the title, the channel and the length of the video', () => {
  assert.deepEqual(parseVideoDetails(response, 'dQw4w9WgXcQ'), {
    videoId: 'dQw4w9WgXcQ',
    title: 'Rick Astley - Never Gonna Give You Up (Official Video) (4K Remaster)',
    artists: [{ name: 'Rick Astley', channelId: CHANNEL }],
    albumId: null,
    albumName: null,
    playlistName: null,
    playlistId: null,
    durationSeconds: 213,
    credit: null,
  });
});

test('parseVideoDetails refuses the response of another video', () => {
  assert.equal(parseVideoDetails(response, 'aaaaaaaaaaa'), null);
});

test('parseVideoDetails refuses anything that is not a player response', () => {
  for (const value of [null, undefined, 'x', [], {}, { videoDetails: null }, { videoDetails: [] }]) {
    assert.equal(parseVideoDetails(value, 'dQw4w9WgXcQ'), null);
  }
});

test('parseVideoDetails keeps what it can when parts are missing or malformed', () => {
  const sparse = parseVideoDetails(
    { videoDetails: { videoId: 'dQw4w9WgXcQ', title: '  ', author: '', channelId: 'not-a-channel', lengthSeconds: '0' } },
    'dQw4w9WgXcQ',
  );
  assert.equal(sparse?.title, null);
  assert.deepEqual(sparse?.artists, []);
  assert.equal(sparse?.durationSeconds, null, 'a live stream has no length');

  const unlinked = parseVideoDetails(
    { videoDetails: { videoId: 'dQw4w9WgXcQ', author: 'Someone', channelId: 'not-a-channel', lengthSeconds: 'abc' } },
    'dQw4w9WgXcQ',
  );
  assert.deepEqual(unlinked?.artists, [{ name: 'Someone', channelId: null }]);
  assert.equal(unlinked?.durationSeconds, null);
});

test('parseVideoDetails marks a live stream and reads when it went live, leaving both off everything else', () => {
  const stream = {
    videoDetails: { videoId: 'dQw4w9WgXcQ', title: 'Radio', lengthSeconds: '0', isLive: true },
    microformat: { playerMicroformatRenderer: { liveBroadcastDetails: { isLiveNow: true, startTimestamp: '2026-11-03T18:00:39+00:00' } } },
  };
  const live = parseVideoDetails(stream, 'dQw4w9WgXcQ');

  assert.equal(live?.live, true);
  assert.equal(live?.liveStartMs, Date.parse('2026-11-03T18:00:39Z'));
  assert.equal(parseVideoDetails(response, 'dQw4w9WgXcQ')?.live, undefined);
  assert.equal(parseVideoDetails(response, 'dQw4w9WgXcQ')?.liveStartMs, undefined);
});

test('parseVideoDetails keeps a live stream without a usable start, and ignores a start on a recording', () => {
  const noStart = { videoDetails: { videoId: 'dQw4w9WgXcQ', lengthSeconds: '0', isLive: true } };
  const badStart = { ...noStart, microformat: { playerMicroformatRenderer: { liveBroadcastDetails: { startTimestamp: 'soon' } } } };
  const recording = {
    videoDetails: { videoId: 'dQw4w9WgXcQ', lengthSeconds: '60' },
    microformat: { playerMicroformatRenderer: { liveBroadcastDetails: { startTimestamp: '2026-11-03T18:00:39+00:00' } } },
  };

  assert.equal(parseVideoDetails(noStart, 'dQw4w9WgXcQ')?.live, true);
  assert.equal(parseVideoDetails(noStart, 'dQw4w9WgXcQ')?.liveStartMs, undefined);
  assert.equal(parseVideoDetails(badStart, 'dQw4w9WgXcQ')?.liveStartMs, undefined);
  assert.equal(parseVideoDetails(recording, 'dQw4w9WgXcQ')?.liveStartMs, undefined, 'only a live stream has one');
});

test('isLiveStream reads the live flag of the player, as YouTube Music has it too', () => {
  const live = { videoDetails: { videoId: 'dQw4w9WgXcQ', isLive: true, lengthSeconds: '0' } };

  assert.equal(isLiveStream(live, 'dQw4w9WgXcQ'), true);
  assert.equal(isLiveStream(response, 'dQw4w9WgXcQ'), false);
  assert.equal(isLiveStream(live, 'aaaaaaaaaaa'), false, 'the response of another video');
  assert.equal(isLiveStream(undefined, 'dQw4w9WgXcQ'), false);
});

test('withLive marks details as live, with the start only when known', () => {
  const details = parseVideoDetails(response, 'dQw4w9WgXcQ')!;

  assert.deepEqual(withLive(details, 1_787_125_423_000), { ...details, live: true, liveStartMs: 1_787_125_423_000 });
  assert.deepEqual(withLive(details, null), { ...details, live: true });
});
