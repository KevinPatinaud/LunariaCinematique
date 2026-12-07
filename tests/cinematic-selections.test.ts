import test from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { seedProject } from './fixtures/seed40.js';
import { fixturePresentation, PIXEL_PNG } from './presentation-fixture.js';
import { assetMatchesTab } from '../src/shared/libraryBrowser.js';
import {
  cinematicUsedAssetCounts,
  duplicateCinematicSelection,
  getCinematicSelection,
  removeCinematicSelection,
  renameCinematicSelection,
  resolveCinematicLibraryAssets,
  toggleCinematicSelectionAsset,
} from '../src/shared/game/cinematicSelections.js';
import { compileCampaign, ensureCampaign } from '../src/shared/game/campaign.js';
import { updateCinematicReferences } from '../src/shared/game/cinematicManagement.js';
import { gameIssues, parseGameProject } from '../src/shared/game/validation.js';
import { mergeProject } from '../src/shared/projectMerge.js';
import { planCampaign } from '../src/main/campaignPublisher.js';
import { newActor, newBubble, newCinematic, newShot, type Asset, type AssetRef, type Cinematic } from '../src/shared/model.js';

const mkAsset = (relative: string, kind: Asset['kind'] = 'environment'): Asset => ({
  ref: `library://${relative}` as AssetRef,
  path: relative,
  name: relative.split('/').pop()!,
  folder: relative.split('/').slice(0, -1).join('/'),
  kind,
  bytes: 100,
  modified: 0,
  url: 'fixture://img',
  thumbnail: 'fixture://thumb',
});

const assets: Asset[] = [
  mkAsset('01_europe/gare/quai_01.png', 'environment'),
  mkAsset('01_europe/gare/quai_02.png', 'environment'),
  mkAsset('01_europe/serre/aube.png', 'environment'),
  mkAsset('02_characters/radis/radis_01.png', 'character'),
  mkAsset('02_characters/rose/rose_01.png', 'character'),
  mkAsset('03_enemies/canette/canette_01.png', 'enemy'),
  mkAsset('07_props/banc.png', 'prop'),
  mkAsset('06_ui/dialogues/cadre.png', 'ui'),
  mkAsset('audio/theme_gare.ogg', 'audio'),
];

function sampleCinematic(): Cinematic {
  const doc = newCinematic();
  doc.id = 'CIN_GARE';
  doc.title = 'Gare Radis à soif';
  const shot1 = doc.shots[0];
  shot1.background.asset = assets[0].ref;
  shot1.actors = [
    newActor(assets[3], 1, 0.2, 0.4, 'character'),
    newActor(assets[3], 1, 0.6, 0.4, 'character'), // same asset twice in shot 1 -> counts as 1 shot
  ];
  const shot2 = newShot(assets[0].ref);
  shot2.actors = [newActor(assets[5], 1, 0.5, 0.4, 'enemy')];
  const bubble = newBubble(null);
  bubble.style = 'ornate';
  bubble.frameAsset = assets[7].ref;
  shot2.bubbles = [bubble];
  const shot3 = newShot(assets[2].ref);
  doc.shots = [shot1, shot2, shot3];
  doc.musicTracks = [{
    id: 'mus_1',
    asset: assets[8].ref,
    startShotId: shot1.id,
    endShotId: shot2.id,
    volume: 0.7,
    loop: true,
    fadeIn: 0.5,
    fadeOut: 0.5,
  }];
  return doc;
}

test('cinematicUsedAssetCounts counts distinct shots in first-appearance order including music range', () => {
  const doc = sampleCinematic();
  const counts = cinematicUsedAssetCounts(doc);
  assert.equal(counts.get(assets[0].ref), 2);
  assert.equal(counts.get(assets[3].ref), 1);
  assert.equal(counts.get(assets[5].ref), 1);
  assert.equal(counts.get(assets[7].ref), 1);
  assert.equal(counts.get(assets[2].ref), 1);
  assert.equal(counts.get(assets[8].ref), 2);
  assert.deepEqual([...counts.keys()].slice(0, 3), [assets[0].ref, assets[3].ref, assets[8].ref]);
});

