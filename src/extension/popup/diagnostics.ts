import type { Track } from '../../shared/protocol.ts';
import type { Status } from '../status.ts';

export interface DiagnosticsEnvironment {
  userAgent: string;
  browserLanguage: string;
}

/** What Discord's timestamps show for the track: a progress bar, a live "elapsed" clock, or nothing. */
function clockOf(track: Track): string {
  if (track.startTimestampMs === null) return 'no clock';
  return track.endTimestampMs === null ? 'elapsed clock' : 'progress bar';
}

const yesNo = (value: boolean): string => (value ? 'yes' : 'no');

/**
 * A plain-text snapshot a user can paste into a bug report. It says which links exist but does not
 * include the links, so it is safe to share.
 */
export function formatDiagnostics(status: Status, env: DiagnosticsEnvironment): string {
  const lines = [
    `Version: ${status.version}`,
    `Browser: ${env.userAgent}`,
    `Browser language: ${env.browserLanguage}`,
    `Native host: ${status.host}${status.hostError ? ` (${status.hostError})` : ''}`,
    `Discord: ${status.discordConnected ? 'connected' : 'not connected'}`,
    `YouTube / YouTube Music tabs: ${status.tabs}`,
    '',
    'Settings:',
    ...Object.entries(status.settings).map(([key, value]) => `  ${key}: ${String(value)}`),
    `Button language in use: ${status.buttonLanguage}`,
    '',
  ];

  const now = status.now;
  if (now) {
    lines.push(`Now playing: ${now.title} — ${now.artist} (${now.paused ? 'paused' : 'playing'}, ${now.kind}${now.live ? ', live' : ''}, ${clockOf(now)})`);
  } else {
    lines.push('Now playing: nothing');
  }
  lines.push(`Shown on Discord: ${yesNo(status.shown)}`);
  if (now) {
    lines.push(
      `Artist link: ${yesNo(now.artistUrl !== null)}`,
      `Artwork link: ${yesNo(now.imageUrl !== null)}`,
      `Play/watch button: ${yesNo(now.button !== null)}`,
    );
  }
  return lines.join('\n');
}
