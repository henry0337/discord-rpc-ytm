import type { Track } from '../../shared/protocol.ts';
import type { Settings } from '../../shared/settings.ts';
import { originalTitle } from '../track/originalTitle.ts';
import { playbackLabel, repositoryButtonLabel } from '../../shared/i18n.ts';
import { buildPlayButton, buildWatchButton } from './playButton.ts';
import type { PlayerState } from '../track/playerState.ts';
import { albumUrl, channelUrl, playlistUrl, youtubeChannelUrl } from '../track/trackDetails.ts';

export interface TabEntry {
  state: PlayerState;
  /** When the background script last heard from this tab. */
  updatedAt: number;
}

function mostRecent(entries: TabEntry[]): TabEntry | undefined {
  let best: TabEntry | undefined;
  for (const entry of entries) {
    if (!best || entry.updatedAt > best.updatedAt) best = entry;
  }
  return best;
}

/**
 * Picks what to show on Discord: the most recently updated playing tab, else the most recently
 * paused one (shown with a pause icon), else nothing. `locale` decides the
 * language of the "Play on YouTube Music" button and of the playback icon's hover text.
 */
export function selectTrack(
  entries: Iterable<TabEntry>,
  settings: Settings,
  locale: string,
): Track | null {
  if (!settings.enabled) return null;

  const all = [...entries];
  const chosen = mostRecent(all.filter((entry) => entry.state.playing)) ?? mostRecent(all);
  if (!chosen) return null;

  const {
    title,
    titleWithoutCredit,
    credits,
    artist,
    artistChannelId,
    albumId,
    collectionName,
    playlistId,
    artworkUrl,
    videoId,
    watching,
    live,
    liveStartMs,
    startTimestampMs,
    endTimestampMs,
    playing,
  } = chosen.state;
  // A paused track gets no progress bar: Discord would keep counting up. A live stream has no end:
  // it only gets the time since it went live, which keeps being true while paused.
  const timestamps = live
    ? { startTimestampMs: liveStartMs, endTimestampMs: null }
    : {
        startTimestampMs: playing ? startTimestampMs : null,
        endTimestampMs: playing ? endTimestampMs : null,
      };

  if (watching) {
    // A video keeps its own title and has no album or playlist to point at; it leads back to YouTube.
    return {
      kind: 'watching',
      live,
      title: titleWithoutCredit ?? title,
      artist: [artist, ...credits].filter(Boolean).join(', '),
      artistUrl: artistChannelId ? youtubeChannelUrl(artistChannelId) : null,
      imageUrl: null,
      artworkUrl,
      imageText: null,
      playbackText: playbackLabel(locale, !playing, live),
      repositoryLabel: repositoryButtonLabel(locale),
      button: buildWatchButton(videoId, locale),
      ...timestamps,
      paused: !playing,
    };
  }

  // The credit leaves the title and its names join the artist line.
  return {
    kind: 'listening',
    live,
    title: originalTitle(titleWithoutCredit ?? title),
    artist: [artist, ...credits].filter(Boolean).join(', '),
    artistUrl: artistChannelId ? channelUrl(artistChannelId) : null,
    // The link follows the name shown on hover: the playlist being played from, else the album.
    imageUrl: playlistId ? playlistUrl(playlistId) : albumId ? albumUrl(albumId) : null,
    artworkUrl,
    imageText: collectionName,
    playbackText: playbackLabel(locale, !playing, live),
    repositoryLabel: repositoryButtonLabel(locale),
    button: buildPlayButton(videoId, locale),
    ...timestamps,
    paused: !playing,
  };
}
