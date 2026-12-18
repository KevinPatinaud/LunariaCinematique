import test from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  DEFAULT_PLAY_SIGNING_ALIAS,
  PLAY_CONSOLE_URL,
  playConsoleLink,
  discoverPlayStoreSigning,
  preparePlayStoreReleaseState,
  readAndroidPresetVersion,
  resolveSafePlayStoreArtifact,
  scanExistingPlayStoreReleases,
  simulatePlayStoreBuild,
  suggestNextVersionName,
  updateAndroidPresetVersion,
  validatePlayStoreVersionCode,
  validatePlayStoreVersionName,
} from '../src/main/playStoreRelease.js';
import {
  DEFAULT_PLAY_STORE_RELEASE_NOTE_TONE,
  PLAY_STORE_RELEASE_NOTES_MAX_LENGTH,
  PLAY_STORE_RELEASE_NOTE_TONES,
  defaultPlayStoreReleaseNotes,
  detectPlayStoreReleaseNoteTone,
  formatPlayStoreReleaseNotes,
} from '../src/shared/game/playStoreReleaseNotes.js';
import { ensureCampaign } from '../src/shared/game/campaign.js';
import { seedProject } from './fixtures/seed40.js';
import { fixturePresentation, PIXEL_PNG } from './presentation-fixture.js';

test('Play Console shortcut selects a local Google account without relying on Chrome session order', () => {
  assert.equal(playConsoleLink(undefined), PLAY_CONSOLE_URL);
  assert.equal(playConsoleLink('https://example.invalid/'), PLAY_CONSOLE_URL);
  const target = new URL(playConsoleLink('studio+play@example.org'));
  assert.equal(target.origin, 'https://play.google.com');
  assert.equal(target.searchParams.get('authuser'), 'studio+play@example.org');
  assert.equal(target.pathname, '/console/developers/5405703234635826736/app/4972160617239245491/app-dashboard');
});

const SAMPLE_PRESETS = `[preset.0]
name="Android"
platform="Android"

[preset.0.options]
version/code=15
version/name="7.2.0"
package/unique_name="com.savelunaria.game"

[preset.1]
name="Windows Desktop"

[preset.1.options]
version/code=99
version/name="keep-windows"
`;

async function withTemp(fn: (root: string) => Promise<void>) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'lunaria-play-store-'));
  try {
    await fn(root);
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
}

async function setupRepo(root: string) {
  const repo = path.join(root, 'Lunaria');
  const game = path.join(repo, 'game');
  const library = path.join(root, 'library');
  for (const folder of ['app/controllers', 'domain/logic', 'domain/presentation', 'content/design']) {
    await fs.mkdir(path.join(game, folder), { recursive: true });
  }
  for (const marker of [
    'project.godot',
    'app/controllers/campaign_flow.gd',
    'domain/logic/event_runtime.gd',
    'domain/presentation/animation_registry.gd',
  ]) {
    await fs.writeFile(path.join(game, ...marker.split('/')), 'marker');
  }
  await fs.writeFile(path.join(game, 'export_presets.cfg'), SAMPLE_PRESETS);
  await fs.mkdir(library, { recursive: true });
  await fs.writeFile(path.join(library, 'decor.png'), PIXEL_PNG);
  const project = fixturePresentation(seedProject(), 'library://decor.png');
  project.levels = project.levels.slice(0, 2);
  ensureCampaign(project);
  return { repo, game, library, project };
}

test('play store release note tones format stylized Lunaria notes within Play Console limit', () => {
  const full = { levels: 10, films: 11 };
  const minimal = { levels: 1, films: 0 };
  const single = { levels: 1, films: 1 };

  for (const tone of PLAY_STORE_RELEASE_NOTE_TONES) {
    const rich = formatPlayStoreReleaseNotes(tone.id, full);
    assert.ok(rich.length > 0 && rich.length <= PLAY_STORE_RELEASE_NOTES_MAX_LENGTH, `${tone.id} exceeds 500 chars`);
    assert.match(rich, /10 niveaux et 11 cinématiques/);
    assert.equal(detectPlayStoreReleaseNoteTone(rich, full), tone.id);
    assert.equal(detectPlayStoreReleaseNoteTone(rich.replace(/\n/g, '\r\n') + '\n', full), tone.id);

    const noFilms = formatPlayStoreReleaseNotes(tone.id, minimal);
    assert.ok(noFilms.length > 0 && noFilms.length <= PLAY_STORE_RELEASE_NOTES_MAX_LENGTH);
    assert.match(noFilms, /1 niveau\b/);
    assert.doesNotMatch(noFilms, /0 cinématique/);

    const oneEach = formatPlayStoreReleaseNotes(tone.id, single);
    assert.match(oneEach, /1 niveau et 1 cinématique\b/);
  }

  const defaultNotes = defaultPlayStoreReleaseNotes(full);
  assert.equal(defaultNotes, formatPlayStoreReleaseNotes(DEFAULT_PLAY_STORE_RELEASE_NOTE_TONE, full));
  assert.match(defaultNotes, /🌿/);
  assert.match(defaultNotes, /🎬/);
  assert.match(defaultNotes, /✨/);
  assert.equal(detectPlayStoreReleaseNoteTone('Note personnalisée pour cette version', full), null);
});