test('toggleCinematicSelectionAsset handles pinning, unpinning, hiding used assets and pruning', () => {
  const project = seedProject();
  const film = sampleCinematic();
  project.cinematics = [film];

  // Pin an unused environment asset.
  assert.equal(toggleCinematicSelectionAsset(project, film.id, assets[1].ref, false), 'added');
  assert.deepEqual(getCinematicSelection(project, film.id), { pinned: [assets[1].ref], hidden: [] });

  // Unpinning removes the entry and cleans up project.cinematicSelections.
  assert.equal(toggleCinematicSelectionAsset(project, film.id, assets[1].ref, false), 'removed');
  assert.equal(project.cinematicSelections, undefined);

  // Removing a used asset hides it without modifying the film's shots.
  assert.equal(toggleCinematicSelectionAsset(project, film.id, assets[0].ref, true), 'removed');
  assert.deepEqual(getCinematicSelection(project, film.id), { pinned: [], hidden: [assets[0].ref] });
  assert.equal(film.shots[0].background.asset, assets[0].ref);

  // Re-pinning the hidden used asset unhides and pins it.
  assert.equal(toggleCinematicSelectionAsset(project, film.id, assets[0].ref, true), 'added');
  assert.deepEqual(getCinematicSelection(project, film.id), { pinned: [assets[0].ref], hidden: [] });

  // Removing it again hides it once more.
  assert.equal(toggleCinematicSelectionAsset(project, film.id, assets[0].ref, true), 'removed');
  assert.deepEqual(getCinematicSelection(project, film.id), { pinned: [], hidden: [assets[0].ref] });

  // Unsafe ref is rejected silently without polluting state.
  assert.equal(toggleCinematicSelectionAsset(project, film.id, 'library://../secret.png', false), 'removed');
  assert.deepEqual(getCinematicSelection(project, film.id), { pinned: [], hidden: [assets[0].ref] });
});

test('resolveCinematicLibraryAssets merges used and pinned assets per tab, across folders, with search', () => {
  const doc = sampleCinematic();
  const envTabAssets = assets.filter(a => assetMatchesTab(a, 'environment'));
  const resolved = resolveCinematicLibraryAssets(envTabAssets, doc, {
    pinned: [assets[1].ref, assets[4].ref, 'library://missing/file.png'],
    hidden: [],
  });
  // Only environment assets appear (assets[4] is character, missing/file.png absent from library).
  // Order: used in shot appearance order (quai_01, aube) then pinned-only (quai_02).
  assert.deepEqual(resolved.entries.map(e => [e.asset.ref, e.usedShots, e.pinned]), [
    [assets[0].ref, 2, false],
    [assets[2].ref, 1, false],
    [assets[1].ref, 0, true],
  ]);
  assert.equal(resolved.totalCount, 3);

  // Hiding a used asset removes it from the list.
  const withHidden = resolveCinematicLibraryAssets(envTabAssets, doc, {
    pinned: [assets[1].ref],
    hidden: [assets[0].ref],
  });
  assert.deepEqual(withHidden.entries.map(e => e.asset.ref), [assets[2].ref, assets[1].ref]);

  // Search filters returned entries while reporting totalCount for the tab.
  const searched = resolveCinematicLibraryAssets(envTabAssets, doc, {
    pinned: [assets[1].ref],
    hidden: [],
  }, 'serre');
  assert.deepEqual(searched.entries.map(e => e.asset.ref), [assets[2].ref]);
  assert.equal(searched.totalCount, 3);

  // Character tab shows character used + pinned assets only.
  const charTabAssets = assets.filter(a => assetMatchesTab(a, 'character'));
  const chars = resolveCinematicLibraryAssets(charTabAssets, doc, {
    pinned: [assets[4].ref],
    hidden: [],
  });
  assert.deepEqual(chars.entries.map(e => e.asset.ref), [assets[3].ref, assets[4].ref]);
});

