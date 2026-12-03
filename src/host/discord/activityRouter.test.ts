import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ActivityRouter, type ActivityTarget } from './activityRouter.ts';

function setup() {
  const calls: string[] = [];
  const target = (name: string, failClear = false): ActivityTarget => ({
    async set(activity) {
      calls.push(`${name}.set:${String(activity.details)}`);
    },
    async clear() {
      calls.push(`${name}.clear`);
      if (failClear) throw new Error('not connected');
    },
  });
  const router = new ActivityRouter({ listening: target('music'), watching: target('video', true) }, () => {});
  return { calls, router };
}

test('a song goes to the music application, a video to the video application', async () => {
  const { calls, router } = setup();

  await router.set({ details: 'Song' }, 'listening');
  await router.set({ details: 'Song 2' }, 'listening');
  await router.set({ details: 'Video' }, 'watching');

  assert.deepEqual(calls, [
    'video.clear', // first activity: the other application may still show an old one
    'music.set:Song',
    'music.set:Song 2', // same kind again: nothing to clear
    'music.clear',
    'video.set:Video',
  ]);
});

test('switching kind clears the other application even when that clearing fails', async () => {
  const { calls, router } = setup();

  await router.set({ details: 'Song' }, 'listening');
  await router.set({ details: 'Video' }, 'watching');
  await router.set({ details: 'Song' }, 'listening'); // the video application's clear rejects

  assert.equal(calls.at(-1), 'music.set:Song');
  assert.ok(calls.includes('video.clear'));
});

test('clear empties both applications, and a reset makes the next set clear the other one again', async () => {
  const { calls, router } = setup();

  await router.set({ details: 'Song' }, 'listening');
  calls.length = 0;

  await router.clear();
  assert.deepEqual([...calls].sort(), ['music.clear', 'video.clear']);

  calls.length = 0;
  await router.set({ details: 'Song' }, 'listening');
  router.reset();
  await router.set({ details: 'Song' }, 'listening');
  assert.deepEqual(calls, ['video.clear', 'music.set:Song', 'video.clear', 'music.set:Song']);
});
