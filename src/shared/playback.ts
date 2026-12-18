import type { Cinematic, PlaybackMode } from './model.js';
import {autoDialogueDuration, textNeedsCompletion} from './textAnimation.js';
import { shotCrossfadeDuration, shotExitDuration, visualExitDuration } from './cinematicAudio.js';
/** Resolve a selected plan against the current order. Omitted/stale IDs fall back to the first plan. */
export function playbackStartIndex(doc: Pick<Cinematic, 'shots'>, shotId?: string): number {
  return shotId === undefined ? 0 : Math.max(0, doc.shots.findIndex(shot => shot.id === shotId));
}
export interface Playback { mode?: PlaybackMode; suppressEntryFade?: boolean; clock?: number; bubbleOpenedAt?: Record<string, number>; textCompletedAt?: number; exitElapsed?: number; exitDuration?: number; shotIndex: number; elapsed: number; dialogueIndex: number; dialogueElapsed: number; paused: boolean; finished: boolean }
export const playbackModeOf = (state: Pick<Playback, 'mode'>): PlaybackMode => state.mode === 'manual' ? 'manual' : 'auto';
export const beginPlayback = (shotIndex = 0, mode: PlaybackMode = 'auto'): Playback => ({ mode, shotIndex, elapsed: 0, dialogueIndex: 0, dialogueElapsed: 0, paused: false, finished: false });
const EPS = 1e-9;
function finishShot(doc: Cinematic, state: Playback): Playback {
  if (state.shotIndex + 1 >= doc.shots.length) return { ...state, finished: true };
  const next: Playback = { ...beginPlayback(state.shotIndex + 1, playbackModeOf(state)), clock: state.clock ?? 0 };
  if (shotCrossfadeDuration(doc, state.shotIndex) > 0) next.suppressEntryFade = true;
  return next;
}
function rememberBubble(doc: Cinematic, state: Playback): Playback {
  const shot = doc.shots[state.shotIndex], bubble = shot?.bubbles[state.dialogueIndex];
  if (bubble && state.elapsed + EPS >= shot.dialogueStart && state.bubbleOpenedAt?.[bubble.id] === undefined)
    return { ...state, bubbleOpenedAt: { ...state.bubbleOpenedAt, [bubble.id]: state.elapsed - state.dialogueElapsed } };
  return state;
}
type ShotEnd = (state: Playback) => void;

function settle(doc: Cinematic, state: Playback, onShotEnd?: ShotEnd): Playback {
  const shot = doc.shots[state.shotIndex];
  if (!shot) return { ...state, finished: true };
  if (state.exitElapsed !== undefined) {
    if (state.exitElapsed + EPS < (state.exitDuration ?? shotExitDuration(doc, state.shotIndex))) return state;
  } else {
    if (state.elapsed + EPS < shot.duration || state.dialogueIndex < shot.bubbles.length) return state;
    const exitDuration = shotExitDuration(doc, state.shotIndex, state);
    if (exitDuration > 0) return { ...state, exitElapsed: 0, exitDuration };
  }
  onShotEnd?.(state);
  return finishShot(doc, state);
}

export function setPlaybackMode(doc: Cinematic, state: Playback, mode: PlaybackMode): Playback {
  if (playbackModeOf(state) === mode) return state;
  let next: Playback = { ...state, mode };
  if (mode === 'auto' && !next.paused && !next.finished && next.exitElapsed === undefined) {
    const shot = doc.shots[next.shotIndex];
    const bubble = shot?.bubbles[next.dialogueIndex];
    if (shot && bubble && next.elapsed + EPS >= shot.dialogueStart && next.dialogueElapsed + EPS >= autoDialogueDuration(bubble, next.textCompletedAt)) {
      next = { ...next, dialogueIndex: next.dialogueIndex + 1, dialogueElapsed: 0 };
      delete next.textCompletedAt;
    }
    next = rememberBubble(doc, settle(doc, next));
  }
  return next;
}
/** Consume real elapsed time, including boundaries. Never discard slow frames or auto-dialogue overflow. */
export function tickPlayback(doc: Cinematic, state: Playback, delta: number): Playback {
  if (state.paused || state.finished || !Number.isFinite(delta) || delta <= 0) return state;
  return runPlayback(doc, state, delta);
}

