import { LANGUAGES } from '../../shared/i18n.ts';
import { activityButtons, headerLine, playbackIconUrl } from '../../shared/display.ts';
import type { Track, TrackButton } from '../../shared/protocol.ts';
import { AUTO_LANGUAGE } from '../../shared/settings.ts';
import type { Status } from '../status.ts';

// Everything the popup decides about what to show lives here, as plain data, so it can be tested
// without a browser. popup.ts only turns this into DOM.

/** `busy`: something is in progress. */
export type Tone = 'ok' | 'warn' | 'bad' | 'off' | 'busy';

export interface Pill {
  tone: Tone;
  text: string;
}

export interface Banner {
  tone: 'bad' | 'warn';
  title: string;
  body: string;
  /** A command the user can copy to fix the problem. */
  command: string | null;
  /** Technical detail, such as the browser's error message. */
  detail: string | null;
  /** Offers a "Reconnect to Discord" button; `busy` while the attempt is under way. */
  reconnect: 'idle' | 'busy' | null;
}

/** The "On Discord (Preview)" card, drawn like the activity other people see. */
export interface Card {
  header: string;
  title: string;
  artist: string;
  artistUrl: string | null;
  artworkUrl: string | null;
  /** Hover text of the artwork. */
  imageText: string | null;
  /** The small icon at the corner of the artwork, with its hover text. */
  playbackIcon: string;
  playbackText: string | null;
  /** Every button Discord shows on the activity. */
  buttons: TrackButton[];
  progress: boolean;
  /** A live stream: shows how long it has been live instead of a progress bar. */
  live: boolean;
  paused: boolean;
  /** Dimmed when Discord is not showing it right now. */
  dim: boolean;
}

export interface PopupModel {
  health: { host: Pill; discord: Pill };
  banner: Banner | null;
  /** Null: nothing is playing. */
  card: Card | null;
  note: string;
  languageNote: string;
}

const INSTALL_COMMAND = 'pnpm run install-host';
const NOT_SHOWING_LINE = 'Not showing on Discord right now';

function hostPill(status: Status): Pill {
  if (status.host === 'connected') return { tone: 'ok', text: 'Connected' };
  if (status.host === 'unavailable') return { tone: 'bad', text: 'Not found' };
  return { tone: 'off', text: 'Starts with music' };
}

function discordPill(status: Status): Pill {
  if (status.host !== 'connected') return { tone: 'off', text: 'Unknown' };
  if (status.discordConnected) return { tone: 'ok', text: 'Connected' };
  return status.reconnecting ? { tone: 'busy', text: 'Reconnecting…' } : { tone: 'warn', text: 'Disconnected' };
}

function bannerFor(status: Status): Banner | null {
  if (status.host === 'unavailable') {
    return {
      tone: 'bad',
      title: 'Helper not found.',
      body: 'The extension needs it to reach Discord.',
      command: INSTALL_COMMAND,
      detail: status.hostError,
      reconnect: null,
    };
  }
  if (status.host === 'connected' && !status.discordConnected) {
    return {
      tone: 'warn',
      title: "Can't reach Discord.",
      body: status.reconnecting
        ? 'Trying again. This usually takes a few seconds.'
        : 'Your status is hidden for now. Make sure Discord is open, then try again.',
      command: null,
      detail: null,
      reconnect: status.reconnecting ? 'busy' : 'idle',
    };
  }
  return null;
}

/** Whether Discord is showing the activity right now: it must be switched on and Discord reachable. */
function isOnDiscord(status: Status): boolean {
  return status.shown && !(status.host === 'connected' && !status.discordConnected);
}

function cardFor(now: Track, onDiscord: boolean): Card {
  return {
    header: onDiscord ? headerLine(now.kind) : NOT_SHOWING_LINE,
    title: now.title,
    artist: now.artist,
    artistUrl: now.artistUrl,
    artworkUrl: now.artworkUrl,
    imageText: now.imageText,
    playbackIcon: playbackIconUrl(now.paused, now.live),
    playbackText: now.playbackText,
    buttons: activityButtons(now.button, now.repositoryLabel),
    progress: !now.live && now.startTimestampMs !== null && now.endTimestampMs !== null,
    live: now.live,
    paused: now.paused,
    dim: !onDiscord,
  };
}

function noteFor(status: Status): string {
  if (!status.settings.enabled) return 'Off. Nothing is shown on Discord.';
  if (!isOnDiscord(status)) return ''; // The banner already explains why.
  return 'This is what others see. Discord does not show you your own buttons.';
}

function languageNoteFor(status: Status): string {
  if (status.settings.language !== AUTO_LANGUAGE) return 'Chosen by you';
  const name = LANGUAGES.find((language) => language.code === status.buttonLanguage)?.name;
  return `Follows your browser (${name ?? status.buttonLanguage})`;
}

export function buildPopupModel(status: Status): PopupModel {
  return {
    health: { host: hostPill(status), discord: discordPill(status) },
    banner: bannerFor(status),
    card: status.now ? cardFor(status.now, isOnDiscord(status)) : null,
    note: status.now ? noteFor(status) : '',
    languageNote: languageNoteFor(status),
  };
}

function formatTime(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const ss = String(seconds).padStart(2, '0');
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${ss}` : `${minutes}:${ss}`;
}

export interface Progress {
  elapsed: string;
  total: string;
  /** How much of the track has played, from 0 to 1. */
  fraction: number;
}

/** Playback progress at `nowMs`, derived from the timestamps the Discord activity uses. */
export function progressOf(track: Track, nowMs: number): Progress | null {
  if (track.startTimestampMs === null || track.endTimestampMs === null) return null;

  const totalMs = track.endTimestampMs - track.startTimestampMs;
  const elapsedMs = Math.min(Math.max(nowMs - track.startTimestampMs, 0), totalMs);
  return {
    elapsed: formatTime(Math.floor(elapsedMs / 1000)),
    total: formatTime(Math.floor(totalMs / 1000)),
    fraction: totalMs > 0 ? elapsedMs / totalMs : 0,
  };
}

/** For a live stream, how long it has been live at `nowMs`, worded like the clock Discord shows. */
export function liveElapsedOf(track: Track, nowMs: number): string | null {
  if (!track.live || track.startTimestampMs === null) return null;
  return formatTime(Math.max(0, Math.floor((nowMs - track.startTimestampMs) / 1000)));
}
