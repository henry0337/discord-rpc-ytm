import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseExtensionMessage } from './messages.ts';

const validTrack = {
  kind: 'listening',
  live: false,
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

const setTrack = (track: object) => ({ type: 'setTrack', track });

test('parseExtensionMessage accepts clear, reconnect and a setTrack with a valid track', () => {
  assert.deepEqual(parseExtensionMessage({ type: 'clear' }), { type: 'clear' });
  assert.deepEqual(parseExtensionMessage({ type: 'reconnect' }), { type: 'reconnect' });
  assert.deepEqual(parseExtensionMessage(setTrack(validTrack)), setTrack(validTrack));
});

test('parseExtensionMessage accepts the optional fields as null, as missing (meaning null or false), or filled in', () => {
  const nullable = ['artistUrl', 'imageUrl', 'artworkUrl', 'button', 'startTimestampMs', 'endTimestampMs'] as const;
  for (const field of nullable) {
    const parsed = parseExtensionMessage(setTrack({ ...validTrack, [field]: null }));
    assert.deepEqual(parsed, setTrack({ ...validTrack, [field]: null }), field);
  }

  const filled = { ...validTrack, imageText: 'Miss You', playbackText: 'Playing', repositoryLabel: 'Kho mã nguồn GitHub', paused: true };
  assert.deepEqual(parseExtensionMessage(setTrack(filled)), setTrack(filled));

  // Messages from older versions of the extension lack some fields.
  const missing = ['artistUrl', 'imageUrl', 'button', 'imageText', 'playbackText', 'repositoryLabel', 'paused'];
  for (const field of missing) {
    const { [field as keyof typeof validTrack]: _gone, ...older } = validTrack;
    const expected = { ...validTrack, [field]: field === 'paused' ? false : null };
    assert.deepEqual(parseExtensionMessage(setTrack(older)), setTrack(expected), field);
  }
});

test('parseExtensionMessage rejects an empty or non-string imageText, playbackText and repositoryLabel', () => {
  for (const field of ['imageText', 'playbackText', 'repositoryLabel']) {
    for (const value of ['', 7, {}]) {
      assert.equal(parseExtensionMessage(setTrack({ ...validTrack, [field]: value })), null, `${field}=${JSON.stringify(value)}`);
    }
  }
});

test('parseExtensionMessage rejects artist or album links that are not https links', () => {
  const bad = [5, 'javascript:alert(1)', 'http://music.youtube.com/channel/x', ''];

  for (const value of bad) {
    for (const field of ['artistUrl', 'imageUrl']) {
      assert.equal(parseExtensionMessage(setTrack({ ...validTrack, [field]: value })), null, `${field}=${JSON.stringify(value)}`);
    }
  }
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
    assert.equal(parseExtensionMessage(setTrack({ ...validTrack, button })), null, JSON.stringify(button));
  }
});

test('parseExtensionMessage rejects things that are not messages, and a setTrack with a malformed track', () => {
  const broken = [
    null, undefined, 42, 'clear', [], {}, { type: 'unknown' },
    { type: 'setTrack' },
    setTrack(null as unknown as object),
    setTrack({ ...validTrack, title: 5 }),
    setTrack({ ...validTrack, artist: null }),
    setTrack({ ...validTrack, startTimestampMs: 'now' }),
    setTrack({ ...validTrack, endTimestampMs: NaN }),
    setTrack({ ...validTrack, artworkUrl: 7 }),
    setTrack({ ...validTrack, paused: 'yes' }),
  ];

  for (const message of broken) {
    assert.equal(parseExtensionMessage(message), null, JSON.stringify(message));
  }
});

test('parseExtensionMessage reads the kind of a track: listening when absent, watching when said, nothing else', () => {
  const { kind: _kind, ...withoutKind } = validTrack;
  assert.deepEqual(parseExtensionMessage(setTrack(withoutKind)), setTrack(validTrack));
  assert.deepEqual(parseExtensionMessage(setTrack({ ...validTrack, kind: 'watching' })), setTrack({ ...validTrack, kind: 'watching' }));
  assert.equal(parseExtensionMessage(setTrack({ ...validTrack, kind: 'streaming' })), null);
  assert.equal(parseExtensionMessage(setTrack({ ...validTrack, kind: 3 })), null);
});

test('parseExtensionMessage reads the live flag of a track: false when absent, and nothing but a boolean', () => {
  const { live: _live, ...withoutLive } = validTrack;
  assert.deepEqual(parseExtensionMessage(setTrack(withoutLive)), setTrack(validTrack));
  assert.deepEqual(parseExtensionMessage(setTrack({ ...validTrack, live: true })), setTrack({ ...validTrack, live: true }));
  assert.equal(parseExtensionMessage(setTrack({ ...validTrack, live: 'yes' })), null);
});
