import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseExtensionMessage } from './messages.ts';

const validTrack = {
  title: 'Song',
  artist: 'Artist',
  artistUrl: 'https://music.youtube.com/channel/UCvG6SZfCwSCCjifUpGHw1EA',
  imageUrl: 'https://music.youtube.com/browse/MPREb_nWA3z8K9P9T',
  artworkUrl: 'https://img/1',
  imageText: null,
  playbackText: null,
  repositoryLabel: null,
  button: { label: 'Play on YouTube Music', url: 'https://music.youtube.com/watch?v=abc' },
  startTimestampMs: 1000,
  endTimestampMs: 2000,
  paused: false,
};

test('parseExtensionMessage accepts a clear message', () => {
  assert.deepEqual(parseExtensionMessage({ type: 'clear' }), { type: 'clear' });
});

test('parseExtensionMessage accepts a reconnect message', () => {
  assert.deepEqual(parseExtensionMessage({ type: 'reconnect' }), { type: 'reconnect' });
});

test('parseExtensionMessage accepts a setTrack message with a valid track', () => {
  const message = { type: 'setTrack', track: validTrack };

  assert.deepEqual(parseExtensionMessage(message), message);
});

test('parseExtensionMessage accepts artwork text, or none, and rejects anything else', () => {
  const withText = { type: 'setTrack', track: { ...validTrack, imageText: 'Miss You' } };
  assert.deepEqual(parseExtensionMessage(withText), withText);

  const { imageText: _i, ...older } = validTrack;
  assert.deepEqual(parseExtensionMessage({ type: 'setTrack', track: older }), { type: 'setTrack', track: validTrack });

  for (const imageText of ['', 7, {}]) {
    const message = { type: 'setTrack', track: { ...validTrack, imageText } };
    assert.equal(parseExtensionMessage(message), null, JSON.stringify(imageText));
  }
});

test('parseExtensionMessage accepts playback text, or none, and rejects anything else', () => {
  const withText = { type: 'setTrack', track: { ...validTrack, playbackText: 'Playing' } };
  assert.deepEqual(parseExtensionMessage(withText), withText);

  const { playbackText: _p, ...older } = validTrack;
  assert.deepEqual(parseExtensionMessage({ type: 'setTrack', track: older }), { type: 'setTrack', track: validTrack });

  for (const playbackText of ['', 7, {}]) {
    const message = { type: 'setTrack', track: { ...validTrack, playbackText } };
    assert.equal(parseExtensionMessage(message), null, JSON.stringify(playbackText));
  }
});

test('parseExtensionMessage accepts a repository label, or none, and rejects anything else', () => {
  const withLabel = { type: 'setTrack', track: { ...validTrack, repositoryLabel: 'Kho mã nguồn GitHub' } };
  assert.deepEqual(parseExtensionMessage(withLabel), withLabel);

  const { repositoryLabel: _r, ...older } = validTrack;
  assert.deepEqual(parseExtensionMessage({ type: 'setTrack', track: older }), { type: 'setTrack', track: validTrack });

  for (const repositoryLabel of ['', 7, {}]) {
    const message = { type: 'setTrack', track: { ...validTrack, repositoryLabel } };
    assert.equal(parseExtensionMessage(message), null, JSON.stringify(repositoryLabel));
  }
});

test('parseExtensionMessage accepts a track without artwork', () => {
  const message = { type: 'setTrack', track: { ...validTrack, artworkUrl: null } };

  assert.deepEqual(parseExtensionMessage(message), message);
});

test('parseExtensionMessage accepts a track without artist or album links', () => {
  const message = { type: 'setTrack', track: { ...validTrack, artistUrl: null, imageUrl: null } };

  assert.deepEqual(parseExtensionMessage(message), message);
});

