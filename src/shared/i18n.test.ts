import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Locale } from 'discord-api-types/v10';
import { LANGUAGES, playButtonLabel, playbackLabel, repositoryButtonLabel, resolveLanguage, watchButtonLabel } from './i18n.ts';

// Discord rejects button labels longer than 32 characters.
const MAX_LABEL_LENGTH = 32;

test('every language is complete: unique code, native name, both playback states, and button labels within the Discord limit', () => {
  const codes = LANGUAGES.map((language) => language.code);
  assert.equal(new Set(codes).size, codes.length, 'language codes are unique');

  for (const { code, name, playButton, watchButton, repository, playing, paused, live } of LANGUAGES) {
    assert.ok(name.length > 0, `${code} name`);
    assert.ok(playing.length > 0 && paused.length > 0 && playing !== paused, `${code} playback states`);
    assert.ok(playButton.length > 0 && [...playButton].length <= MAX_LABEL_LENGTH, `${code} play label: ${playButton}`);
    assert.ok(live.length > 0 && live !== playing && live !== paused, `${code} live word`);
    assert.ok(watchButton.length > 0 && [...watchButton].length <= MAX_LABEL_LENGTH, `${code} watch label: ${watchButton}`);
    assert.ok(repository.includes('GitHub') && [...repository].length <= MAX_LABEL_LENGTH, `${code} repository label: ${repository}`);
  }
});

test('the label functions follow resolveLanguage, falling back to English', () => {
  assert.equal(playbackLabel('vi-VN', false), 'Đang phát');
  assert.equal(playbackLabel('xx', true), 'Paused');
  assert.equal(playbackLabel('en', false, true), 'On Live');
  assert.equal(playbackLabel('vi', true, true), 'Đang phát trực tiếp', 'paused or not');
  assert.equal(repositoryButtonLabel('vi-VN'), 'Kho lưu trữ GitHub');
  assert.equal(repositoryButtonLabel('xx'), 'GitHub Repository');
  assert.equal(playButtonLabel('vi-VN'), playButtonLabel('vi'));
  assert.notEqual(playButtonLabel('vi'), playButtonLabel('en'));
  assert.equal(watchButtonLabel('vi-VN'), 'Xem trên YouTube');
  assert.equal(watchButtonLabel('xx'), 'Watch on YouTube');
});

test('resolveLanguage matches an exact code, or falls back from a regional variant to its language', () => {
  for (const [locale, expected] of [['vi', 'vi'], ['zh-TW', 'zh-TW'], ['vi-VN', 'vi'], ['en-GB', 'en'], ['ja-JP', 'ja'], ['ko-KR', 'ko']]) {
    assert.equal(resolveLanguage(locale!), expected, locale);
  }
});

test('resolveLanguage separates Simplified and Traditional Chinese', () => {
  for (const locale of ['zh', 'zh-CN', 'zh-SG', 'zh-Hans', 'zh-Hans-CN']) {
    assert.equal(resolveLanguage(locale), 'zh-CN', locale);
  }
  for (const locale of ['zh-TW', 'zh-HK', 'zh-MO', 'zh-Hant', 'zh-Hant-TW']) {
    assert.equal(resolveLanguage(locale), 'zh-TW', locale);
  }
});

test('resolveLanguage sends a language that has no label, or unknown or empty input, to English', () => {
  for (const locale of ['fr', 'fr-CA', 'es-419', 'pt-BR', 'de', 'ru', 'th', 'xx', '', 'not a locale!']) {
    assert.equal(resolveLanguage(locale), 'en', locale);
  }
});

test('resolveLanguage tolerates underscores and letter case', () => {
  assert.equal(resolveLanguage('vi_VN'), 'vi');
  assert.equal(resolveLanguage('VI'), 'vi');
  assert.equal(resolveLanguage('zh_tw'), 'zh-TW');
});

const DISCORD_LOCALES: string[] = Object.values(Locale);
const baseLanguage = (code: string): string => code.split('-')[0]!;

test('every language corresponds to a locale Discord supports', () => {
  for (const { code } of LANGUAGES) {
    assert.ok(
      DISCORD_LOCALES.some((locale) => locale === code || baseLanguage(locale) === code),
      `${code} is not a Discord locale`,
    );
  }
});

test('a Discord locale resolves to its own language when there is a label for it, else to English', () => {
  const supported = new Set(LANGUAGES.map((language) => baseLanguage(language.code)));

  for (const locale of DISCORD_LOCALES) {
    const expected = supported.has(baseLanguage(locale)) ? baseLanguage(locale) : 'en';
    assert.equal(baseLanguage(resolveLanguage(locale)), expected, locale);
  }
});
