import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isWatching, siteOf, type AttributeSource } from './watching.ts';

function toggle(attributes: Record<string, string>): AttributeSource {
  return {
    hasAttribute: (name) => name in attributes,
    getAttribute: (name) => attributes[name] ?? null,
  };
}

const SWITCHABLE = { 'audio-only-playback-available': '', 'selected-item-has-video': '' };

test('siteOf tells YouTube Music from YouTube', () => {
  assert.equal(siteOf('music.youtube.com'), 'music');
  assert.equal(siteOf('www.youtube.com'), 'video');
  assert.equal(siteOf('youtube.com'), 'video');
});

test('everything on YouTube is watched, whatever the page has', () => {
  assert.equal(isWatching('video', null), true);
  assert.equal(isWatching('video', toggle({})), true);
});

test('on YouTube Music a track is watched only when it can switch and the video side is selected', () => {
  assert.equal(isWatching('music', toggle({ ...SWITCHABLE, 'is-video-playback-mode-selected': 'true' })), true);
  assert.equal(isWatching('music', toggle({ ...SWITCHABLE, 'is-video-playback-mode-selected': 'false' })), false);
});

test('on YouTube Music a track that cannot switch between song and video is never watched', () => {
  assert.equal(isWatching('music', null), false, 'no switch on the page');
  assert.equal(isWatching('music', toggle({ 'is-video-playback-mode-selected': 'true' })), false);
  assert.equal(
    isWatching('music', toggle({ 'audio-only-playback-available': '', 'is-video-playback-mode-selected': 'true' })),
    false,
    'no video version to select',
  );
  assert.equal(
    isWatching('music', toggle({ 'selected-item-has-video': '', 'is-video-playback-mode-selected': 'true' })),
    false,
    'no audio version: a video-only upload',
  );
});
