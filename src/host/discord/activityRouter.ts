import type { SetActivity } from '@xhayper/discord-rpc';
import type { TrackKind } from '../../shared/protocol.ts';
import type { ActivitySink } from './presenceController.ts';

/** One Discord application's connection, as far as the router needs it. */
export interface ActivityTarget {
  set(activity: SetActivity): Promise<void>;
  clear(): Promise<void>;
}

/**
 * Songs and videos belong to two Discord applications ("YouTube Music" and "YouTube"), each with
 * its own connection, because Discord words the activity after the application's name. Only one of
 * them may show something at a time, so when the kind changes the other one is cleared first.
 */
export class ActivityRouter implements ActivitySink {
  private shown: TrackKind | null = null;
  private readonly targets: Record<TrackKind, ActivityTarget>;
  private readonly log: (message: string) => void;

  constructor(targets: Record<TrackKind, ActivityTarget>, log: (message: string) => void) {
    this.targets = targets;
    this.log = log;
  }

  async set(activity: SetActivity, kind: TrackKind): Promise<void> {
    this.log(`Setting ${kind} activity: ${String(activity.details)} — ${String(activity.state)} [${describeClock(activity)}]`);
    if (this.shown !== kind) await this.targets[otherKind(kind)].clear().catch(() => {});
    await this.targets[kind].set(activity);
    this.shown = kind;
  }

  async clear(): Promise<void> {
    this.log('Clearing activity');
    this.shown = null;
    await Promise.allSettled([this.targets.listening.clear(), this.targets.watching.clear()]);
  }

  /** A connection was lost or restored: what each application shows is unknown from now on. */
  reset(): void {
    this.shown = null;
  }
}

function otherKind(kind: TrackKind): TrackKind {
  return kind === 'watching' ? 'listening' : 'watching';
}

/** What the timestamps of an activity make Discord show, for the log. */
function describeClock(activity: SetActivity): string {
  if (activity.startTimestamp === undefined) return 'no clock';
  return activity.endTimestamp === undefined ? 'elapsed clock' : 'progress bar';
}
