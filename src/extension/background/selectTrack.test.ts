import { test } from 'node:test';
import assert from 'node:assert/strict';
import { selectTrack, type TabEntry } from './selectTrack.ts';
import type { PlayerState } from '../track/playerState.ts';
import { playButtonLabel } from '../../shared/i18n.ts';
import { DEFAULT_SETTINGS, type Settings } from '../../shared/settings.ts';

const CHANNEL = 'UCvG6SZfCwSCCjifUpGHw1EA';
const ALBUM = 'MPREb_nWA3z8K9P9T';

function state(title: string, overrides: Partial<PlayerState> = {}): PlayerState {
  return {
    title,
    artist: 'Artist',
    artistChannelId: null,
    albumId: null,
    titleWithoutCredit: null,
    credits: [],
    collectionName: null,
    playlistId: null,
    artworkUrl: null,
    videoId: null,
    watching: false,
    live: false,
    liveStartMs: null,
    startTimestampMs: 1000,
    endTimestampMs: 2000,
    playing: true,
    ...overrides,
  };
}

function entry(title: string, updatedAt: number, overrides: Partial<PlayerState> = {}) {
  const tab: TabEntry = { state: state(title, overrides), updatedAt };
  return tab;
}

const settings = (overrides: Partial<Settings> = {}): Settings => ({
  ...DEFAULT_SETTINGS,
  ...overrides,
});

test('selectTrack returns the track of a playing tab without the playing flag or IDs', () => {
  assert.deepEqual(selectTrack([entry('A', 1)], settings(), 'en'), {
    kind: 'listening',
    live: false,
    title: 'A',
    artist: 'Artist',
    artistUrl: null,
    imageUrl: null,
    artworkUrl: null,
    imageText: null,
    playbackText: 'Playing',
    repositoryLabel: 'GitHub Repository',
    button: null,
    startTimestampMs: 1000,
    endTimestampMs: 2000,
    paused: false,
  });
});

test('selectTrack words the repository button and the playback text in the language of the user', () => {
  const label = (locale: string, overrides: Partial<PlayerState> = {}) => selectTrack([entry('A', 1, overrides)], settings(), locale);

  assert.equal(label('vi')?.repositoryLabel, 'Kho lưu trữ GitHub');
  assert.equal(label('ja-JP')?.repositoryLabel, 'GitHub リポジトリ');
  assert.equal(label('vi')?.playbackText, 'Đang phát');
  assert.equal(label('vi', { playing: false })?.playbackText, 'Tạm dừng');
});

test('selectTrack links the artist, the artwork (playlist before album) and shows the collection on hover', () => {
  const linked = selectTrack([entry('A', 1, { artistChannelId: CHANNEL, albumId: ALBUM, collectionName: 'Miss You' })], settings(), 'en');
  const playlist = [entry('A', 1, { albumId: ALBUM, collectionName: 'Hopeless', playlistId: 'PLabc_123' })];

  assert.equal(linked?.artistUrl, `https://music.youtube.com/channel/${CHANNEL}`);
  assert.equal(linked?.imageUrl, `https://music.youtube.com/browse/${ALBUM}`);
  assert.equal(linked?.imageText, 'Miss You');
  assert.equal(selectTrack(playlist, settings(), 'en')?.imageUrl, 'https://music.youtube.com/playlist?list=PLabc_123');
  assert.equal(selectTrack([entry('A', 1)], settings(), 'en')?.imageUrl, null);
});

test('selectTrack adds a play button localised to the given language when the video ID is known', () => {
  const track = selectTrack([entry('A', 1, { videoId: 'dQw4w9WgXcQ' })], settings(), 'vi');

  assert.deepEqual(track?.button, {
    label: playButtonLabel('vi'),
    url: 'https://music.youtube.com/watch?v=dQw4w9WgXcQ',
  });
});

test('selectTrack shows the original title without the Latin version YouTube Music appends', () => {
  const entries = [entry('ひとひら - Hitohira', 1)];

  assert.equal(selectTrack(entries, settings(), 'en')?.title, 'ひとひら');
});

const credited = (overrides: Partial<PlayerState> = {}) =>
  entry('ピュア - Pure (cùng với Eriko Hashimoto)', 1, {
    artist: 'PAS TASTA',
    artistChannelId: CHANNEL,
    titleWithoutCredit: 'ピュア - Pure',
    credits: ['Eriko Hashimoto'],
    ...overrides,
  });

test('selectTrack takes the credit out of the title and puts the credited names after the artists', () => {
  const track = selectTrack([credited()], settings(), 'vi');

  assert.equal(track?.title, 'ピュア');
  assert.equal(track?.artist, 'PAS TASTA, Eriko Hashimoto');
  assert.equal(track?.artistUrl, `https://music.youtube.com/channel/${CHANNEL}`, 'the first artist is still linked');
  assert.equal(selectTrack([credited({ credits: ['A', 'B', 'C'] })], settings(), 'vi')?.artist, 'PAS TASTA, A, B, C');
});

test('selectTrack handles a credit whose names are already artists, or when there is no artist', () => {
  const known = selectTrack([credited({ credits: [] })], settings(), 'vi');

  assert.equal(known?.title, 'ピュア');
  assert.equal(known?.artist, 'PAS TASTA');
  assert.equal(selectTrack([credited({ artist: '' })], settings(), 'vi')?.artist, 'Eriko Hashimoto');
});