function runPlayback(doc: Cinematic, state: Playback, delta: number, onShotEnd?: ShotEnd): Playback {
  const auto = playbackModeOf(state) === 'auto';
  let next: Playback = { ...rememberBubble(doc, state), mode: playbackModeOf(state) }, remaining = delta;
  // Bound events, not elapsed seconds. The document has at most 50,000 dialogues.
  for (let guard = 0; guard < 52000 && remaining > EPS && !next.finished; guard++) {
    const shot = doc.shots[next.shotIndex];
    if (!shot) return { ...next, finished: true };
    if (next.exitElapsed !== undefined) {
      const step = Math.min(remaining, Math.max(0, (next.exitDuration ?? shotExitDuration(doc, next.shotIndex)) - next.exitElapsed));
      next.elapsed += step; next.exitElapsed += step; remaining -= step;
      next.clock = (next.clock ?? 0) + step;
      const settled = settle(doc, next, onShotEnd);
      if (settled === next && step < EPS) break;
      next = settled;
      continue;
    }
    const bubble = shot.bubbles[next.dialogueIndex];
    let step = remaining;
    if (bubble && next.elapsed < shot.dialogueStart - EPS) step = Math.min(step, shot.dialogueStart - next.elapsed);
    else if (bubble && auto) step = Math.min(step, Math.max(0, autoDialogueDuration(bubble, next.textCompletedAt) - next.dialogueElapsed));
    if (!bubble) step = Math.min(step, Math.max(0, shot.duration - next.elapsed));
    const activeBefore = next.elapsed + EPS >= shot.dialogueStart;
    next.elapsed += step;
    next.clock = (next.clock ?? 0) + step;
    if (bubble && activeBefore) next.dialogueElapsed += step;
    next = rememberBubble(doc, next);
    remaining -= step;
    let event = false;
    if (bubble && auto && next.elapsed + EPS >= shot.dialogueStart && next.dialogueElapsed + EPS >= autoDialogueDuration(bubble, next.textCompletedAt)) {
      next.dialogueIndex++; next.dialogueElapsed = 0; delete next.textCompletedAt; event = true;
    }
    const settled = settle(doc, next, onShotEnd);
    if (settled !== next) event = true;
    next = rememberBubble(doc, settled);
    if (step < EPS && !event) break;
  }
  return next;
}
/** Seconds. Only the part of an audio fade beyond the visual fade extends the shot. */
export interface PlaybackDuration {
  minimum: number;
  automatic: number;
  dialogueOverrun: number;
  visualExit: number;
  audioExtension: number;
}

export function sumDurations(values: PlaybackDuration[]): PlaybackDuration {
  const total = { minimum: 0, automatic: 0, dialogueOverrun: 0, visualExit: 0, audioExtension: 0 };
  for (const value of values) {
    total.minimum += value.minimum;
    total.automatic += value.automatic;
    total.dialogueOverrun += value.dialogueOverrun;
    total.visualExit += value.visualExit;
    total.audioExtension += value.audioExtension;
  }
  return total;
}

/** Traverse the player's own event boundaries, without rendering, loading or sampling frames. */
export function measureCinematic(doc: Cinematic) {
  const shots: PlaybackDuration[] = [];
  runPlayback(doc, beginPlayback(), Infinity, state => {
    const minimum = doc.shots[state.shotIndex].duration;
    const visualExit = visualExitDuration(doc, state.shotIndex);
    const exit = state.exitDuration ?? 0;
    shots.push({
      minimum,
      automatic: state.elapsed,
      dialogueOverrun: Math.max(0, state.elapsed - exit - minimum),
      visualExit,
      audioExtension: Math.max(0, exit - visualExit),
    });
  });
  return { shots, total: sumDurations(shots) };
}

/** Close the active dialogue bubble in manual mode only, ignoring input during text animation or autoplay. */
export function advanceDialogue(doc: Cinematic, state: Playback): Playback {
  const shot = doc.shots[state.shotIndex];
  if (playbackModeOf(state) !== 'manual' || state.paused || state.finished || !shot || state.exitElapsed !== undefined) return state;
  state = rememberBubble(doc, state);
  if (state.dialogueIndex >= shot.bubbles.length) return state;
  if (state.elapsed + EPS < shot.dialogueStart) return state;
  const bubble = shot.bubbles[state.dialogueIndex];
  if (textNeedsCompletion(bubble, state.dialogueElapsed, state.textCompletedAt)) return state;
  const next = { ...state, mode: 'manual' as const, dialogueIndex: state.dialogueIndex + 1, dialogueElapsed: 0 };
  delete next.textCompletedAt;
  return rememberBubble(doc, settle(doc, next));
}
