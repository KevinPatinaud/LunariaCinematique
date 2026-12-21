import test from "node:test";
import assert from "node:assert/strict";
import { newActor, newBubble, newCinematic, newShot, type Asset } from "../src/shared/model.js";
import { searchFilm, shotCaption } from "../src/shared/storyboard.js";
import { createTemplate } from "../src/shared/studio.js";

const asset: Asset = { name: "Églantine", ref: "library://a.png", path: "a.png", folder: "",
  kind: "character", bytes: 42, modified: 0, url: "", thumbnail: "" };

test("the caption uses the first non-empty line or the cast and preserves custom titles", () => {
  const shot = newShot();
  assert.equal(shotCaption(shot), "Plan vide");
  shot.background.asset = asset.ref;
  assert.equal(shotCaption(shot), "Décor seul");
  shot.actors = [newActor(asset, 1)];
  assert.equal(shotCaption(shot), "Églantine");
  shot.name = "Nouveau plan — suite — suite";
  shot.bubbles = [{ ...newBubble(), text: " " }, { ...newBubble(), text: "Une\n  réplique." }];
  assert.equal(shotCaption(shot), "Une réplique.");
  assert.equal(createTemplate(shot, "continue").name, "Nouveau plan — suite");
  assert.equal(shot.name, "Nouveau plan — suite — suite");
  shot.name = "Les retrouvailles";
  assert.equal(shotCaption(shot), "Les retrouvailles");
});

test("dialogue results have stable ids, follow the current order and respect explicit speakers", () => {
  const film = newCinematic();
  const shot = film.shots[0], actor = newActor(asset, 1);
  shot.actors = [actor];
  shot.bubbles = [
    { ...newBubble(), text: "Où est l’eau ?" },
    { ...newBubble(actor.id), text: "L’eau\n est là." },
  ];
  film.shots.unshift(newShot());
  const before = JSON.stringify(film);
  const hits = searchFilm(film, " l'EAU ")!;
  assert.deepEqual(hits.map(hit => [hit.shotNumber, hit.bubbleNumber, hit.speaker]),
    [[2, 1, undefined], [2, 2, "Églantine"]]);
  assert.equal(searchFilm(film, "EAU est")![0].bubbleId, shot.bubbles[1].id);
  assert.equal(searchFilm(film, "eglantine")!.length, 1);
  assert.equal(searchFilm(film, "absent"), undefined);
  assert.deepEqual(searchFilm(film, film.id), []);
  assert.equal(JSON.stringify(film), before);
  film.shots.reverse();
  assert.equal(searchFilm(film, "eglantine")![0].shotNumber, 1);
});
