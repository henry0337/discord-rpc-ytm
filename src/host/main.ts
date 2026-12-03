import { appendFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { HostToExtension } from '../shared/protocol.ts';
import { DiscordConnection } from './discord/discordConnection.ts';
import { parseExtensionMessage } from './messaging/messages.ts';
import { encodeMessage, MessageDecoder } from './messaging/nativeMessaging.ts';
import { ActivityRouter } from './discord/activityRouter.ts';
import { PresenceController } from './discord/presenceController.ts';

declare const __VERSION__: string;
declare const __BUILD__: string;

// Discord words an activity after the name of the application that sets it, so songs ("Listening to
// YouTube Music") and videos ("Watching YouTube") each have an application of their own.
const MUSIC_CLIENT_ID = '1556022226644377782';
const VIDEO_CLIENT_ID = '1578108541473001522';
// Discord rate-limits activity updates; stay comfortably below the limit.
const MIN_UPDATE_INTERVAL_MS = 2000;

const LOG_FILE = path.join(tmpdir(), 'ytm-discord-rpc-host.log');

// stdout carries the native messaging protocol, so logs go to stderr and a file instead.
function log(message: string): void {
  const line = `${new Date().toISOString()} ${message}\n`;
  process.stderr.write(line);
  try {
    appendFileSync(LOG_FILE, line);
  } catch {
    // Logging must never take the host down.
  }
}

function send(message: HostToExtension): void {
  process.stdout.write(encodeMessage(message));
}

/** Runs as the native messaging host: speaks to the browser over stdio and to Discord over IPC. */
export function runHost(): void {
  try {
    writeFileSync(LOG_FILE, '');
  } catch {
    // See log().
  }
  log(`Host ${__VERSION__}+${__BUILD__} started (pid ${process.pid})`);

  let discordConnected = false;
  // Discord counts as connected only when both applications are, so that neither kind of activity
  // is ever sent into a connection that is not there yet.
  const onConnectionChange = (): void => {
    router.reset();
    const connected = music.isConnected && video.isConnected;
    controller.setConnected(connected);
    if (connected === discordConnected) return;
    discordConnected = connected;
    send({ type: 'discord', connected });
  };
  const music = new DiscordConnection({ clientId: MUSIC_CLIENT_ID, log, onConnectionChange });
  const video = new DiscordConnection({ clientId: VIDEO_CLIENT_ID, log, onConnectionChange });
  const router = new ActivityRouter({ listening: music, watching: video }, log);
  const controller = new PresenceController(router, {
    minIntervalMs: MIN_UPDATE_INTERVAL_MS,
    log,
  });

  const decoder = new MessageDecoder();
  process.stdin.on('data', (chunk: Buffer) => {
    let messages: unknown[];
    try {
      messages = decoder.push(chunk);
    } catch (error) {
      log(`Bad native message stream: ${String(error)}`);
      shutdown();
      return;
    }
    for (const raw of messages) {
      const message = parseExtensionMessage(raw);
      if (!message) {
        log(`Ignoring unrecognised message: ${JSON.stringify(raw)}`);
      } else if (message.type === 'setTrack') {
        controller.setTrack(message.track);
      } else if (message.type === 'reconnect') {
        void Promise.all([music.reconnect(), video.reconnect()]).then(([musicUp, videoUp]) => {
          // Report the outcome even when nothing changed, so the popup stops showing "reconnecting".
          discordConnected = musicUp && videoUp;
          send({ type: 'discord', connected: discordConnected });
        });
      } else {
        controller.setTrack(null);
      }
    }
  });

  // The browser closes stdin when the extension disconnects or the browser quits.
  process.stdin.on('end', shutdown);
  process.stdout.on('error', shutdown);
  process.on('unhandledRejection', (reason) => log(`Unhandled rejection: ${String(reason)}`));

  function shutdown(): void {
    log('Shutting down');
    void Promise.all([music.stop(), video.stop()]).finally(() => process.exit(0));
  }

  send({ type: 'hello', version: __VERSION__ });
  music.start();
  video.start();
}
