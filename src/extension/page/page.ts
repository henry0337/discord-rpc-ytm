import { mayCarryCredit } from '../track/credit.ts';
import { parseChannelList } from '../track/nativeChannels.ts';
import { channelToLearn, NATIVE_LANGUAGE, useNative, wantsNative } from '../track/nativeNames.ts';
import {
  AD_ATTRIBUTE,
  DETAILS_ATTRIBUTE,
  LEARNED_ATTRIBUTE,
  NATIVE_ATTRIBUTE,
  PAGE_BUILD_ATTRIBUTE,
  POSITION_ATTRIBUTE,
  VIDEO_ID_ATTRIBUTE,
} from './pageAttributes.ts';
import { parseTrackDetails, type TrackDetails } from '../track/trackDetails.ts';
import { isLiveStream, parseVideoDetails, withLive } from '../track/videoDetails.ts';
import { siteOf } from '../track/watching.ts';

// Runs in the page's own JavaScript world (manifest `world: "MAIN"`): the player API and the
// page's session are only reachable from there, not from the isolated world the content script
// lives in. Results are handed over through DOM attributes, which both worlds can see.

interface PlayerApi {
  getVideoData?: () => { video_id?: string; list?: string } | undefined;
  getPlaylistId?: () => string | null | undefined;
  getCurrentTime?: () => number;
  getDuration?: () => number;
  getPlayerResponse?: () => unknown;
  classList: DOMTokenList;
}

interface YtConfig {
  get?: (key: string) => unknown;
}

const POLL_MS = 500;
const FETCH_TIMEOUT_MS = 5000;
const FAILURE_BACKOFF_MS = 30_000;
const CACHE_LIMIT = 50;
// The content script hands over the artists it remembers as Japanese; without it (storage failing)
// the page carries on after this long, with none remembered.
const NATIVE_WAIT_MS = 3000;
const LEARNED_LIMIT = 100;
// YouTube Music's own client is not told when a live stream began; YouTube's web client is, on the
// same endpoint. YouTube accepts older client versions for a long time, so a fixed one is enough.
const WEB_CLIENT = { clientName: 'WEB', clientVersion: '2.20261201.00.00' };
const FALLBACK_CONTEXT = {
  client: { clientName: 'WEB_REMIX', clientVersion: '1.20250310.01.00' },
};

const cache = new Map<string, TrackDetails>();
const failedAt = new Map<string, number>();
// When each live stream seen on YouTube Music went live (null: YouTube did not say).
const liveStarts = new Map<string, number | null>();
const liveFailedAt = new Map<string, number>();
const liveFetching = new Set<string>();
const fetching = new Set<string>();
const learned: [string, string][] = [];
const startedAt = Date.now();
const SITE = siteOf(location.hostname);

function player(): PlayerApi | null {
  return document.getElementById('movie_player') as PlayerApi | null;
}

function readVideoId(): string | null {
  const fromPlayer = player()?.getVideoData?.()?.video_id;
  if (fromPlayer) return fromPlayer;
  // Only /watch pages carry ?v=, so this is a fallback and not the primary source.
  return new URL(location.href).searchParams.get('v');
}

/** The playlist the queue is playing from, if the page says so. */
function readPlaylistId(): string | null {
  const api = player();
  const id =
    api?.getPlaylistId?.() ?? api?.getVideoData?.()?.list ?? new URL(location.href).searchParams.get('list');
  return id ? id : null;
}

/**
 * Where the player is within the current track. The <video> element would do for one track, but
 * YouTube Music keeps it running across consecutive tracks, so its time and length add up.
 */
function readPosition(): string | null {
  const api = player();
  const currentTime = api?.getCurrentTime?.();
  const duration = api?.getDuration?.();
  if (typeof currentTime !== 'number' || typeof duration !== 'number') return null;
  return JSON.stringify([currentTime, duration, Date.now()]);
}

function setAttribute(name: string, value: string | null): void {
  const root = document.documentElement;
  if (value === null) root.removeAttribute(name);
  else if (root.getAttribute(name) !== value) root.setAttribute(name, value);
}

interface InnertubeContext {
  client?: Record<string, unknown>;
}

/** The page's own request context, optionally asking for another interface language. */
function requestContext(language?: string): InnertubeContext {
  const ytcfg = (window as unknown as { ytcfg?: YtConfig }).ytcfg;
  const context = (ytcfg?.get?.('INNERTUBE_CONTEXT') as InnertubeContext | undefined) ?? FALLBACK_CONTEXT;
  if (!language) return context;
  return { ...context, client: { ...context.client, hl: language } };
}

// The same endpoint the player uses to describe a track: it lists every artist with its channel
// and the album, which the media session does not.
interface NextOptions {
  language?: string;
  playlistId?: string | null;
}

async function fetchNext(videoId: string, { language, playlistId = null }: NextOptions = {}): Promise<TrackDetails | null> {
  try {
    const response = await fetch('/youtubei/v1/next?prettyPrint=false', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ context: requestContext(language), videoId, ...(playlistId && { playlistId }) }),
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    return response.ok ? parseTrackDetails(await response.json(), videoId, playlistId) : null;
  } catch {
    return null;
  }
}

