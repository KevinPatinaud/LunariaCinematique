import assert from "node:assert/strict";
import test from "node:test";
import { newCinematic, newShot, newBubble, type Cinematic } from "../src/shared/model.js";
import { beginPlayback, measureCinematic, tickPlayback } from "../src/shared/playback.js";
import { newTextAnimation } from "../src/shared/textAnimation.js";

function fixture() {
  const film = newCinematic();
  const shot = film.shots[0];
  shot.duration = 1;
  shot.dialogueStart = 0;
  const bubble = newBubble();
  bubble.advance = { mode: "auto", seconds: 3.5 };
  shot.bubbles.push(bubble);
  return { film, shot, bubble };
}

function checkReader(film: Cinematic) {
  const before = structuredClone(film);
  const measured = measureCinematic(film);
  assert.equal(measured.shots.length, film.shots.length);
  for (const delta of [1 / 1000, 1 / 60, 1 / 30, 8.29]) {
    let state = beginPlayback();
    while (!state.finished && (state.clock ?? 0) < 120)
      state = tickPlayback(film, state, delta);
    assert.ok(state.finished);
    assert.ok(Math.abs(state.clock! - measured.total.automatic) < 1e-7);
  }
  assert.deepEqual(film, before);
  return measured;
}

test("A dialogue can outlast the minimum, and editing its duration updates the estimate", () => {
  const { film, shot, bubble } = fixture();
  assert.deepEqual(checkReader(film).total, {
    minimum: 1, automatic: 3.5, dialogueOverrun: 2.5, visualExit: 0, audioExtension: 0,
  });
  shot.duration = 2;
  assert.equal(measureCinematic(film).total.automatic, 3.5);
  bubble.advance.seconds = 1;
  assert.equal(checkReader(film).total.automatic, 2);
  shot.bubbles = [];
  assert.equal(checkReader(film).total.dialogueOverrun, 0);
});

test("Successive bubbles, entry and text reveals delay the start of overlapping fades", () => {
  const { film, shot, bubble } = fixture();
  shot.dialogueStart = 0.5;
  bubble.textAnimation = { ...newTextAnimation("fade", "none"), duration: 1.5 };
  const last = newBubble();
  last.advance = { mode: "click", seconds: 2 };
  last.bubbleEntry = { preset: "pop", duration: 1 };
  shot.bubbles.push(last);
  shot.exitTransition = { type: "crossfade", duration: 1 };
  film.shots.push({ ...newShot(), duration: 2 });
  shot.sounds = [{
    id: "cue", asset: "library://audio/song.wav", volume: 1, loop: false,
    fadeIn: 0, fadeOut: 2, delay: 0, duration: 4, event: "bubble_open", targetId: last.id,
  }];
  const a = checkReader(film);
  assert.equal(a.shots[0].automatic, 10.5);
  assert.equal(a.shots[0].dialogueOverrun, 7.5);
  assert.equal(a.total.visualExit, 1);
  assert.equal(a.total.audioExtension, 1);
  assert.equal(a.total.automatic, 12.5);
  shot.sounds[0].duration = 1;
  assert.equal(checkReader(film).total.automatic, 11.5);
  film.shots.reverse();
  assert.equal(checkReader(film).total.automatic, 10.5);
});

test("An entry fade uses the minimum, an exit fade adds time and manual playback waits", () => {
  const { film, shot } = fixture();
  shot.transition = { type: "fade", duration: 1 };
  shot.exitTransition = { type: "fade", duration: 0.75 };
  assert.equal(checkReader(film).total.automatic, 4.25);
  assert.equal(tickPlayback(film, beginPlayback(0, "manual"), 20).finished, false);
});
