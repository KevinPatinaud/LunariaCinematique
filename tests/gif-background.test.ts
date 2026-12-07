import assert from 'node:assert/strict';
import test from 'node:test';
import { newActor, newCinematic, newShot } from '../src/shared/model.js';
import { parseCinematic } from '../src/shared/schema.js';
import { gifFrameAt, readGifTiming } from '../src/shared/gif.js';
import { SAMPLE_GIF } from './fixtures/gif.js';

test('GIF metadata preserves unequal durations and repetition, with bounded reads', () => {
  const timing = readGifTiming(SAMPLE_GIF);
  assert.deepEqual(timing, { width: 16, height: 9, ends: [700, 1100], repetitions: Infinity });
  assert.equal(gifFrameAt(timing, 0), 0);
  assert.equal(gifFrameAt(timing, 0.7), 1);
  assert.equal(gifFrameAt(timing, 1.1), 0);
  assert.equal(gifFrameAt({ ...timing, repetitions: 1 }, 5), 1);
  assert.throws(() => readGifTiming(SAMPLE_GIF.subarray(0, -4)), /GIF/);
});

test('GIF references are allowed for a backdrop and rejected on an actor', () => {
  const ref = 'library://slide.GIF';
  const film = newCinematic();
  film.shots = [newShot(ref)];
  assert.equal(parseCinematic(film).shots[0].background.asset, ref);
  film.shots[0].actors.push(newActor({
    ref, path: 'slide.GIF', name: 'Slide', folder: '', kind: 'environment',
    bytes: 42, modified: 0, url: '', thumbnail: '',
  }, 1));
  assert.throws(() => parseCinematic(film), /source graphique/);
});
