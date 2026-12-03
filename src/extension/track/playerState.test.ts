import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toPlayerState, type PlayerSnapshot } from './playerState.ts';
import type { TrackDetails } from './trackDetails.ts';

const NOW = 1_700_000_000_000;
const TRVNSPORTER = 'UCvG6SZfCwSCCjifUpGHw1EA';
const ALBUM = 'MPREb_nWA3z8K9P9T';

const details: TrackDetails = {
  videoId: 'dQw4w9WgXcQ',
  title: 'Miss You (Sped Up)',
  artists: [
    { name: 'TRVNSPORTER', channelId: TRVNSPORTER },
    { name: 'Narvent', channelId: null },
    { name: 'SKVLENT', channelId: null },
  ],
  albumId: ALBUM,
  albumName: 'Miss You',
  playlistName: null,
  playlistId: null,
  durationSeconds: null,
  credit: null,
};

function snapshot(overrides: Partial<PlayerSnapshot> = {}): PlayerSnapshot {
  return {
    metadata: {
      title: 'Miss You (Sped Up)',
      artist: 'TRVNSPORTER, Narvent và SKVLENT',
      artwork: [
        { src: 'https://img/60', sizes: '60x60' },
        { src: 'https://img/544', sizes: '544x544' },
        { src: 'https://img/226', sizes: '226x226' },
      ],
    },
    video: { currentTime: 10, duration: 176, paused: false },
    videoId: 'dQw4w9WgXcQ',
    details,
    adShowing: false,
    watching: false,
    ...overrides,
  };
}

test('toPlayerState prefers the title of the details, falling back to the media session title', () => {
  const hitohira = { title: 'Hitohira', artist: 'Motohiro Hata', artwork: [] };

  assert.equal(
    toPlayerState(snapshot({ metadata: hitohira, details: { ...details, title: 'ひとひら - Hitohira' } }), NOW)?.title,
    'ひとひら - Hitohira',
    'what the player bar shows',
  );
  assert.equal(toPlayerState(snapshot({ details: { ...details, title: null } }), NOW)?.title, 'Miss You (Sped Up)');
});

test('toPlayerState exposes the title without its credit and the credited names', () => {
  const credited = { ...details, credit: { baseTitle: 'ピュア - Pure', names: ['Eriko Hashimoto'] } };
  const state = toPlayerState(snapshot({ details: credited }), NOW);
  const none = toPlayerState(snapshot(), NOW);

  assert.equal(state?.titleWithoutCredit, 'ピュア - Pure');
  assert.deepEqual(state?.credits, ['Eriko Hashimoto']);
  assert.equal(none?.titleWithoutCredit, null);
  assert.deepEqual(none?.credits, []);
});

test('toPlayerState does not repeat a credited name that is already an artist, in any letter case', () => {
  const credited = { ...details, credit: { baseTitle: 'ピュア', names: ['narvent', 'Eriko Hashimoto'] } };
  const state = toPlayerState(snapshot({ details: credited }), NOW);

  assert.deepEqual(state?.credits, ['Eriko Hashimoto']);
  assert.equal(state?.titleWithoutCredit, 'ピュア', 'the credit is still taken out of the title');
});

test('toPlayerState does not repeat a credited name the media session artist already lists', () => {
  const credited = { ...details, artists: [], credit: { baseTitle: 'ピュア', names: ['SKVLENT'] } };

  assert.deepEqual(toPlayerState(snapshot({ details: credited }), NOW)?.credits, []);
});

test('toPlayerState ignores details that cannot be tied to a video ID', () => {
  const lookup = {
    ...details,
    title: 'Some other title',
    durationSeconds: 175,
    credit: { baseTitle: 'ピュア', names: ['Eriko Hashimoto'] },
  };
  const state = toPlayerState(snapshot({ videoId: null, details: lookup }), NOW);

  assert.equal(state?.title, 'Miss You (Sped Up)');
  assert.equal(state?.titleWithoutCredit, null);
  assert.deepEqual(state?.credits, []);
  assert.equal(state?.endTimestampMs, NOW - 10_000 + 176_000);
});

test('toPlayerState derives the timestamps from the playback position, ending where the queue says the track ends', () => {
  const state = toPlayerState(snapshot(), NOW);
  assert.equal(state?.startTimestampMs, NOW - 10_000);
  assert.equal(state?.endTimestampMs, NOW - 10_000 + 176_000);

  // The player's own length grows while the track is still loading; the queue's is final.
  const loading = snapshot({ video: { currentTime: 20, duration: 49, paused: false } });
  const listed = { ...details, durationSeconds: 175 };
  assert.equal(toPlayerState({ ...loading, details: listed }, NOW)?.endTimestampMs, NOW - 20_000 + 175_000);
  assert.equal(toPlayerState(loading, NOW)?.endTimestampMs, NOW - 20_000 + 49_000);
});

