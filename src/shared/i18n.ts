export interface Language {
  /** Lower-case language code, plus a region only where the variants differ (zh-CN, zh-TW). */
  code: string;
  /** The language's name in itself, for the language picker. */
  name: string;
  /** Label of the Discord button that opens the track on YouTube Music. Discord caps it at 32 characters. */
  playButton: string;
  /** Label of the Discord button that opens the video on YouTube. Same 32-character cap. */
  watchButton: string;
  /** Label of the Discord button that opens this project's repository. Same 32-character cap. */
  repository: string;
  /** Hover text of the playback icon while a track plays and while it is paused. */
  playing: string;
  paused: string;
  /** Hover text of the playback icon of a live stream, which says only that it is live. */
  live: string;
}

export const LANGUAGES: readonly Language[] = [
  { code: 'en', name: 'English', playButton: 'Play on YouTube Music', watchButton: 'Watch on YouTube', repository: 'GitHub Repository', playing: 'Playing', paused: 'Paused', live: 'On Live' },
  { code: 'vi', name: 'Tiếng Việt', playButton: 'Phát trên YouTube Music', watchButton: 'Xem trên YouTube', repository: 'Kho lưu trữ GitHub', playing: 'Đang phát', paused: 'Tạm dừng', live: 'Đang phát trực tiếp' },
  { code: 'ja', name: '日本語', playButton: 'YouTube Music で再生', watchButton: 'YouTube で視聴', repository: 'GitHub リポジトリ', playing: '再生中', paused: '一時停止中', live: 'ライブ配信中' },
  { code: 'ko', name: '한국어', playButton: 'YouTube Music 에서 재생', watchButton: 'YouTube 에서 시청', repository: 'GitHub 리포지토리', playing: '재생 중', paused: '일시중지됨', live: '라이브 중' },
  { code: 'zh-CN', name: '简体中文', playButton: '在 YouTube Music 播放', watchButton: '在 YouTube 观看', repository: 'GitHub 存储库', playing: '播放中', paused: '已暂停', live: '直播中' },
  { code: 'zh-TW', name: '繁體中文', playButton: '在 YouTube Music 播放', watchButton: '在 YouTube 觀看', repository: 'GitHub 儲存庫', playing: '播放中', paused: '已暫停', live: '直播中' },
];

const FALLBACK_LANGUAGE = 'en';
const TRADITIONAL_CHINESE_SUBTAGS = new Set(['tw', 'hk', 'mo', 'hant']);

/** Maps a BCP 47 locale such as "vi-VN" or "zh_TW" to the code of the closest supported language. */
export function resolveLanguage(locale: string): string {
  const normalized = locale.trim().replace(/_/g, '-').toLowerCase();
  if (!/^[a-z]{2,3}(-[a-z0-9]+)*$/.test(normalized)) return FALLBACK_LANGUAGE;

  const [language = '', ...subtags] = normalized.split('-');
  if (language === 'zh') {
    return subtags.some((subtag) => TRADITIONAL_CHINESE_SUBTAGS.has(subtag)) ? 'zh-TW' : 'zh-CN';
  }
  return LANGUAGES.some((entry) => entry.code === language) ? language : FALLBACK_LANGUAGE;
}

function languageFor(locale: string): Language {
  const code = resolveLanguage(locale);
  return LANGUAGES.find((language) => language.code === code) ?? LANGUAGES[0]!;
}

export function playButtonLabel(locale: string): string {
  return languageFor(locale).playButton;
}

export function watchButtonLabel(locale: string): string {
  return languageFor(locale).watchButton;
}

export function repositoryButtonLabel(locale: string): string {
  return languageFor(locale).repository;
}

/** "Playing" or "Paused"; "On Live" for a live stream, whose icon says the rest. */
export function playbackLabel(locale: string, paused: boolean, live = false): string {
  const language = languageFor(locale);
  if (live) return language.live;
  return paused ? language.paused : language.playing;
}