test('parseExtensionMessage treats missing artist and album links as no links', () => {
  const { artistUrl: _a, imageUrl: _b, ...withoutLinks } = validTrack;
  const parsed = parseExtensionMessage({ type: 'setTrack', track: withoutLinks });

  assert.deepEqual(parsed, {
    type: 'setTrack',
    track: { ...withoutLinks, artistUrl: null, imageUrl: null },
  });
});

test('parseExtensionMessage rejects artist or album links that are not https links', () => {
  const bad = [5, 'javascript:alert(1)', 'http://music.youtube.com/channel/x', ''];

  for (const value of bad) {
    for (const field of ['artistUrl', 'imageUrl']) {
      const message = { type: 'setTrack', track: { ...validTrack, [field]: value } };
      assert.equal(parseExtensionMessage(message), null, `${field}=${JSON.stringify(value)}`);
    }
  }
});

test('parseExtensionMessage accepts a track without a button', () => {
  const message = { type: 'setTrack', track: { ...validTrack, button: null } };

  assert.deepEqual(parseExtensionMessage(message), message);
});

test('parseExtensionMessage treats a missing button as no button', () => {
  const { button: _button, ...withoutButton } = validTrack;
  const parsed = parseExtensionMessage({ type: 'setTrack', track: withoutButton });

  assert.deepEqual(parsed, { type: 'setTrack', track: { ...withoutButton, button: null } });
});

test('parseExtensionMessage rejects a button that is not a label plus an https link', () => {
  const badButtons = [
    'play',
    { label: 5, url: 'https://music.youtube.com/watch?v=abc' },
    { label: 'Play', url: 5 },
    { label: 'Play', url: 'javascript:alert(1)' },
    { label: 'Play', url: 'http://music.youtube.com/watch?v=abc' },
    { label: '', url: 'https://music.youtube.com/watch?v=abc' },
  ];

  for (const button of badButtons) {
    const message = { type: 'setTrack', track: { ...validTrack, button } };
    assert.equal(parseExtensionMessage(message), null, JSON.stringify(button));
  }
});

test('parseExtensionMessage rejects things that are not messages', () => {
  for (const value of [null, undefined, 42, 'clear', [], {}, { type: 'unknown' }]) {
    assert.equal(parseExtensionMessage(value), null, JSON.stringify(value));
  }
});

test('parseExtensionMessage rejects a setTrack with a malformed track', () => {
  const broken = [
    { type: 'setTrack' },
    { type: 'setTrack', track: null },
    { type: 'setTrack', track: { ...validTrack, title: 5 } },
    { type: 'setTrack', track: { ...validTrack, artist: null } },
    { type: 'setTrack', track: { ...validTrack, startTimestampMs: 'now' } },
    { type: 'setTrack', track: { ...validTrack, endTimestampMs: NaN } },
    { type: 'setTrack', track: { ...validTrack, artworkUrl: 7 } },
  ];

  for (const message of broken) {
    assert.equal(parseExtensionMessage(message), null, JSON.stringify(message));
  }
});

test('parseExtensionMessage accepts a track without timestamps, meaning no progress bar', () => {
  const message = {
    type: 'setTrack',
    track: { ...validTrack, startTimestampMs: null, endTimestampMs: null },
  };

  assert.deepEqual(parseExtensionMessage(message), message);
});

test('parseExtensionMessage accepts a paused track', () => {
  const message = { type: 'setTrack', track: { ...validTrack, paused: true } };

  assert.deepEqual(parseExtensionMessage(message), message);
});

test('parseExtensionMessage defaults a missing paused flag', () => {
  const { paused: _p, ...older } = validTrack;
  const parsed = parseExtensionMessage({ type: 'setTrack', track: older });

  assert.deepEqual(parsed, { type: 'setTrack', track: { ...older, paused: false } });
});

test('parseExtensionMessage rejects a non-boolean paused flag', () => {
  const message = { type: 'setTrack', track: { ...validTrack, paused: 'yes' } };

  assert.equal(parseExtensionMessage(message), null);
});
