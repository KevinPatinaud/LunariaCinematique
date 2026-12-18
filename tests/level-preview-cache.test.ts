import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { LevelPreviewCache, prepareLevelPreview } from '../src/main/gamePreview.js';
import { newLevel } from '../src/shared/game/types.js';
import { seedProject } from '../src/shared/game/seed.js';
import { fixturePresentation, PIXEL_PNG } from './presentation-fixture.js';

async function fixture(t: TestContext) {
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'lunaria-preview-cache-'));
  t.after(() => fs.rm(temp, { recursive: true, force: true }));
  const game = path.join(temp, 'game');
  const library = path.join(temp, 'library');
  const folder = path.join(temp, 'previews');
  const engine = path.join(temp, 'godot.exe');
  const media = 'LunariaArtLibrary/pixel.png';
  const imported = '.godot/imported/pixel.ctex';
  const script = 'domain/logic/event_runtime.gd';
  for (const file of ['project.godot', 'app/controllers/campaign_flow.gd', script,
    'domain/presentation/animation_registry.gd', 'content/design/game_content.json', media, imported, 'tests/skip.gd']) {
    await fs.mkdir(path.dirname(path.join(game, file)), { recursive: true });
    await fs.writeFile(path.join(game, file), 'SOURCE');
  }
  await fs.writeFile(engine, 'Godot');
  await fs.mkdir(library);
  const image = path.join(library, 'pixel.png');
  await fs.writeFile(image, PIXEL_PNG);
  const project = fixturePresentation(seedProject(), 'library://pixel.png');
  project.levels = [newLevel(['radish', 'rose'], 'runner')];
  const imports: string[] = [];
  const cache = new LevelPreviewCache(folder, async (_, dir) => {
    imports.push(dir);
    await fs.copyFile(path.join(dir, media), path.join(dir, imported));
  });
  const prepare = () => cache.prepare(project, game, library, engine);
  return { cache, prepare, project, game, library, engine, folder, imports, image, imported, script };
}

test('replaying applies current settings without reimporting until an image changes', async t => {
  const f = await fixture(t);
  const first = await f.prepare();
  await assert.rejects(fs.stat(path.join(first.gameRoot, 'tests')), { code: 'ENOENT' });
  await first.release();
  f.project.levels[0].startingEnergy += 10;
  const replay = await f.prepare();
  assert.equal(first.gameRoot, replay.gameRoot);
  assert.equal(f.imports.length, 1);
  const draft = JSON.parse(await fs.readFile(replay.path, 'utf8'));
  assert.equal(draft.levels[0].startingEnergy, f.project.levels[0].startingEnergy);
  await replay.release();

  const changed = Buffer.concat([PIXEL_PNG, Buffer.from('new')]);
  await fs.writeFile(f.image, changed);
  const updated = await f.prepare();
  assert.deepEqual(f.imports, [first.gameRoot, first.gameRoot]);
  assert.deepEqual(await fs.readFile(path.join(updated.gameRoot, f.imported)), changed);
  assert.equal(await fs.readFile(path.join(f.game, f.imported), 'utf8'), 'SOURCE');
  assert.equal(await fs.readFile(path.join(f.game, 'content/design/game_content.json'), 'utf8'), 'SOURCE');
  await updated.release();
  await f.cache.close();
  assert.deepEqual(await fs.readdir(f.folder), []);
});

test('different runtimes, modified scripts and damaged imports invalidate the idle copy', async t => {
  const f = await fixture(t);
  const first = await f.prepare();
  await first.release();
  await fs.writeFile(path.join(f.game, f.script), 'UPDATED');
  const second = await f.prepare();
  assert.notEqual(second.gameRoot, first.gameRoot);
  assert.equal(await fs.readFile(path.join(second.gameRoot, f.script), 'utf8'), 'UPDATED');
  await second.release();
  await fs.unlink(path.join(second.gameRoot, f.imported));
  const third = await f.prepare();
  assert.notEqual(third.gameRoot, second.gameRoot);
  await third.release();
  await fs.writeFile(f.engine, 'New Godot');
  const fourth = await f.prepare();
  assert.notEqual(fourth.gameRoot, third.gameRoot);
  assert.equal(f.imports.length, 4);
  assert.equal((await fs.readdir(f.folder)).length, 1);
  await fourth.dispose();
});

test('two active games never share a directory and late exits cannot repopulate a closed cache', async t => {
  const f = await fixture(t);
  const first = await f.prepare();
  const second = await f.prepare();
  assert.notEqual(second.gameRoot, first.gameRoot);
  await first.release();
  await second.release();
  assert.equal((await fs.readdir(f.folder)).length, 1);
  const third = await f.prepare();
  assert.equal(third.gameRoot, first.gameRoot);
  await f.cache.close();
  await fs.access(third.path);
  await third.release();
  assert.deepEqual(await fs.readdir(f.folder), []);
});

test('missing assets, links and failed imports cannot launch an old copy or leave a partial preview', async t => {
  const f = await fixture(t);
  const first = await f.prepare();
  await first.release();
  await fs.unlink(f.image);
  await assert.rejects(f.prepare(), /Ressource introuvable/);
  assert.deepEqual(await fs.readdir(f.folder), []);
  await fs.writeFile(f.image, PIXEL_PNG);
  const broken = new LevelPreviewCache(f.folder, async () => { throw Error('import failed'); });
  await assert.rejects(broken.prepare(f.project, f.game, f.library, f.engine), /import failed/);
  await fs.symlink(f.library, path.join(f.game, 'escape'), process.platform === 'win32' ? 'junction' : 'dir');
  await assert.rejects(f.prepare(), /Lien interdit/);
  assert.deepEqual(await fs.readdir(f.folder), []);
  assert.deepEqual(await fs.readFile(f.image), PIXEL_PNG);
});

test('the Web snapshot remains disposable and excludes local Godot imports', async t => {
  const f = await fixture(t);
  const web = await prepareLevelPreview(f.project, f.game, f.library, f.folder, false);
  await assert.rejects(fs.stat(path.join(web.gameRoot, '.godot')), { code: 'ENOENT' });
  await web.dispose();
  assert.deepEqual(await fs.readdir(f.folder), []);
});

test('only the Godot file index is copied and replacing a media file invalidates it', async t => {
  const f = await fixture(t);
  const editor = '.godot/editor';
  const index = path.join(editor, 'filesystem_cache10');
  const settings = path.join(editor, 'editor_layout.cfg');
  await fs.mkdir(path.join(f.game, editor));
  await fs.writeFile(path.join(f.game, index), 'index');
  await fs.writeFile(path.join(f.game, settings), 'private');
  await fs.writeFile(path.join(f.game, 'LunariaArtLibrary/pixel.png'), PIXEL_PNG);
  const initial = await f.prepare();
  assert.equal(await fs.readFile(path.join(initial.gameRoot, index), 'utf8'), 'index');
  await assert.rejects(fs.stat(path.join(initial.gameRoot, settings)), { code: 'ENOENT' });
  await initial.release();
  await fs.appendFile(f.image, 'new');
  const updated = await f.prepare();
  assert.equal(updated.gameRoot, initial.gameRoot);
  await assert.rejects(fs.stat(path.join(updated.gameRoot, index)), { code: 'ENOENT' });
  assert.equal(await fs.readFile(path.join(f.game, index), 'utf8'), 'index');
  await updated.dispose();
});
