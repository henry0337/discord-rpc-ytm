import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SETTINGS, parseSettings, validatePatch } from './settings.ts';

test('parseSettings returns the defaults when nothing is stored', () => {
  assert.deepEqual(parseSettings({}), DEFAULT_SETTINGS);
});

test('parseSettings keeps valid stored values', () => {
  const stored = { enabled: false, language: 'vi' };

  assert.deepEqual(parseSettings(stored), stored);
});

test('parseSettings falls back to the default for each invalid value separately, and ignores unknown keys', () => {
  assert.deepEqual(parseSettings({ enabled: 'yes', language: 'klingon', whenPaused: 'show' }), DEFAULT_SETTINGS);
  assert.equal(parseSettings({ enabled: false, language: 'klingon' }).enabled, false);
});

test('validatePatch keeps only known keys with valid values, and nothing for input that is not an object', () => {
  assert.deepEqual(validatePatch({ enabled: false, language: 'vi', whenPaused: 'show', unknown: true }), {
    enabled: false,
    language: 'vi',
  });
  for (const value of [null, undefined, 5, 'x', []]) {
    assert.deepEqual(validatePatch(value), {}, String(value));
  }
});
