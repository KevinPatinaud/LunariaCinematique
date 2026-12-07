import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { seedProject } from '../src/shared/game/seed.js';
import { newLevel } from '../src/shared/game/types.js';
import { fixturePresentation, PIXEL_PNG } from './presentation-fixture.js';
import { ensureCampaign } from '../src/shared/game/campaign.js';
import { projectAssetIssues } from '../src/shared/game/assetValidation.js';
import { cleanIpcErrorMessage } from '../src/shared/errorMessage.js';
import { newCinematic, type Asset, type AssetRef } from '../src/shared/model.js';
import { planCampaign, publishCampaign } from '../src/main/campaignPublisher.js';
import { inspectRecoverableAssets, restoreAssetsFromGame } from '../src/main/libraryRecovery.js';

function makeAsset(ref: AssetRef): Asset {
  const relative = ref.slice(10);
  return {
    ref,
    path: relative,
    name: relative.split('/').pop() ?? relative,
    folder: relative.split('/').slice(0, -1).join('/'),
    kind: 'other',
    bytes: PIXEL_PNG.length,
    modified: 1,
    url: '',
    thumbnail: '',
  };
}

async function fixture(fn: (root: string) => Promise<void>) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'lunaria-asset-recovery-'));
  try {
    await fn(root);
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
}

async function symlinkOrSkip(
  t: TestContext,
  target: string,
  link: string,
  type?: 'dir' | 'file' | 'junction',
) {
  try {
    await fs.symlink(target, link, type);
    return true;
  } catch (error) {
    if (
      process.platform === 'win32' &&
      ['EPERM', 'EACCES'].includes((error as NodeJS.ErrnoException).code ?? '')
    ) {
      t.skip('Création de liens symboliques non autorisée sur cet hôte Windows.');
      return false;
    }
    throw error;
  }
}

async function setupGameAndLibrary(root: string) {
  const library = path.join(root, 'library');
  const game = path.join(root, 'game');
  await fs.mkdir(library, { recursive: true });
  for (const folder of ['app/controllers', 'content/design', 'domain/logic', 'domain/presentation']) {
    await fs.mkdir(path.join(game, folder), { recursive: true });
  }
  await fs.writeFile(path.join(game, 'project.godot'), '[application]');
  await fs.writeFile(path.join(game, 'app/controllers/campaign_flow.gd'), 'extends RefCounted');
  await fs.writeFile(path.join(game, 'domain/logic/event_runtime.gd'), 'extends RefCounted');
  await fs.writeFile(path.join(game, 'domain/presentation/animation_registry.gd'), 'extends RefCounted');
  await fs.writeFile(path.join(game, 'content/design/game_content.json'), '{}');

  const project = fixturePresentation(seedProject(), 'library://pixel.png');
  const level1 = newLevel(['radish', 'rose'], 'plastic_bag');
  level1.title = 'Niveau 1';
  const level2 = newLevel(['radish', 'rose'], 'plastic_bag');
  level2.title = 'Niveau 2';
  project.levels = [level1, level2];
  project.campaign = undefined;
  ensureCampaign(project);
  const bagAnim = project.presentation!.animations.find((a) => a.ownerSpeciesId === 'plastic_bag')!;
  const sheetRef: AssetRef = 'library://03_enemies/sac plastique/animations/plastic_bag_locomotion_sheet_v01.png';
  bagAnim.frames = [
    { asset: sheetRef, duration: 0.2 },
    { asset: sheetRef, duration: 0.2 },
  ];
  const terrainRef: AssetRef = 'library://05_environments/terrain_a.png';
  project.levels[0].terrainImage = terrainRef;

  const film = newCinematic();
  film.id = 'CIN_PLAYABLE';
  film.title = 'Scène jouable';
  film.shots[0].background.asset = 'library://05_environments/decor_film.png';
  project.cinematics = [film];
  project.campaign!.cinematics = [{ id: 'film_playable', title: film.title, file: 'playable.json', documentId: film.id }];
  project.campaign!.steps.unshift({ id: 'step_film', kind: 'cinematic', cinematicId: 'film_playable', skippable: true });

  for (const ref of ['library://pixel.png', sheetRef, terrainRef, 'library://05_environments/decor_film.png']) {
    const file = path.join(library, ...ref.slice(10).split('/'));
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, PIXEL_PNG);
  }
  return { library, game, project, sheetRef, terrainRef, bagAnim, film };
}

