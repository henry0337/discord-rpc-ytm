import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildPopupModel, liveElapsedOf, progressOf } from './popupModel.ts';
import type { Status } from '../status.ts';
import type { Track } from '../../shared/protocol.ts';
import { headerLine, playbackIconUrl, REPOSITORY_BUTTON } from '../../shared/display.ts';
import { DEFAULT_SETTINGS } from '../../shared/settings.ts';

const NOW_MS = 1_700_000_000_000;

const track: Track = {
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
  button: { label: 'Phát trên YouTube Music', url: 'https://music.youtube.com/watch?v=abc' },
  startTimestampMs: NOW_MS - 72_000,
  endTimestampMs: NOW_MS - 72_000 + 212_000,
  paused: false,
};

const status: Status = {
  settings: DEFAULT_SETTINGS,
  host: 'connected',
  hostError: null,
  discordConnected: true,
  reconnecting: false,
  now: track,
  shown: true,
  buttonLanguage: 'vi',
  tabs: 1,
  version: '0.1.0',
};

test('both connections show as ok when everything works, and an idle host is neither good nor bad', () => {
  const { health, banner } = buildPopupModel(status);

  assert.deepEqual(health.host, { tone: 'ok', text: 'Connected' });
  assert.deepEqual(health.discord, { tone: 'ok', text: 'Connected' });
  assert.equal(banner, null);

  const idle = buildPopupModel({ ...status, host: 'idle', discordConnected: false, now: null, shown: false });
  assert.equal(idle.health.host.tone, 'off');
  assert.equal(idle.banner, null);
});

test('a missing native host is an error with the command that fixes it, and Discord is unknown', () => {
  const { health, banner } = buildPopupModel({
    ...status,
    host: 'unavailable',
    hostError: 'Specified native messaging host not found.',
    discordConnected: false,
  });

  assert.equal(health.host.tone, 'bad');
  assert.equal(health.discord.tone, 'off');
  assert.equal(banner?.tone, 'bad');
  assert.equal(banner?.command, 'pnpm run install-host');
  assert.equal(banner?.detail, 'Specified native messaging host not found.');
  assert.equal(banner?.reconnect, null, 'reconnecting cannot fix a missing host');
});

test('a lost Discord connection is a warning that offers to reconnect, and shows as busy while reconnecting', () => {
  const lost = buildPopupModel({ ...status, discordConnected: false });
  const busy = buildPopupModel({ ...status, discordConnected: false, reconnecting: true });

  assert.equal(lost.health.discord.tone, 'warn');
  assert.equal(lost.banner?.tone, 'warn');
  assert.equal(lost.banner?.command, null);
  assert.equal(lost.banner?.reconnect, 'idle');
  assert.equal(busy.health.discord.tone, 'busy');
  assert.equal(busy.banner?.reconnect, 'busy');
});

test('the card is dimmed, with a note why, while Discord cannot be reached or the extension is off, and absent when nothing plays', () => {
  const normal = buildPopupModel(status);
  const unreachable = buildPopupModel({ ...status, discordConnected: false });
  const off = buildPopupModel({ ...status, shown: false, settings: { ...DEFAULT_SETTINGS, enabled: false } });
  const nothing = buildPopupModel({ ...status, now: null, shown: false });

  assert.equal(normal.card?.dim, false);
  assert.notEqual(normal.note, '', 'a reminder that Discord hides your own buttons');
  assert.equal(unreachable.card?.dim, true);
  assert.notEqual(unreachable.card?.header, headerLine('listening'));
  assert.equal(off.card?.dim, true);
  assert.notEqual(off.note, '');
  assert.notEqual(off.note, normal.note);
  assert.equal(nothing.card, null);
});

test('the card mirrors the Discord activity, with the repository button in the language of the track', () => {
  const { card } = buildPopupModel(status);

  assert.equal(card?.header, headerLine('listening'));
  assert.equal(card?.title, 'Lycoris');
  assert.equal(card?.artist, 'auritni');
  assert.equal(card?.artistUrl, track.artistUrl);
  assert.equal(card?.artworkUrl, 'https://img/1');
  assert.equal(card?.playbackIcon, playbackIconUrl(false));
  assert.deepEqual(card?.buttons, [track.button, REPOSITORY_BUTTON]);
  assert.equal(card?.progress, true);

  const localized = buildPopupModel({ ...status, now: { ...track, repositoryLabel: 'Kho mã nguồn GitHub' } });
  assert.equal(localized.card?.buttons[1]?.label, 'Kho mã nguồn GitHub');
  const noPlay = buildPopupModel({ ...status, now: { ...track, button: null } });
  assert.deepEqual(noPlay.card?.buttons, [REPOSITORY_BUTTON]);
});

test('a paused track has no progress bar and wears the pause icon', () => {
  const paused = { ...track, paused: true, startTimestampMs: null, endTimestampMs: null };
  const { card } = buildPopupModel({ ...status, now: paused });

  assert.equal(card?.progress, false);
  assert.equal(card?.playbackIcon, playbackIconUrl(true));
});

test('the language note names the browser language while automatic, or says the user chose', () => {
  const auto = buildPopupModel(status).languageNote;
  const chosen = buildPopupModel({ ...status, settings: { ...DEFAULT_SETTINGS, language: 'ja' } }).languageNote;

  assert.ok(auto.includes('Tiếng Việt'));
  assert.ok(!chosen.includes('Tiếng Việt'));
});

test('progressOf reports elapsed and total time and the fraction played, formatting long tracks with hours', () => {
  const long = { ...track, startTimestampMs: NOW_MS - 3_725_000, endTimestampMs: NOW_MS + 3_600_000 };

  assert.deepEqual(progressOf(track, NOW_MS), { elapsed: '1:12', total: '3:32', fraction: 72 / 212 });
  assert.equal(progressOf(long, NOW_MS)?.elapsed, '1:02:05');
});

test('progressOf stays within the track, and is null without timestamps', () => {
  assert.equal(progressOf(track, NOW_MS - 100_000)?.fraction, 0);
  assert.equal(progressOf(track, NOW_MS + 1_000_000)?.fraction, 1);
  assert.equal(progressOf(track, NOW_MS + 1_000_000)?.elapsed, '3:32');
  assert.equal(progressOf({ ...track, startTimestampMs: null, endTimestampMs: null }, NOW_MS), null);
});

test('the card header says Watching for a video', () => {
  const { card } = buildPopupModel({ ...status, now: { ...track, kind: 'watching' } });

  assert.equal(card?.header, headerLine('watching'));
  assert.notEqual(card?.header, headerLine('listening'));
});

test('the card of a live stream has a live icon and a clock instead of a progress bar', () => {
  const since = 1_700_000_000_000;
  const live = { ...track, kind: 'watching' as const, live: true, startTimestampMs: since, endTimestampMs: null };
  const { card } = buildPopupModel({ ...status, now: live });

  assert.equal(card?.progress, false);
  assert.equal(card?.live, true);
  assert.equal(card?.playbackIcon, playbackIconUrl(false, true));
  assert.equal(liveElapsedOf(live, since + (3 * 3600 + 5 * 60 + 9) * 1000), '3:05:09');
  assert.equal(liveElapsedOf(live, since + (800 * 3600) * 1000), '800:00:00', 'hours do not wrap into days');
  assert.equal(liveElapsedOf(live, since - 5000), '0:00', 'a clock that is a little ahead');
  assert.equal(liveElapsedOf(track, since), null, 'not live');
});