test('selectTrack prefers the most recent playing tab, else the most recent paused one without progress', () => {
  const playing = [entry('Old', 1), entry('New', 5), entry('Middle', 3)];
  const paused = [entry('Older', 1, { playing: false }), entry('Newer', 5, { playing: false })];
  const mixed = [entry('Paused but newer', 9, { playing: false }), entry('Playing', 1)];

  assert.equal(selectTrack(playing, settings(), 'en')?.title, 'New');
  assert.equal(selectTrack(mixed, settings(), 'en')?.title, 'Playing');
  const track = selectTrack(paused, settings(), 'en');
  assert.equal(track?.title, 'Newer');
  assert.equal(track?.paused, true);
  assert.equal(track?.startTimestampMs, null);
  assert.equal(track?.endTimestampMs, null);
});

test('selectTrack returns null when there is nothing to show or the extension is switched off', () => {
  assert.equal(selectTrack([], settings(), 'en'), null);
  assert.equal(selectTrack([entry('A', 1)], settings({ enabled: false }), 'en'), null);
});

const WATCH_ID = 'dQw4w9WgXcQ';
const VIDEO_CHANNEL = 'UCuAXFkgsw1L7xaCfnd5JJOw';

test('selectTrack shows a watched video as Watching, with YouTube links and without album or playlist', () => {
  const watched = entry('Never Gonna Give You Up (Official Video)', 1, {
    watching: true,
    videoId: WATCH_ID,
    artist: 'Rick Astley',
    artistChannelId: VIDEO_CHANNEL,
    albumId: ALBUM,
    collectionName: 'Whenever You Need Somebody',
    playlistId: 'PLabc',
    artworkUrl: 'https://img/thumb',
  });

  assert.deepEqual(selectTrack([watched], settings(), 'en'), {
    kind: 'watching',
    live: false,
    title: 'Never Gonna Give You Up (Official Video)',
    artist: 'Rick Astley',
    artistUrl: `https://www.youtube.com/channel/${VIDEO_CHANNEL}`,
    imageUrl: null,
    artworkUrl: 'https://img/thumb',
    imageText: null,
    playbackText: 'Playing',
    repositoryLabel: 'GitHub Repository',
    button: { label: 'Watch on YouTube', url: `https://www.youtube.com/watch?v=${WATCH_ID}` },
    startTimestampMs: 1000,
    endTimestampMs: 2000,
    paused: false,
  });
});

test('selectTrack keeps the title of a video as its creator wrote it', () => {
  const song = entry('ひとひら - Hitohira', 1);
  const video = entry('ひとひら - Hitohira', 1, { watching: true });

  assert.equal(selectTrack([song], settings(), 'en')?.title, 'ひとひら', 'a song is shown by its original name');
  assert.equal(selectTrack([video], settings(), 'en')?.title, 'ひとひら - Hitohira');
});

test('selectTrack words the watch button in the language of the user and drops it without a video ID', () => {
  const watched = (overrides: Partial<PlayerState> = {}) =>
    selectTrack([entry('V', 1, { watching: true, ...overrides })], settings(), 'vi');

  assert.equal(watched({ videoId: WATCH_ID })?.button?.label, 'Xem trên YouTube');
  assert.equal(watched({ videoId: null })?.button, null);
  assert.equal(watched({ playing: false })?.paused, true);
});

const LIVE_SINCE = 1_700_000_000_000;

test('selectTrack shows a live stream as the time since it went live, with no end, paused or not', () => {
  const live = (overrides: Partial<PlayerState> = {}) =>
    selectTrack([entry('Lofi radio', 1, { watching: true, live: true, liveStartMs: LIVE_SINCE, ...overrides })], settings(), 'en');

  assert.equal(live()?.live, true);
  assert.equal(live()?.startTimestampMs, LIVE_SINCE);
  assert.equal(live()?.endTimestampMs, null);
  assert.equal(live({ playing: false })?.startTimestampMs, LIVE_SINCE, 'a stream goes on while you are paused');
  assert.equal(live({ playing: false })?.paused, true);
  assert.equal(live({ liveStartMs: null })?.startTimestampMs, null, 'the player did not say when it began');
});

test('selectTrack words the hover text of a live stream as On Live, in the language of the user', () => {
  const label = (locale: string, playing: boolean) =>
    selectTrack([entry('Radio', 1, { watching: true, live: true, playing })], settings(), locale)?.playbackText;

  assert.equal(label('en', true), 'On Live');
  assert.equal(label('en', false), 'On Live');
  assert.equal(label('vi', true), 'Đang phát trực tiếp');
});

test('selectTrack gives a live stream played as a song the same clock, without a progress bar', () => {
  const song = selectTrack([entry('Lofi radio', 1, { watching: false, live: true, liveStartMs: LIVE_SINCE })], settings(), 'en');

  assert.equal(song?.kind, 'listening');
  assert.equal(song?.live, true);
  assert.equal(song?.startTimestampMs, LIVE_SINCE);
  assert.equal(song?.endTimestampMs, null);
  assert.equal(song?.playbackText, 'On Live');
});