test('toPlayerState picks the largest artwork, or none, and reports playing as the inverse of paused', () => {
  const paused = snapshot({ video: { currentTime: 10, duration: 176, paused: true } });

  assert.equal(toPlayerState(snapshot(), NOW)?.artworkUrl, 'https://img/544');
  assert.equal(toPlayerState(snapshot({ metadata: { title: 'T', artist: 'A', artwork: [] } }), NOW)?.artworkUrl, null);
  assert.equal(toPlayerState(snapshot(), NOW)?.playing, true);
  assert.equal(toPlayerState(paused, NOW)?.playing, false);
});

test('toPlayerState joins every artist with a comma and links the first one only, when it has a channel', () => {
  assert.equal(toPlayerState(snapshot(), NOW)?.artist, 'TRVNSPORTER, Narvent, SKVLENT');
  assert.equal(toPlayerState(snapshot(), NOW)?.artistChannelId, TRVNSPORTER);

  const unlinkedFirst = {
    ...details,
    artists: [{ name: 'First', channelId: null }, { name: 'Second', channelId: TRVNSPORTER }],
  };
  assert.equal(toPlayerState(snapshot({ details: unlinkedFirst }), NOW)?.artistChannelId, null);
});

test('toPlayerState names the playlist as the collection before the album, and keeps its ID for the link', () => {
  const both = { ...details, albumName: 'Miss You', playlistName: 'Late night', playlistId: 'PLabc_123' };
  const playlistOnly = { ...details, albumName: null, playlistName: 'Late night' };

  assert.equal(toPlayerState(snapshot({ details: both }), NOW)?.collectionName, 'Late night');
  assert.equal(toPlayerState(snapshot({ details: both }), NOW)?.playlistId, 'PLabc_123');
  assert.equal(toPlayerState(snapshot({ details: playlistOnly }), NOW)?.collectionName, 'Late night');
});

test('toPlayerState falls back to the album when the track is not played from a playlist, else has no collection', () => {
  const albumOnly = toPlayerState(snapshot({ details: { ...details, playlistName: null } }), NOW);
  const neither = { ...details, albumName: null, playlistName: null };

  assert.equal(albumOnly?.collectionName, 'Miss You');
  assert.equal(albumOnly?.playlistId, null);
  assert.equal(toPlayerState(snapshot({ details: neither }), NOW)?.collectionName, null);
});

test('toPlayerState falls back to the media session artist and has no links without usable details', () => {
  const noArtists = toPlayerState(snapshot({ details: { ...details, artists: [], albumId: null } }), NOW);
  const noVideo = toPlayerState(snapshot({ videoId: null, details: null }), NOW);

  for (const state of [noArtists, noVideo]) {
    assert.equal(state?.artist, 'TRVNSPORTER, Narvent và SKVLENT');
    assert.equal(state?.artistChannelId, null);
    assert.equal(state?.albumId, null);
  }
  assert.equal(noVideo?.videoId, null);
  assert.equal(toPlayerState(snapshot(), NOW)?.albumId, ALBUM);
  assert.equal(toPlayerState(snapshot(), NOW)?.videoId, 'dQw4w9WgXcQ');
});

test('toPlayerState waits while the details of the current video have not arrived yet', () => {
  assert.equal(toPlayerState(snapshot({ details: null }), NOW), null);
  assert.equal(toPlayerState(snapshot({ details: { ...details, videoId: 'previousVid' } }), NOW), null);
});

test('toPlayerState returns null while there is nothing worth showing', () => {
  const empty = { title: '', artist: 'A', artwork: [] };
  const nothing: [string, Partial<PlayerSnapshot>][] = [
    ['an ad is playing', { adShowing: true }],
    ['no media session metadata', { metadata: null }],
    ['an empty title', { metadata: empty }],
    ['no video element', { video: null }],
  ];
  for (const duration of [NaN, 0, Infinity]) {
    nothing.push([`duration ${duration}`, { video: { currentTime: 0, duration, paused: false } }]);
  }

  for (const [name, overrides] of nothing) {
    assert.equal(toPlayerState(snapshot(overrides), NOW), null, name);
  }
});

test('toPlayerState accepts a live stream whose player reports a huge or endless length, and keeps when it went live', () => {
  const since = NOW - 3_600_000;
  const live = { ...details, durationSeconds: null, live: true, liveStartMs: since };

  for (const duration of [9_200_000, Infinity]) {
    const state = toPlayerState(snapshot({ details: live, video: { currentTime: 9_100_000, duration, paused: false } }), NOW);
    assert.equal(state?.live, true, `duration ${duration}`);
    assert.equal(state?.liveStartMs, since);
    assert.deepEqual([state?.startTimestampMs, state?.endTimestampMs], [0, 0], 'no position to show');
  }
  assert.equal(toPlayerState(snapshot({ video: { currentTime: 1, duration: Infinity, paused: false } }), NOW), null, 'not live: still waiting for a length');
  const song = toPlayerState(snapshot(), NOW);
  assert.deepEqual([song?.live, song?.liveStartMs], [false, null]);
});

test('toPlayerState ignores a live start that lies in the future, as a scheduled stream has', () => {
  const scheduled = { ...details, durationSeconds: null, live: true, liveStartMs: NOW + 60_000 };
  assert.equal(toPlayerState(snapshot({ details: scheduled }), NOW)?.liveStartMs, null);
});
