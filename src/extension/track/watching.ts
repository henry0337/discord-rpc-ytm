// Whether what the tab plays is shown as a video ("Watching") rather than a song ("Listening to").

/** The part of a DOM element this module reads, so it can be tested without a DOM. */
export interface AttributeSource {
  hasAttribute(name: string): boolean;
  getAttribute(name: string): string | null;
}

export type Site = 'music' | 'video';

const MUSIC_HOSTNAME = 'music.youtube.com';

/** `music`: YouTube Music, where songs may also be watched as videos. `video`: YouTube itself. */
export function siteOf(hostname: string): Site {
  return hostname === MUSIC_HOSTNAME ? 'music' : 'video';
}

/**
 * Everything on YouTube is a video. On YouTube Music a track is only watched when it has both a
 * song and a video version (the "Song | Video" switch of the player bar says so with these
 * attributes) and the video one is selected; a track without the switch stays a song.
 */
export function isWatching(site: Site, avToggle: AttributeSource | null): boolean {
  if (site === 'video') return true;
  if (!avToggle) return false;
  return (
    avToggle.hasAttribute('audio-only-playback-available') &&
    avToggle.hasAttribute('selected-item-has-video') &&
    avToggle.getAttribute('is-video-playback-mode-selected') === 'true'
  );
}