test('version validators and semver patch suggestion enforce Play Store bounds', () => {
  assert.equal(validatePlayStoreVersionCode(18), 18);
  assert.throws(() => validatePlayStoreVersionCode(0));
  assert.throws(() => validatePlayStoreVersionCode(18.5));
  assert.equal(validatePlayStoreVersionName(' 7.2.1 '), '7.2.1');
  assert.throws(() => validatePlayStoreVersionName('7.2.1 beta'));
  assert.throws(() => validatePlayStoreVersionName(''));
  assert.equal(suggestNextVersionName('7.2.0'), '7.2.1');
  assert.equal(suggestNextVersionName('7.2.9'), '7.2.10');
  assert.equal(suggestNextVersionName('7.2-rc1'), '7.2-rc1');
});

test('readAndroidPresetVersion and updateAndroidPresetVersion update only preset 0 atomically', () =>
  withTemp(async (root) => {
    const presets = path.join(root, 'export_presets.cfg');
    await fs.writeFile(presets, SAMPLE_PRESETS);
    assert.deepEqual(await readAndroidPresetVersion(presets), {
      packageName: 'com.savelunaria.game',
      versionCode: 15,
      versionName: '7.2.0',
    });
    await updateAndroidPresetVersion(presets, 18, '7.2.1');
    assert.deepEqual(await readAndroidPresetVersion(presets), {
      packageName: 'com.savelunaria.game',
      versionCode: 18,
      versionName: '7.2.1',
    });
    const text = await fs.readFile(presets, 'utf8');
    assert.match(text, /\[preset\.1\.options\][\s\S]*version\/code=99[\s\S]*version\/name="keep-windows"/);
  }));

test('discoverPlayStoreSigning detects DPAPI upload key in LOCALAPPDATA without reading the secret', () =>
  withTemp(async (root) => {
    const signingDir = path.join(root, 'Lunaria', 'AndroidSigning');
    await fs.mkdir(signingDir, { recursive: true });
    const keystore = path.join(signingDir, 'upload-key.p12');
    const dpapi = path.join(signingDir, 'upload-password.dpapi');
    await fs.writeFile(keystore, 'keystore');
    await fs.writeFile(dpapi, '01000000encrypted');
    const found = await discoverPlayStoreSigning({ LOCALAPPDATA: root });
    assert.equal(found.present, true);
    assert.equal(found.alias, DEFAULT_PLAY_SIGNING_ALIAS);
    assert.equal(found.keystorePath, keystore);
    assert.equal(found.dpapiPasswordFile, dpapi);
    assert.equal(found.hasEnvPassword, false);
  }));

test('preparePlayStoreReleaseState scans existing bundles, suggests next code, simulates build and restricts artifact reveal', () =>
  withTemp(async (root) => {
    const { repo, game, library, project } = await setupRepo(root);
    const outDir = path.join(repo, 'build', 'android', 'play-store');
    await fs.mkdir(outDir, { recursive: true });
    await fs.writeFile(path.join(outDir, 'Lunaria-Founder-Edition-17.aab'), 'old-aab');
    await fs.writeFile(
      path.join(outDir, 'Lunaria-17-verification.json'),
      JSON.stringify({ manifest: { versionName: '7.2.0' }, signatureVerified: true }),
    );

    const existing = await scanExistingPlayStoreReleases(outDir);
    assert.equal(existing.length, 1);
    assert.equal(existing[0].versionCode, 17);
    assert.equal(existing[0].versionName, '7.2.0');

    const { preparation } = await preparePlayStoreReleaseState(project, game, library, null, {
      simulated: true,
    });
    assert.equal(preparation.packageName, 'com.savelunaria.game');
    assert.equal(preparation.latestVersionCode, 17);
    assert.equal(preparation.suggestedVersionCode, 18);
    assert.equal(preparation.suggestedVersionName, '7.2.1');
    assert.deepEqual(preparation.usedVersionCodes, [17]);
    assert.equal(preparation.preflightPassed, true);
    assert.equal(
      preparation.defaultReleaseNotes,
      defaultPlayStoreReleaseNotes({ levels: preparation.campaignLevels, films: preparation.campaignFilms }),
    );
    assert.match(preparation.defaultReleaseNotes, /🌿 La serre de Lunaria continue de fleurir !/);

    const result = await simulatePlayStoreBuild({
      gameRoot: game,
      versionCode: 18,
      versionName: '7.2.1',
      packageName: preparation.packageName,
      releaseNotes: 'Nouvel écran de démarrage',
      levels: 2,
      films: 0,
      steps: 2,
      updatePresetVersion: true,
    });
    assert.equal(result.versionCode, 18);
    assert.equal(result.versionName, '7.2.1');
    assert.equal(result.signatureVerified, true);
    assert.equal((await readAndroidPresetVersion(path.join(game, 'export_presets.cfg'))).versionCode, 18);

    // Duplicate version code is rejected.
    await assert.rejects(
      simulatePlayStoreBuild({
        gameRoot: game,
        versionCode: 18,
        versionName: '7.2.1',
        packageName: preparation.packageName,
        releaseNotes: '',
        levels: 2,
        films: 0,
        steps: 2,
      }),
      /existe déjà/,
    );

    // Artifact reveal strictly restricts to .aab inside build/android/play-store.
    assert.equal(await resolveSafePlayStoreArtifact(game, result.artifact), await fs.realpath(result.artifact));
    await assert.rejects(resolveSafePlayStoreArtifact(game, path.join(game, 'project.godot')), /valide/);
    await assert.rejects(resolveSafePlayStoreArtifact(game, result.reportPath), /valide/);
  }));
