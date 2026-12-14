import test from 'node:test';
import assert from 'node:assert/strict';
import { newCinematic, newShot, newBubble } from '../src/shared/model.js';
import { playbackStartIndex, beginPlayback, tickPlayback, advanceDialogue, setPlaybackMode } from '../src/shared/playback.js';

function fixture() {
  const doc = newCinematic();
  doc.shots = Array.from({ length: 4 }, (_, index) => {
    const shot = newShot(); shot.name = `Plan ${index + 1}`; shot.duration = 2;
    shot.dialogueStart = 0; shot.transition = { type: 'cut', duration: 0 };
    return shot;
  });
  return doc;
}

test('Tout lire resolves the first plan despite another selected plan', () => {
  const doc = fixture();
  assert.equal(playbackStartIndex(doc), 0);
});
test('selected plan resolves to its current index', () => {
  const doc = fixture();
  assert.equal(playbackStartIndex(doc, doc.shots[2].id), 2);
});
test('the last plan can be selected as a starting point', () => {
  const doc = fixture();
  assert.equal(playbackStartIndex(doc, doc.shots[3].id), 3);
});
test('reordering preserves the target by ID, not by a cached number', () => {
  const doc = fixture(), id = doc.shots[2].id;
  const [moved] = doc.shots.splice(2, 1); doc.shots.unshift(moved);
  assert.equal(playbackStartIndex(doc, id), 0);
});
test('inserting a plan before selection updates the starting index', () => {
  const doc = fixture(), id = doc.shots[2].id;
  doc.shots.unshift(newShot());
  assert.equal(playbackStartIndex(doc, id), 3);
});
test('removing the previously selected plan never returns a negative index', () => {
  const doc = fixture(), [removed] = doc.shots.splice(2, 1);
  assert.equal(playbackStartIndex(doc, removed.id), 0);
});
test('resolving the selected plan does not mutate the document', () => {
  const doc = fixture(), before = JSON.stringify(doc);
  playbackStartIndex(doc, doc.shots[2].id);
  assert.equal(JSON.stringify(doc), before);
});
test('a single-plan cinematic starts normally', () => {
  const doc = newCinematic();
  assert.equal(playbackStartIndex(doc, doc.shots[0].id), 0);
});
test('selected preview starts at time zero and its first dialogue in autoplay by default', () => {
  const doc = fixture();
  assert.deepEqual(beginPlayback(playbackStartIndex(doc, doc.shots[2].id)), {
    mode: 'auto', shotIndex: 2, elapsed: 0, dialogueIndex: 0, dialogueElapsed: 0, paused: false, finished: false
  });
});
test('dialogues in earlier plans are skipped when starting from a later plan', () => {
  const doc = fixture();
  doc.shots[0].bubbles = [newBubble()];
  doc.shots[0].duration = 300;
  const current = tickPlayback(doc, beginPlayback(playbackStartIndex(doc, doc.shots[2].id), 'manual'), 2.5);
  assert.equal(current.shotIndex, 3);
  assert.equal(current.elapsed, .5);
});
test('selected preview continues through later plans, then finishes without looping', () => {
  const doc = fixture();
  const current = tickPlayback(doc, beginPlayback(playbackStartIndex(doc, doc.shots[2].id)), 5);
  assert.equal(current.shotIndex, 3);
  assert.equal(current.finished, true);
});
test('autoplay ignores clicks and closes bubbles automatically after their duration', () => {
  const doc = fixture();
  const bubble = newBubble();
  bubble.advance = { mode: 'click', seconds: 2 };
  doc.shots[2].bubbles = [bubble];
  let current = tickPlayback(doc, beginPlayback(2, 'auto'), 0.5);
  assert.equal(advanceDialogue(doc, current), current);
  assert.equal(current.shotIndex, 2);
  current = tickPlayback(doc, current, 1.5);
  assert.equal(current.shotIndex, 3);
});
test('manual mode holds dialogues until clicked, then chains shots automatically', () => {
  const doc = fixture();
  const bubble = newBubble();
  bubble.advance = { mode: 'auto', seconds: 0.5 };
  doc.shots[2].bubbles = [bubble];
  let current = tickPlayback(doc, beginPlayback(2, 'manual'), 3);
  assert.equal(current.shotIndex, 2);
  assert.equal(current.dialogueIndex, 0);
  current = advanceDialogue(doc, current);
  assert.equal(current.shotIndex, 3);
  current = tickPlayback(doc, current, 2);
  assert.equal(current.finished, true);
});
test('switching from manual to autoplay settles an already-elapsed bubble immediately', () => {
  const doc = fixture();
  const bubble = newBubble();
  bubble.advance = { mode: 'auto', seconds: 1 };
  doc.shots[0].bubbles = [bubble];
  let current = tickPlayback(doc, beginPlayback(0, 'manual'), 3);
  assert.equal(current.shotIndex, 0);
  current = setPlaybackMode(doc, current, 'auto');
  assert.equal(current.shotIndex, 1);
});
test('replaying a selected preview resets to its origin, not the last visited plan', () => {
  const doc = fixture(), origin = doc.shots[2].id;
  const end = tickPlayback(doc, beginPlayback(playbackStartIndex(doc, origin)), 5);
  assert.equal(end.finished, true);
  assert.equal(beginPlayback(playbackStartIndex(doc, origin)).shotIndex, 2);
});

test('exit fade holds the current plan until black before advancing', () => {
  const doc = fixture();
  doc.shots[0].exitTransition = { type: 'fade', duration: .5 };
  let current = tickPlayback(doc, beginPlayback(), 2.25);
  assert.equal(current.shotIndex, 0);
  assert.equal(current.exitElapsed, .25);
  current = tickPlayback(doc, current, .5);
  assert.equal(current.shotIndex, 1);
  assert.equal(current.elapsed, .25);
});

test('exit fade starts after a late manual dialogue closes', () => {
  const doc = fixture(), shot = doc.shots[0];
  shot.duration = 1;
  shot.exitTransition = { type: 'fade', duration: .4 };
  shot.bubbles = [newBubble()];
  let current = tickPlayback(doc, beginPlayback(0, 'manual'), 2);
  assert.equal(current.exitElapsed, undefined);
  current = advanceDialogue(doc, current);
  assert.equal(current.shotIndex, 0);
  assert.equal(current.exitElapsed, 0);
  current = tickPlayback(doc, current, .4);
  assert.equal(current.shotIndex, 1);
});

test('crossfade starts automatically after shot duration and replaces the next entry fade only during continuous playback', () => {
  const doc = fixture();
  doc.shots[0].exitTransition = { type: 'crossfade', duration: .5 };
  doc.shots[1].transition = { type: 'fade', duration: .6 };
  const blending = tickPlayback(doc, beginPlayback(0, 'auto'), 2.25);
  assert.equal(blending.shotIndex, 0);
  assert.equal(blending.exitElapsed, .25);
  const paused = { ...blending, paused: true };
  assert.equal(tickPlayback(doc, paused, 2), paused);
  const next = tickPlayback(doc, blending, .5);
  assert.equal(next.shotIndex, 1);
  assert.equal(next.elapsed, .25);
  assert.equal(next.suppressEntryFade, true);
  assert.equal(beginPlayback(1).suppressEntryFade, undefined);
});

test('a crossfade on the last plan adds no visual delay', () => {
  const doc = fixture();
  doc.shots[3].exitTransition = { type: 'crossfade', duration: .5 };
  assert.equal(tickPlayback(doc, beginPlayback(3), 2).finished, true);
});