test('projectAssetIssues returns empty when no library is connected and separates playable errors from deferred warnings', () => {
  const project = fixturePresentation(seedProject(), 'library://pixel.png');
  const level1 = newLevel(['radish', 'rose'], 'plastic_bag');
  level1.title = 'Niveau 1';
  const level2 = newLevel(['radish', 'rose'], 'plastic_bag');
  level2.title = 'Niveau 2';
  project.levels = [level1, level2];
  project.campaign = undefined;
  ensureCampaign(project);
  const sheetRef: AssetRef = 'library://03_enemies/sac plastique/animations/plastic_bag_locomotion_sheet_v01.png';
  const bagAnim = project.presentation!.animations.find((a) => a.ownerSpeciesId === 'plastic_bag')!;
  bagAnim.frames = [
    { asset: sheetRef, duration: 0.2 },
    { asset: sheetRef, duration: 0.2 },
  ];

  const playableFilm = newCinematic();
  playableFilm.id = 'CIN_MAIN';
  playableFilm.title = 'Intro jouable';
  playableFilm.shots[0].background.asset = 'library://missing_intro.png';

  const draftFilm = newCinematic();
  draftFilm.id = 'CIN_DRAFT';
  draftFilm.title = 'Brouillon futur';
  draftFilm.shots[0].background.asset = 'library://missing_draft.png';

  project.cinematics = [playableFilm, draftFilm];
  project.campaign!.cinematics = [
    { id: 'film_main', title: playableFilm.title, file: 'main.json', documentId: playableFilm.id },
    { id: 'film_draft', title: draftFilm.title, file: 'draft.json', documentId: draftFilm.id },
  ];
  project.campaign!.steps = [
    { id: 's_film', kind: 'cinematic', cinematicId: 'film_main', skippable: true },
    { id: 's_lvl1', kind: 'level', levelId: project.levels[0].id },
    { id: 's_end', kind: 'end' },
    { id: 's_lvl2', kind: 'level', levelId: project.levels[1].id },
    { id: 's_draft', kind: 'cinematic', cinematicId: 'film_draft', skippable: true },
  ];
  project.levels[1].terrainImage = 'library://missing_future_terrain.png';

  assert.deepEqual(projectAssetIssues(project, null), []);

  const issues = projectAssetIssues(project, [
    makeAsset('library://pixel.png'),
    makeAsset('library://MISSING_INTRO.png'),
  ]);
  const errors = issues.filter((issue) => issue.severity === 'error');
  const warnings = issues.filter((issue) => issue.severity === 'warning');

  assert.equal(errors.length, 2);
  const sheetError = errors.find((issue) => issue.assetRef === sheetRef)!;
  assert.ok(sheetError);
  assert.equal(sheetError.path, `presentation.animations.${bagAnim.id}`);
  assert.match(sheetError.message, /Sac Plastique/);

  const filmError = errors.find((issue) => issue.assetRef === 'library://missing_intro.png')!;
  assert.ok(filmError);
  assert.equal(filmError.filmId, playableFilm.id);
  assert.equal(filmError.shotId, playableFilm.shots[0].id);
  assert.match(filmError.message, /autre casse/);

  assert.equal(warnings.length, 2);
  assert.ok(warnings.some((issue) => issue.assetRef === 'library://missing_future_terrain.png' && issue.levelId === project.levels[1].id));
  assert.ok(warnings.some((issue) => issue.assetRef === 'library://missing_draft.png' && issue.filmId === draftFilm.id));
});

test('cleanIpcErrorMessage strips Electron transport prefixes while keeping plain errors intact', () => {
  assert.equal(
    cleanIpcErrorMessage(new Error("Error invoking remote method 'game:deploy-android': Error: Ressource introuvable : library://a.png")),
    'Ressource introuvable : library://a.png',
  );
  assert.equal(cleanIpcErrorMessage(new Error('Téléphone non autorisé.')), 'Téléphone non autorisé.');
  assert.equal(cleanIpcErrorMessage('Simple texte'), 'Simple texte');
});

