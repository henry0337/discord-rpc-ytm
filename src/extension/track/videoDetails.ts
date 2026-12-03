import { CHANNEL_ID_PATTERN, type TrackDetails } from './trackDetails.ts';

// On youtube.com the player knows everything the activity needs about the video: its title, its
// channel and its length. YouTube Music's `next` endpoint is not used there.

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
}

/** When a live stream went live: `microformat.playerMicroformatRenderer.liveBroadcastDetails.startTimestamp`. */
function liveStart(playerResponse: Record<string, unknown>): number | null {
  const microformat = isRecord(playerResponse.microformat) ? playerResponse.microformat : {};
  const renderer = isRecord(microformat.playerMicroformatRenderer) ? microformat.playerMicroformatRenderer : {};
  const broadcast = isRecord(renderer.liveBroadcastDetails) ? renderer.liveBroadcastDetails : {};
  const started = typeof broadcast.startTimestamp === 'string' ? Date.parse(broadcast.startTimestamp) : NaN;
  return Number.isFinite(started) && started > 0 ? started : null;
}

/**
 * Reads the player response of YouTube (`movie_player.getPlayerResponse()`) into the same shape
 * YouTube Music's details have, with the channel as the only artist. Null while the response
 * belongs to another video, as it does for a moment after the video changes.
 */
export function parseVideoDetails(playerResponse: unknown, videoId: string): TrackDetails | null {
  const video = isRecord(playerResponse) ? playerResponse.videoDetails : undefined;
  if (!isRecord(playerResponse) || !isRecord(video) || video.videoId !== videoId) return null;

  const author = text(video.author);
  const channelId =
    typeof video.channelId === 'string' && CHANNEL_ID_PATTERN.test(video.channelId) ? video.channelId : null;
  // A live stream has no length (0); a premiere is announced with one that is not playing yet.
  const seconds = Number(video.lengthSeconds);
  const live = video.isLive === true;
  const startedAt = live ? liveStart(playerResponse) : null;
  return {
    videoId,
    title: text(video.title),
    artists: author ? [{ name: author, channelId }] : [],
    albumId: null,
    albumName: null,
    playlistName: null,
    playlistId: null,
    durationSeconds: Number.isFinite(seconds) && seconds > 0 ? seconds : null,
    credit: null,
    ...(live && { live: true }),
    ...(startedAt !== null && { liveStartMs: startedAt }),
  };
}

/** Whether the player response says the video is a live stream right now. */
export function isLiveStream(playerResponse: unknown, videoId: string): boolean {
  return parseVideoDetails(playerResponse, videoId)?.live === true;
}

/**
 * YouTube Music describes a track without saying it is live; this marks its details as a live
 * stream, with the time it went live when that is known.
 */
export function withLive(details: TrackDetails, liveStartMs: number | null): TrackDetails {
  return { ...details, live: true, ...(liveStartMs !== null && { liveStartMs }) };
}
