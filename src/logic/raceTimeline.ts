import { FINISH_TIMES } from './race';

/** Real seconds since `race.started_at` → what the TV shows. Depends only on time, so a reload resumes in place. */
/** 5 s: the TV builds the race scene during the countdown, so a slow computer is ready before the horses run. */
export const COUNTDOWN = 5;
export const REPLAY_SPEED = 0.25;
const AFTER_LINE = 0.6;
const PHOTO = 1.2;
const REPLAY_FROM = 2.5; // seconds before the line
const REPLAY_TO = 0.4; // seconds after the line

export type Stage = 'countdown' | 'live' | 'photo' | 'replay' | 'done';
export interface ClockState { stage: Stage; t: number; countdown: number }

export function raceClock(elapsed: number): ClockState {
  const F = FINISH_TIMES[0];
  if (elapsed < COUNTDOWN) return { stage: 'countdown', t: 0, countdown: Math.max(1, Math.ceil(COUNTDOWN - elapsed)) };
  let x = elapsed - COUNTDOWN;
  if (x < F + AFTER_LINE) return { stage: 'live', t: x, countdown: 0 };
  x -= F + AFTER_LINE;
  if (x < PHOTO) return { stage: 'photo', t: F, countdown: 0 };
  x -= PHOTO;
  const replayLen = (REPLAY_FROM + REPLAY_TO) / REPLAY_SPEED;
  if (x < replayLen) return { stage: 'replay', t: F - REPLAY_FROM + x * REPLAY_SPEED, countdown: 0 };
  return { stage: 'done', t: F + 0.8, countdown: 0 };
}

/** Real seconds from the start until the winner card shows. */
export const RACE_SHOW_SECONDS = COUNTDOWN + FINISH_TIMES[0] + AFTER_LINE + PHOTO + (REPLAY_FROM + REPLAY_TO) / REPLAY_SPEED;
