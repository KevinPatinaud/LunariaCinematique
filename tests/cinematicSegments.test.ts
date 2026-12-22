import test from "node:test";
import assert from "node:assert/strict";
import { seedProject } from "./fixtures/seed40.js";
import { newCinematic, newShot } from "../src/shared/model.js";
import { advanceCampaign, moveCampaignStep } from "../src/shared/game/campaign.js";
import { applyCut, cardChoices, cutMarkers, filmPlacements, segmentOrderError, segmentRange } from "../src/shared/game/cinematicSegments.js";
import { gameIssues, parseGameProject } from "../src/shared/game/validation.js";
import { compilePublishedCampaign } from "../src/shared/game/publishCompiler.js";
import { stepTitle } from "../src/shared/game/levelManagement.js";
import { fixturePresentation } from "./presentation-fixture.js";

function fixture() {
  const p = fixturePresentation(seedProject(), "library://pixel.png");
  p.levels = p.levels.slice(0, 1);
  const doc = newCinematic();
  doc.shots = Array.from({length: 4}, () => newShot("library://pixel.png"));
  p.cinematics = [doc];
  const film = {id: "film_test", title: doc.title, file: "film.json", documentId: doc.id};
  const first = {id: "intro", kind: "cinematic" as const, cinematicId: film.id, skippable: false};
  p.campaign = {cinematics: [film], steps: [first, {...first, id: "again"},
    {id: "stage", kind: "level", levelId: p.levels[0].id}]};
  return {p, doc, steps: p.campaign.steps, cut: {stepId: "again", after: doc.shots[1].id, plantId: "hazel"}};
}

test("a specific placement is split, moved and reunited without touching the film or other cards", () => {
  const {p, doc, steps, cut} = fixture();
  const original = structuredClone(doc);
  applyCut(p, doc.id, cut);
  assert.equal(steps.length, 5);
  assert.equal(filmPlacements(p, doc.id).length, 2);
  assert.match(stepTitle(p, steps[2]), /Noisetier/);
  assert.equal(cutMarkers(p, doc)[0].label, "Noisetier");
  const [whole, first, , last] = steps;
  assert.ok(whole.kind === "cinematic" && first.kind === "cinematic" && last.kind === "cinematic");
  assert.deepEqual(segmentRange(steps, whole, doc), [0,4]);
  assert.deepEqual(segmentRange(steps, first, doc), [0,2]);
  assert.deepEqual(segmentRange(steps, last, doc), [2,4]);
  assert.equal(last.skippable, false);
  assert.equal(last.continuationOf, first.id);
  assert.equal(advanceCampaign(steps, 2, steps[2].id, "skip"), 2);
  assert.equal(advanceCampaign(steps, 2, steps[2].id, "finished"), 3);
  assert.equal(advanceCampaign(steps, 2, steps[2].id, "finished", true), 2);
  const compiled = compilePublishedCampaign(p);
  assert.equal(compiled.movies.length, 1);
  assert.equal(compiled.movies[0].doc.shots.length, 4);
  assert.deepEqual(compiled.project.campaign?.steps, steps);
  applyCut(p, doc.id, {...cut, after: doc.shots[2].id});
  assert.deepEqual(segmentRange(steps, last, doc), [3,4]);
  assert.equal(steps.length, 5);
  applyCut(p, doc.id, {stepId: cut.stepId, after: ""});
  assert.equal(steps.length, 4);
  assert.equal(steps[2].kind, "plant_card");
  assert.deepEqual(doc, original);
  assert.doesNotThrow(() => parseGameProject(p));
});

test("invalid anchors, crossed end markers and orphan continuations fail validation", () => {
  const {p, doc, steps, cut} = fixture();
  assert.throws(() => applyCut(p, doc.id, {...cut, after: doc.shots[3].id}));
  assert.throws(() => applyCut(p, doc.id, {...cut, plantId: "rose"}));
  assert.equal(steps.length, 3);
  applyCut(p, doc.id, {...cut, plantId: ""});
  assert.equal(steps.length, 4);
  const second = steps[2];
  assert.ok(segmentOrderError(moveCampaignStep(steps, second.id, "again")));
  assert.ok(segmentOrderError(steps.filter(s => s !== second)));
  steps.splice(2, 0, {id: "end", kind: "end"});
  assert.throws(() => compilePublishedCampaign(p), /fin de campagne/);
  steps.splice(2, 1);
  doc.shots.splice(1,1);
  assert.ok(gameIssues(p).some(issue => issue.severity === "error" && issue.message.includes("coupure")));
});

test("an archive cannot be chosen for a new card but existing cards remain valid", () => {
  const {p, doc, cut} = fixture();
  applyCut(p, doc.id, cut);
  p.balance.plants.find(plant => plant.id === "hazel")!.archived = true;
  assert.ok(!cardChoices(p).some(plant => plant.id === "hazel"));
  assert.doesNotThrow(() => compilePublishedCampaign(p));
});