/** When a live stream went live, asked as YouTube's web player would ask; null when unknown. */
async function fetchLiveStart(videoId: string): Promise<number | null | undefined> {
  try {
    const context = requestContext();
    const response = await fetch('/youtubei/v1/player?prettyPrint=false', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ context: { ...context, client: { ...context.client, ...WEB_CLIENT } }, videoId }),
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!response.ok) return undefined;
    return parseVideoDetails(await response.json(), videoId)?.liveStartMs ?? null;
  } catch {
    return undefined; // Failed: try again later.
  }
}

function ensureLiveStart(videoId: string): void {
  if (liveStarts.has(videoId) || liveFetching.has(videoId)) return;
  if (Date.now() - (liveFailedAt.get(videoId) ?? -Infinity) < FAILURE_BACKOFF_MS) return;

  liveFetching.add(videoId);
  void fetchLiveStart(videoId).then((started) => {
    liveFetching.delete(videoId);
    if (started === undefined) liveFailedAt.set(videoId, Date.now());
    else liveStarts.set(videoId, started);
    tick();
  });
}

/** What the page script noted for the content script to remember: this artist is on a Japanese title. */
function learn(details: TrackDetails): void {
  const channelId = channelToLearn(details);
  if (channelId === null || learned.length >= LEARNED_LIMIT) return;
  if (learned.some(([known, video]) => known === channelId && video === details.videoId)) return;

  learned.push([channelId, details.videoId]);
  setAttribute(LEARNED_ATTRIBUTE, JSON.stringify(learned));
}

async function fetchDetails(
  videoId: string,
  playlistId: string | null,
  japaneseChannels: ReadonlySet<string>,
): Promise<TrackDetails | null> {
  // Asking within a playlist also names it; if that fails (a stale ID), the track alone still works.
  const details = (await fetchNext(videoId, { playlistId })) ?? (playlistId ? await fetchNext(videoId) : null);
  if (!details) return details;

  // Japanese music is shown with its Japanese names, whatever the interface language is.
  if (wantsNative(details, japaneseChannels)) {
    const native = await fetchNext(videoId, { language: NATIVE_LANGUAGE, playlistId: details.playlistId });
    const merged = native ? useNative(details, native) : null;
    if (merged) {
      learn(details);
      return merged;
    }
  }

  if (details.credit || !details.title || !mayCarryCredit(details.title)) return details;

  // The credit is worded in the interface language ("cùng với", "avec"...), which cannot be read
  // reliably. In English it is always "(feat. NAMES)", so ask for that and read the credit there.
  const english = await fetchNext(videoId, { language: 'en' });
  return { ...details, credit: english?.credit ?? null };
}

// The same track can be played from different playlists, and the playlist's name is part of the details.
function detailsKey(videoId: string, playlistId: string | null): string {
  return `${videoId}|${playlistId ?? ''}`;
}

function remember(key: string, details: TrackDetails): void {
  if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value as string);
  cache.set(key, details);
}

function ensureDetails(videoId: string, playlistId: string | null, key: string): void {
  if (cache.has(key) || fetching.has(key)) return;
  const japaneseChannels = parseChannelList(document.documentElement.getAttribute(NATIVE_ATTRIBUTE));
  if (japaneseChannels === null && Date.now() - startedAt < NATIVE_WAIT_MS) return;
  const failedRecently = Date.now() - (failedAt.get(key) ?? -Infinity) < FAILURE_BACKOFF_MS;
  if (failedRecently) return;

  fetching.add(key);
  void fetchDetails(videoId, playlistId, japaneseChannels ?? new Set()).then((details) => {
    fetching.delete(key);
    if (details) remember(key, details);
    else failedAt.set(key, Date.now());
    tick();
  });
}

function tick(): void {
  try {
    const videoId = readVideoId();
    setAttribute(VIDEO_ID_ATTRIBUTE, videoId);
    setAttribute(AD_ATTRIBUTE, player()?.classList.contains('ad-showing') ? '1' : null);
    setAttribute(POSITION_ATTRIBUTE, readPosition());

    if (videoId === null) {
      setAttribute(DETAILS_ATTRIBUTE, null);
      return;
    }
    if (SITE === 'video') {
      // On YouTube the player itself says who made the video and how long it is.
      const details = parseVideoDetails(player()?.getPlayerResponse?.(), videoId);
      setAttribute(DETAILS_ATTRIBUTE, details ? JSON.stringify(details) : null);
      return;
    }

    const playlistId = readPlaylistId();
    const key = detailsKey(videoId, playlistId);
    ensureDetails(videoId, playlistId, key);

    // While the details for a new playlist load, the ones already known for this track keep showing.
    // A failed lookup is reported as "no artists known" so the content script stops waiting and
    // falls back to the media session instead of showing nothing.
    const known =
      cache.get(key) ??
      [...cache.values()].findLast((known) => known.videoId === videoId) ??
      (failedAt.has(key)
        ? { videoId, title: null, artists: [], albumId: null, albumName: null, playlistName: null, playlistId: null, durationSeconds: null, credit: null }
        : undefined);
    // The queue does not say a track is a live stream; the player does. Its start is asked separately.
    let details = known;
    if (details && isLiveStream(player()?.getPlayerResponse?.(), videoId)) {
      ensureLiveStart(videoId);
      details = withLive(details, liveStarts.get(videoId) ?? null);
    }
    setAttribute(DETAILS_ATTRIBUTE, details ? JSON.stringify(details) : null);
  } catch {
    // The player can be mid-initialisation; try again on the next poll.
  }
}

declare const __BUILD__: string;

setAttribute(PAGE_BUILD_ATTRIBUTE, __BUILD__);
setInterval(tick, POLL_MS);
