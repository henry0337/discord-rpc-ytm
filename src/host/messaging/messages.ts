import type { ExtensionToHost, Track, TrackButton, TrackKind } from '../../shared/protocol.ts';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const INVALID = Symbol('invalid');

// Absent or null means "no button"; anything else must be a labelled https link.
function parseButton(value: unknown): TrackButton | null | typeof INVALID {
  if (value === undefined || value === null) return null;
  if (!isRecord(value)) return INVALID;

  const { label, url } = value;
  if (typeof label !== 'string' || label === '') return INVALID;
  if (typeof url !== 'string' || !url.startsWith('https://')) return INVALID;
  return { label, url };
}

// Absent or null means "no link"; anything else must be an https link.
function parseLink(value: unknown): string | null | typeof INVALID {
  if (value === undefined || value === null) return null;
  return typeof value === 'string' && value.startsWith('https://') ? value : INVALID;
}

// Absent or null means "no text"; anything else must be a non-empty string.
function parseText(value: unknown): string | null | typeof INVALID {
  if (value === undefined || value === null) return null;
  return typeof value === 'string' && value !== '' ? value : INVALID;
}

// A missing timestamp means "no progress bar".
function parseTimestamp(value: unknown): number | null | typeof INVALID {
  if (value === undefined || value === null) return null;
  return typeof value === 'number' && Number.isFinite(value) ? value : INVALID;
}

function parseTrack(value: unknown): Track | null {
  if (!isRecord(value)) return null;
  const { title, artist, artworkUrl } = value;

  if (typeof title !== 'string' || typeof artist !== 'string') return null;
  if (artworkUrl !== null && typeof artworkUrl !== 'string') return null;
  if (value.paused !== undefined && typeof value.paused !== 'boolean') return null;
  if (value.live !== undefined && typeof value.live !== 'boolean') return null;
  // Absent means a song, which is all an older extension knows about.
  const kind: TrackKind | null =
    value.kind === undefined || value.kind === 'listening' ? 'listening' : value.kind === 'watching' ? 'watching' : null;
  if (kind === null) return null;
  const button = parseButton(value.button);
  const artistUrl = parseLink(value.artistUrl);
  const imageUrl = parseLink(value.imageUrl);
  const imageText = parseText(value.imageText);
  const playbackText = parseText(value.playbackText);
  const repositoryLabel = parseText(value.repositoryLabel);
  const startTimestampMs = parseTimestamp(value.startTimestampMs);
  const endTimestampMs = parseTimestamp(value.endTimestampMs);
  if (
    button === INVALID ||
    artistUrl === INVALID ||
    imageUrl === INVALID ||
    imageText === INVALID ||
    playbackText === INVALID ||
    repositoryLabel === INVALID ||
    startTimestampMs === INVALID ||
    endTimestampMs === INVALID
  ) {
    return null;
  }

  return {
    kind,
    live: value.live === true,
    title,
    artist,
    artistUrl,
    imageUrl,
    artworkUrl,
    imageText,
    playbackText,
    repositoryLabel,
    button,
    startTimestampMs,
    endTimestampMs,
    paused: value.paused === true,
  };
}

/** Validates a decoded native message; returns null for anything the host does not understand. */
export function parseExtensionMessage(value: unknown): ExtensionToHost | null {
  if (!isRecord(value)) return null;

  if (value.type === 'clear') return { type: 'clear' };
  if (value.type === 'reconnect') return { type: 'reconnect' };
  if (value.type === 'setTrack') {
    const track = parseTrack(value.track);
    return track ? { type: 'setTrack', track } : null;
  }
  return null;
}
