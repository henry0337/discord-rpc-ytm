import { test } from 'node:test';
import assert from 'node:assert/strict';
import { playbackIconUrl, REPOSITORY_BUTTON } from '../../shared/display.ts';
import { buildActivity } from './activity.ts';
import type { Track } from '../../shared/protocol.ts';

const track: Track = {
  kind: 'listening',
  live: false,
  title: 'Miss You (Sped Up)',
  artist: 'TRVNSPORTER, Narvent, SKVLENT',
  artistUrl: 'https://music.youtube.com/channel/UCvG6SZfCwSCCjifUpGHw1EA',
  imageUrl: 'https://music.youtube.com/browse/MPREb_nWA3z8K9P9T',
  artworkUrl: 'https://yt3.googleusercontent.com/abc=w544-h544-l90-rj',
  imageText: null,
  playbackText: null,
  repositoryLabel: null,
  button: { label: 'Phát trên YouTube Music', url: 'https://music.youtube.com/watch?v=abc' },
  startTimestampMs: 1_000_000,
  endTimestampMs: 1_176_000,
  paused: false,
};

test('buildActivity shows a Listening activity with clickable artist and artwork, progress bar and button', () => {
  assert.deepEqual(buildActivity(track), {
    type: 2,
    details: 'Miss You (Sped Up)',
    detailsUrl: 'https://music.youtube.com/watch?v=abc',
    state: 'TRVNSPORTER, Narvent, SKVLENT',
    stateUrl: 'https://music.youtube.com/channel/UCvG6SZfCwSCCjifUpGHw1EA',
    largeImageKey: 'https://yt3.googleusercontent.com/abc=w544-h544-l90-rj',
    largeImageUrl: 'https://music.youtube.com/browse/MPREb_nWA3z8K9P9T',
    smallImageKey: playbackIconUrl(false),
    startTimestamp: 1_000_000,
    endTimestamp: 1_176_000,
    statusDisplayType: 1,
    buttons: [
      { label: 'Phát trên YouTube Music', url: 'https://music.youtube.com/watch?v=abc' },
      { label: 'GitHub Repository', url: 'https://github.com/henry0337/discord-rpc-ytm' },
    ],
  });
});

test('buildActivity puts the play or pause icon at the corner of the artwork, with hover text when there is any', () => {
  assert.equal(buildActivity(track).smallImageKey, playbackIconUrl(false));
  assert.equal(buildActivity({ ...track, paused: true }).smallImageKey, playbackIconUrl(true));
  assert.equal(buildActivity({ ...track, playbackText: 'Đang phát' }).smallImageText, 'Đang phát');
});

test('buildActivity sets the hover text of the artwork from the image text', () => {
  assert.equal(buildActivity({ ...track, imageText: 'Miss You' }).largeImageText, 'Miss You');
});

test('buildActivity leaves out what the track does not have', () => {
  const omitted: [string, Partial<Track>, string[]][] = [
    ['no artwork', { artworkUrl: null, imageText: 'Miss You', playbackText: 'Playing' }, ['largeImageKey', 'largeImageText', 'smallImageKey', 'smallImageText']],
    ['no playback or image text', {}, ['smallImageText', 'largeImageText']],
    ['no play button', { button: null }, ['detailsUrl']],
    ['no artist channel', { artistUrl: null }, ['stateUrl']],
    ['no album', { imageUrl: null }, ['largeImageUrl']],
    ['no artist', { artist: '', artistUrl: null }, ['state']],
    ['no timestamps', { startTimestampMs: null, endTimestampMs: null }, ['startTimestamp', 'endTimestamp']],
  ];

  for (const [name, change, keys] of omitted) {
    const activity = buildActivity({ ...track, ...change });
    for (const key of keys) assert.equal(key in activity, false, `${name}: ${key}`);
  }
});

test('buildActivity keeps the title and artist text when their links are missing', () => {
  const activity = buildActivity({ ...track, button: null, artistUrl: null });

  assert.equal(activity.details, 'Miss You (Sped Up)');
  assert.equal(activity.state, 'TRVNSPORTER, Narvent, SKVLENT');
});

test('buildActivity always keeps the repository button, in the language the track asks for', () => {
  const label = (repositoryLabel: string | null) =>
    buildActivity({ ...track, repositoryLabel }).buttons?.[1]?.label;

  assert.deepEqual(buildActivity({ ...track, button: null }).buttons, [
    { label: REPOSITORY_BUTTON.label, url: REPOSITORY_BUTTON.url },
  ]);
  assert.equal(label('Kho mã nguồn GitHub'), 'Kho mã nguồn GitHub');
  assert.equal(label(null), 'GitHub Repository');
  assert.equal(buildActivity({ ...track, repositoryLabel: 'x'.repeat(50) }).buttons?.[1]?.url, REPOSITORY_BUTTON.url);
});

test('buildActivity truncates a button label to the 32 characters Discord allows', () => {
  const button = { label: 'x'.repeat(50), url: 'https://music.youtube.com/watch?v=abc' };
  const label = buildActivity({ ...track, button }).buttons?.[0]?.label ?? '';

  assert.equal([...label].length, 32);
  assert.ok(label.endsWith('…'));
});

test('buildActivity pads one-character text to two characters and truncates long text to 128', () => {
  const short = buildActivity({ ...track, title: 'A' });
  assert.equal(short.details?.length, 2);
  assert.ok(short.details?.startsWith('A'));

  const long = buildActivity({ ...track, title: 'x'.repeat(300) });
  assert.equal(long.details?.length, 128);
  assert.ok(long.details?.endsWith('…'));
});

test('buildActivity drops the progress bar of a paused track, which would keep running, but still links the artist', () => {
  const activity = buildActivity({ ...track, paused: true });

  assert.equal('startTimestamp' in activity, false);
  assert.equal('endTimestamp' in activity, false);
  assert.equal(activity.stateUrl, track.artistUrl);
});

test('buildActivity shows a watched video as a Watching activity', () => {
  const watching: Track = {
    ...track,
    kind: 'watching',
    artistUrl: 'https://www.youtube.com/channel/UCuAXFkgsw1L7xaCfnd5JJOw',
    imageUrl: null,
    button: { label: 'Watch on YouTube', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' },
  };
  const activity = buildActivity(watching);

  assert.equal(activity.type, 3);
  assert.equal(activity.detailsUrl, 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  assert.equal(activity.stateUrl, watching.artistUrl);
  assert.equal(activity.largeImageUrl, undefined);
  assert.equal(activity.startTimestamp, track.startTimestampMs, 'the progress bar stays');
  assert.deepEqual(activity.buttons, [
    { label: 'Watch on YouTube', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' },
    REPOSITORY_BUTTON,
  ]);
  assert.equal(buildActivity(track).type, 2, 'a song is still Listening');
});

test('buildActivity shows a live stream as the time since it went live, with no end, and a live icon', () => {
  const since = 1_700_000_000_000;
  const live: Track = { ...track, kind: 'watching', live: true, startTimestampMs: since, endTimestampMs: null };

  for (const paused of [false, true]) {
    const activity = buildActivity({ ...live, paused });
    assert.equal(activity.startTimestamp, since, `paused: ${paused}`);
    assert.equal(activity.endTimestamp, undefined);
    assert.equal(activity.smallImageKey, playbackIconUrl(paused, true));
  }
  assert.notEqual(playbackIconUrl(false, true), playbackIconUrl(false));
  assert.equal(buildActivity({ ...live, startTimestampMs: null }).startTimestamp, undefined, 'start unknown');
});