test('planCampaign lists all missing assets with usage context and signals copies still present in game/LunariaArtLibrary', () =>
  fixture(async (root) => {
    const { library, game, project, sheetRef, terrainRef } = await setupGameAndLibrary(root);
    await publishCampaign(project, game, library);

    await fs.unlink(path.join(library, ...sheetRef.slice(10).split('/')));
    await fs.unlink(path.join(library, ...terrainRef.slice(10).split('/')));

    await assert.rejects(
      planCampaign(project, library, game),
      (error: unknown) => {
        assert.ok(error instanceof Error);
        assert.match(error.message, /Ressource introuvable ou hors bibliothèque/);
        assert.match(error.message, /plastic_bag_locomotion_sheet_v01\.png/);
        assert.match(error.message, /terrain_a\.png/);
        assert.match(error.message, /1 autre\(s\) ressource\(s\) absente\(s\)/);
        assert.match(error.message, /2 ressource\(s\) absente\(s\) existent encore dans la copie du jeu/);
        return true;
      },
    );
  }));

test('inspectRecoverableAssets and restoreAssetsFromGame recover deleted source art without overwriting existing files', () =>
  fixture(async (root) => {
    const { library, game, project, sheetRef, terrainRef } = await setupGameAndLibrary(root);
    await publishCampaign(project, game, library);

    const sheetInLib = path.join(library, ...sheetRef.slice(10).split('/'));
    const terrainInLib = path.join(library, ...terrainRef.slice(10).split('/'));
    const sentinel = Buffer.concat([PIXEL_PNG, Buffer.from('local-edit')]);
    await fs.writeFile(terrainInLib, sentinel);
    await fs.rm(path.dirname(sheetInLib), { recursive: true, force: true });

    const inspection = await inspectRecoverableAssets(
      [sheetRef, terrainRef, 'library://never_published.png', 'library://../escape.png'],
      library,
      game,
    );
    assert.deepEqual(inspection.recoverable, [sheetRef]);

    const result = await restoreAssetsFromGame(
      [sheetRef, terrainRef, 'library://never_published.png'],
      library,
      game,
    );
    assert.deepEqual(result.restored, [sheetRef]);
    assert.deepEqual(result.skipped, [terrainRef]);
    assert.deepEqual(result.missing, ['library://never_published.png']);
    assert.deepEqual(await fs.readFile(sheetInLib), PIXEL_PNG);
    assert.deepEqual(await fs.readFile(terrainInLib), sentinel);

    const after = await inspectRecoverableAssets([sheetRef], library, game);
    assert.deepEqual(after.recoverable, []);
    const plan = await planCampaign(project, library, game);
    assert.equal(plan.check.levels, 2);
  }));

test('libraryRecovery refuses self-copy and symlinked files escaping game/LunariaArtLibrary', (t) =>
  fixture(async (root) => {
    const { library, game, project, sheetRef } = await setupGameAndLibrary(root);
    await publishCampaign(project, game, library);

    const selfCheck = await inspectRecoverableAssets([sheetRef], path.join(game, 'LunariaArtLibrary'), game);
    assert.deepEqual(selfCheck.recoverable, []);
    await assert.rejects(
      restoreAssetsFromGame([sheetRef], path.join(game, 'LunariaArtLibrary'), game),
      /identique/,
    );

    const sheetInLib = path.join(library, ...sheetRef.slice(10).split('/'));
    const sheetInGame = path.join(game, 'LunariaArtLibrary', ...sheetRef.slice(10).split('/'));
    const outside = path.join(root, 'secret.png');
    await fs.writeFile(outside, PIXEL_PNG);
    await fs.unlink(sheetInLib);
    await fs.unlink(sheetInGame);
    if (!(await symlinkOrSkip(t, outside, sheetInGame))) return;

    const inspection = await inspectRecoverableAssets([sheetRef], library, game);
    assert.deepEqual(inspection.recoverable, []);
    const restored = await restoreAssetsFromGame([sheetRef], library, game);
    assert.deepEqual(restored.restored, []);
    assert.deepEqual(restored.missing, [sheetRef]);
  }));