test('rename, duplicate and remove keep cinematicSelections synchronized', () => {
  const project = seedProject();
  const film = sampleCinematic();
  project.cinematics = [film];
  toggleCinematicSelectionAsset(project, film.id, assets[1].ref, false);
  toggleCinematicSelectionAsset(project, film.id, assets[0].ref, true);

  duplicateCinematicSelection(project, film.id, 'CIN_COPY');
  assert.deepEqual(getCinematicSelection(project, 'CIN_COPY'), getCinematicSelection(project, film.id));

  film.id = 'CIN_GARE_RENAMED';
  updateCinematicReferences(project, 'CIN_GARE', film);
  assert.deepEqual(getCinematicSelection(project, 'CIN_GARE'), { pinned: [], hidden: [] });
  assert.deepEqual(getCinematicSelection(project, 'CIN_GARE_RENAMED'), { pinned: [assets[1].ref], hidden: [assets[0].ref] });

  removeCinematicSelection(project, 'CIN_GARE_RENAMED');
  removeCinematicSelection(project, 'CIN_COPY');
  assert.equal(project.cinematicSelections, undefined);
});

test('authoring validation accepts valid cinematicSelections, rejects duplicates/unsafe refs, and publication strips them identically', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'lunaria-cinematic-sel-'));
  try {
    const library = path.join(root, 'library');
    await fs.mkdir(library, { recursive: true });
    await fs.writeFile(path.join(library, 'decor.png'), PIXEL_PNG);

    const project = fixturePresentation(seedProject(), 'library://decor.png');
    ensureCampaign(project);
    const film = newCinematic();
    film.id = 'CIN_TEST';
    film.shots[0].background.asset = 'library://decor.png';
    project.cinematics = [film];
    project.campaign!.cinematics.push({ id: 'film_test', title: film.title, file: 'film_test.cinematic.json', documentId: film.id });
    project.campaign!.steps.unshift({ id: 'step_test', kind: 'cinematic', cinematicId: 'film_test', skippable: true });

    const baselinePlan = await planCampaign(project, library);

    // Add authoring selection including an unreferenced / non-existent pinned asset.
    toggleCinematicSelectionAsset(project, film.id, 'library://01_europe/candidate_not_used.png', false);
    toggleCinematicSelectionAsset(project, film.id, 'library://decor.png', true);

    assert.deepEqual(gameIssues(project).filter(i => i.severity === 'error'), []);
    const parsed = parseGameProject(project);
    assert.equal(parsed.cinematicSelections?.length, 1);

    // compileCampaign and planCampaign strip cinematicSelections and produce byte-identical outputs.
    const compiled = compileCampaign(parsed);
    assert.equal(compiled.cinematicSelections, undefined);
    const withSelectionsPlan = await planCampaign(project, library);
    assert.deepEqual(withSelectionsPlan.project, baselinePlan.project);
    assert.deepEqual(withSelectionsPlan.files, baselinePlan.files);
    assert.deepEqual(withSelectionsPlan.check, baselinePlan.check);

    // Duplicate selection IDs fail validation.
    const dup = structuredClone(project);
    dup.cinematicSelections!.push({ id: film.id, pinned: [] });
    assert.ok(gameIssues(dup).some(i => i.severity === 'error' && i.message.includes('en double')));

    // Unsafe traversal ref fails validation.
    const badRef = structuredClone(project);
    badRef.cinematicSelections![0].pinned.push('library://../outside.png');
    assert.ok(gameIssues(badRef).some(i => i.severity === 'error'));
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});

test('three-way projectMerge merges cinematicSelections independently per cinematic id', () => {
  const base = seedProject();
  const filmA = newCinematic();
  filmA.id = 'CIN_A';
  const filmB = newCinematic();
  filmB.id = 'CIN_B';
  base.cinematics = [filmA, filmB];
  base.cinematicSelections = [{ id: 'CIN_A', pinned: [assets[0].ref] }];

  const local = structuredClone(base);
  toggleCinematicSelectionAsset(local, 'CIN_A', assets[1].ref, false);

  const remote = structuredClone(base);
  toggleCinematicSelectionAsset(remote, 'CIN_B', assets[2].ref, false);

  const merged = mergeProject(base, local, remote);
  assert.deepEqual(merged.conflicts, []);
  assert.deepEqual(getCinematicSelection(merged.project, 'CIN_A').pinned, [assets[0].ref, assets[1].ref]);
  assert.deepEqual(getCinematicSelection(merged.project, 'CIN_B').pinned, [assets[2].ref]);
});
