import { test, expect, _electron, type ElectronApplication, type Page } from '@playwright/test';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { newActor, newBubble, newCinematic, type Asset, type Cinematic } from '../../src/shared/model.js';
import { seedProject } from '../../src/shared/game/seed.js';
import { fixturePresentation } from '../presentation-fixture.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const ART = 'C:/dev/Lunaria/LunariaArtLibrary';
const master = '02_characters/radis/stage_01/radis_stage_01_master_v01.png';
const current = '02_characters/radis/stage_01/poses/Petit radis feuillu souriant.png';
const corrected = '02_characters/radis/stage_01/poses/Radis feuillu levant les yeux.png';
const captures = process.env.LUNARIA_QA_OUTPUT || path.join(ROOT, 'test-results', 'pose-captures');
let app: ElectronApplication, page: Page, folder: string, profile: string, library: string, projectFile: string, film: Cinematic, errors: string[];
const live = process.env.LUNARIA_POSE_LIVE === '1';
async function boot() {
  const env = { ...process.env, LUNARIA_E2E: '1', LUNARIA_TEST_USER_DATA: profile,
    ...(live ? {} : { LUNARIA_E2E_POSE_RESULT: path.join(profile, 'pose.png'), LUNARIA_E2E_POSE_MANUAL: '1' }) };
  delete env.LUNARIA_DEV_URL;
  app = await _electron.launch({ args: [ROOT], env });
  page = await app.firstWindow(); page.on('pageerror', reason => errors.push(reason.message));
  await page.waitForURL('app://studio/index.html'); await page.setViewportSize({ width: 1440, height: 1000 });
  await expect(page.locator('.studio-project-state')).toContainText(path.basename(projectFile));
}
async function stop() {
  await app.evaluate(({ BrowserWindow }) => { for (const window of BrowserWindow.getAllWindows()) window.destroy(); }).catch(() => undefined);
  await app.close().catch(() => undefined);
}
test.beforeEach(async () => {
  errors = []; folder = await fs.mkdtemp(path.join(os.tmpdir(), 'lunaria-pose-ui-')); profile = path.join(folder, 'profile'); library = path.join(profile, 'library'); projectFile = path.join(folder, 'pose.game.json');
  await fs.mkdir(path.join(library, path.dirname(current)), { recursive: true }); await fs.mkdir(captures, { recursive: true });
  for (const ref of [master,current]) await fs.copyFile(path.join(ART, ref), path.join(library, ref));
  await fs.copyFile(path.join(ART, '02_characters/radis/stage_01/poses/Petit radis en larmes.png'), path.join(profile, 'pose.png'));
  const image: Asset = { ref: `library://${current}`, path: current, folder: path.dirname(current), name: 'Radis', kind: 'character', bytes: 1, modified: 0, url: '', thumbnail: '' };
  film = newCinematic(); film.title = 'Les émotions de Radis'; film.shots[0].name = 'Le chagrin';
  film.shots[0].actors = [0,1].map(i => { const actor = newActor(image, 1, .18 + i * .4, .35); actor.name = i ? 'Radis témoin' : 'Radis'; actor.width = .15; actor.height = .32; return actor; });
  const bubble = newBubble(film.shots[0].actors[0].id); bubble.text = 'Je suis triste.'; film.shots[0].bubbles = [bubble];
  const project = seedProject(); project.levels = []; project.campaign = { cinematics: [], steps: [] }; project.cinematics = [film];
  await fs.writeFile(projectFile, JSON.stringify(project));
  await fs.writeFile(path.join(profile,'settings.json'), JSON.stringify({ libraryRoot: library }));
  await fs.writeFile(path.join(profile,'game-recents.json'), JSON.stringify([{ path: projectFile, title: project.title, updatedAt: new Date().toISOString() }]));
  await fs.writeFile(path.join(profile,'codex-models.json'), JSON.stringify([{ id: 'test-model', label: 'Modèle de test', description: '', isDefault: false }]));
  await boot();
});
test.afterEach(async ({}, info) => {
  if (page && !page.isClosed() && info.status !== info.expectedStatus) await info.attach('pose-failure', { body: await page.screenshot(), contentType: 'image/png' });
  await stop();
  if (live) await fs.writeFile(path.join(captures,'live-profile.txt'), folder);
  else await fs.rm(folder, { recursive: true, force: true });
  expect(errors).toEqual([]);
});
const dialog = () => page.getByRole('dialog', { name: 'Générer une pose avec Codex', exact: true });
const center = () => page.getByRole('dialog', { name: 'Tâches et résultats', exact: true });
async function openPose() {
  await page.getByRole('button', { name: 'Sélectionner Radis', exact: true }).click();
  await page.getByRole('button', { name: 'Générer une pose avec Codex', exact: true }).click();
  await expect(dialog().locator('.lp-image-current')).toContainText('Petit radis feuillu souriant.png');
}
async function begin() {
  await openPose();
  await dialog().getByLabel('Décris la pose souhaitée').fill('Radis pleure, tête baissée, les larmes visibles.');
  if (!live) await dialog().getByLabel('Modèle Codex', { exact: true }).selectOption('test-model');
  await dialog().getByRole('button', { name: 'Générer la pose', exact: true }).click();
  await expect(dialog().getByRole('button', { name: 'Annuler la génération', exact: true })).toBeVisible();
  await expect.poll(async () => (await page.evaluate(() => window.lunaria!.listImageTasks())).find(item => item.kind === 'pose')?.job.status).toBe('generating');
  const task = (await page.evaluate(() => window.lunaria!.listImageTasks())).find(item => item.kind === 'pose')!;
  return task.job.id;
}
async function release(id: string) { await fs.writeFile(path.join(profile,'pose-generations',id,'fixture-release'), 'go'); }
async function ready(id: string) {
  const getJob = () => page.evaluate(id => window.lunaria!.getPoseGeneration(id), id);
  await expect.poll(async () => (await getJob()).status, { timeout: live ? 840000 : 15000 }).not.toMatch(/^(queued|generating)$/);
  const job = await getJob();
  expect(job.status, job.message).toBe('ready');
}
async function openCenter() { await page.getByRole('button', { name: /^Tâches et résultats/ }).click(); await expect(center()).toBeVisible(); await center().getByLabel('Filtrer les tâches').selectOption('pose'); await center().locator('.image-task-card').first().click(); }
async function save() { await page.getByRole('button', { name: 'Enregistrer le projet', exact: true }).click(); await expect(page.locator('.studio-project-state')).toContainText('Projet enregistré'); return JSON.parse(await fs.readFile(projectFile,'utf8')).cinematics[0] as Cinematic; }

test('minimized pose drafts stay at the bottom and reopen with their own settings', async () => {
  test.skip(live);
  const minimize = () => dialog().getByRole('button', { name: 'Réduire', exact: true }).click();
  const restore = (actor: string) => page.getByRole('button', { name: `Rouvrir la fenêtre de pose de ${actor}`, exact: true });
  const instructions = dialog().getByLabel('Décris la pose souhaitée');
  const planContext = dialog().getByRole('checkbox', { name: 'Tenir compte du plan actuel' });
  await openPose();
  await instructions.fill('Radis regarde vers la fenêtre.');
  await dialog().getByLabel('Modèle Codex', { exact: true }).selectOption('test-model');
  await planContext.check();
  await expect(dialog().getByAltText('Aperçu du plan actuel')).toBeVisible();
  await minimize();
  await expect(dialog()).toBeHidden();
  await expect(restore('Radis')).toBeFocused();
  const barBottom = await page.locator('.pose-window-bar').evaluate(bar => bar.getBoundingClientRect().bottom);
  expect(barBottom).toBeCloseTo(page.viewportSize()!.height, 0);

  await page.getByRole('button', { name: 'Sélectionner Radis témoin', exact: true }).click();
  await page.getByRole('button', { name: 'Générer une pose avec Codex', exact: true }).click();
  await expect(instructions).toHaveValue('');
  await instructions.fill('Radis témoin recule.');
  await minimize();
  await expect(restore('Radis témoin')).toBeVisible();
  await restore('Radis').click();
  await expect(instructions).toHaveValue('Radis regarde vers la fenêtre.');
  await expect(dialog().getByLabel('Modèle Codex', { exact: true })).toHaveValue('test-model');
  await expect(planContext).toBeChecked();
  await expect(dialog().getByAltText('Aperçu du plan actuel')).toBeVisible();
  await dialog().getByRole('button', { name: 'Fermer', exact: true }).click();
  await expect(restore('Radis')).toHaveCount(0);

  await restore('Radis témoin').click();
  await expect(instructions).toHaveValue('Radis témoin recule.');
  await minimize();
  await page.getByRole('button', { name: 'Fermer la fenêtre de pose de Radis témoin', exact: true }).click();
  await expect(page.locator('.pose-window-bar')).toHaveCount(0);
});

test('clicking outside the pose dialog minimizes it instead of closing it', async () => {
  test.skip(live);
  const restore = () => page.getByRole('button', { name: 'Rouvrir la fenêtre de pose de Radis', exact: true });
  const instructions = dialog().getByLabel('Décris la pose souhaitée');
  const planContext = dialog().getByRole('checkbox', { name: 'Tenir compte du plan actuel' });
  await openPose();
  await instructions.fill('Radis regarde vers la droite, surpris.');
  await planContext.check();
  await expect(dialog().getByAltText('Aperçu du plan actuel')).toBeVisible();

  const dialogBox = await dialog().boundingBox();
  const fieldBox = await instructions.boundingBox();
  expect(dialogBox).toBeTruthy();
  expect(fieldBox).toBeTruthy();
  const outsideX = Math.max(4, Math.floor(dialogBox!.x / 2));
  const outsideY = Math.floor(dialogBox!.y + dialogBox!.height / 2);

  // Dragging text selection from inside the dialog to the backdrop must keep it open.
  await page.mouse.move(fieldBox!.x + fieldBox!.width / 2, fieldBox!.y + fieldBox!.height / 2);
  await page.mouse.down();
  await page.mouse.move(outsideX, outsideY);
  await page.mouse.up();
  await expect(dialog()).toBeVisible();

  // Clicking outside the modal minimizes it and keeps the draft intact.
  await page.mouse.click(outsideX, outsideY);
  await expect(dialog()).toBeHidden();
  await expect(restore()).toBeVisible();
  await expect(restore()).toBeFocused();

  await restore().click();
  await expect(dialog()).toBeVisible();
  await expect(instructions).toHaveValue('Radis regarde vers la droite, surpris.');
  await expect(planContext).toBeChecked();

  // Explicit close still discards the pose window.
  await dialog().getByRole('button', { name: 'Fermer', exact: true }).click();
  await expect(restore()).toHaveCount(0);
});

test('generate, reduce, change selection, apply to the origin, undo/redo and reopen', async () => {
  test.skip(live); const id = await begin();
  const request = JSON.parse(await fs.readFile(path.join(profile,'pose-generations',id,'fixture-request.json'),'utf8'));
  expect(request.ref).toBe(`library://${current}`); expect(request.currentRef).toBe(`library://${current}`); expect(request.codexModel).toBe('test-model');
  expect(request.masterRef).toBe(`library://${master}`);
  expect((await fs.stat(path.join(profile, 'pose-generations', id, 'master.png'))).size).toBeGreaterThan(0);
  await expect(fs.stat(path.join(profile, 'pose-generations', id, 'scene.jpg'))).rejects.toMatchObject({ code: 'ENOENT' });
  await expect(dialog().getByRole('button', { name: 'Réduire', exact: true })).toHaveCount(1);
  await dialog().locator('header').getByRole('button', { name: 'Réduire', exact: true }).click();
  await page.getByRole('button', { name: 'Sélectionner Radis témoin', exact: true }).click();
  await release(id); await ready(id);
  await page.getByRole('button', { name: 'Rouvrir la fenêtre de pose de Radis', exact: true }).click();
  await expect(dialog().getByAltText('Pose proposée', { exact: true })).toBeVisible();
  await dialog().getByRole('button', { name: 'Réduire', exact: true }).click();
  await openCenter();
  await page.screenshot({ path: path.join(captures,'pose-ready.png') });
  await center().getByRole('button', { name: 'Utiliser cette pose dans le plan', exact: true }).click();
  await expect(center().getByText('Pose utilisée dans :')).toBeVisible();
  await center().getByRole('button', { name: 'Fermer', exact: true }).click();
  const result = await save();
  expect(result.shots[0].actors[0].asset).toContain('/poses/generated/pose-');
  expect(result.shots[0].actors[1]).toEqual(film.shots[0].actors[1]);
  expect(result.shots[0].actors[0].id).toBe(film.shots[0].actors[0].id);
  expect(result.shots[0].bubbles[0].speakerId).toBe(film.shots[0].actors[0].id);
  await page.keyboard.press('Control+z'); expect((await save()).shots[0].actors[0].asset).toBe(`library://${current}`);
  await page.keyboard.press('Control+y'); expect((await save()).shots[0].actors[0].asset).toBe(result.shots[0].actors[0].asset);
  await page.screenshot({ path: path.join(captures,'pose-applied.png') });
  await stop(); await boot(); expect((await save()).shots[0].actors[0].asset).toBe(result.shots[0].actors[0].asset);
});

test('a pose can use the current plan preview and its correction reuses the saved scene after restart', async () => {
  test.skip(live);
  test.setTimeout(60000);
  await openPose();
  const option = dialog().getByRole('checkbox', { name: 'Tenir compte du plan actuel' });
  const preview = dialog().getByAltText('Aperçu du plan actuel');
  await expect(option).not.toBeChecked();
  await expect(preview).toHaveCount(0);
  await option.check();
  await expect.poll(() => preview.evaluate(async image => {
    const img = image as HTMLImageElement;
    await img.decode();
    return [img.naturalWidth, img.naturalHeight];
  })).toEqual([1600, 900]);
  const content = await preview.evaluate(image => {
    const canvas = document.createElement('canvas');
    canvas.width = 160;
    canvas.height = 90;
    const context = canvas.getContext('2d')!;
    context.drawImage(image as HTMLImageElement, 0, 0, 160, 90);
    const background = context.getImageData(0, 0, 1, 1).data;
    function countForeground(x: number, y: number, width: number, height: number) {
      const pixels = context.getImageData(x, y, width, height).data;
      let count = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        if ([0, 1, 2].some(channel => Math.abs(pixels[i + channel] - background[channel]) > 25)) count++;
      }
      return count;
    }
    return {
      firstActor: countForeground(28, 31, 25, 30),
      secondActor: countForeground(92, 31, 25, 30),
      aboveActors: countForeground(0, 0, 160, 29),
    };
  });
  expect(content.firstActor).toBeGreaterThan(30);
  expect(content.secondActor).toBeGreaterThan(30);
  expect(content.aboveActors).toBe(0);
  await dialog().screenshot({ path: path.join(captures, 'pose-plan-context.png') });
  await option.uncheck();
  await expect(preview).toHaveCount(0);
  await option.check();
  const src = await preview.getAttribute('src');
  expect(src).toMatch(/^data:image\/jpeg;base64,/);
  const bytes = Buffer.from(src!.split(',')[1], 'base64');
  await dialog().getByLabel('Décris la pose souhaitée').fill('Radis regarde le personnage à sa droite.');
  await dialog().getByRole('button', { name: 'Générer la pose', exact: true }).click();
  const listPoses = async () => (await page.evaluate(() => window.lunaria!.listImageTasks())).filter(task => task.kind === 'pose');
  await expect.poll(async () => (await listPoses())[0]?.job.status).toBe('generating');
  const [{ job }] = await listPoses();
  const stagedScene = (id: string) => fs.readFile(path.join(profile, 'pose-generations', id, 'scene.jpg'));
  expect(await stagedScene(job.id)).toEqual(bytes);
  await release(job.id);
  await ready(job.id);
  await stop();

  const project = JSON.parse(await fs.readFile(projectFile, 'utf8'));
  project.cinematics[0].shots[0].actors[1].x = .32;
  await fs.writeFile(projectFile, JSON.stringify(project));
  await boot();
  await openCenter();
  await expect(center().getByAltText('Plan utilisé pour cette proposition')).toBeVisible();
  await expect.poll(() => center().getByAltText('Plan utilisé pour cette proposition').evaluate(image => (image as HTMLImageElement).naturalWidth)).toBe(1600);
  await center().getByLabel('Que veux-tu corriger sur cette pose ?').fill('Lève légèrement les yeux.');
  await center().getByRole('button', { name: 'Relancer avec cette correction' }).click();
  await expect.poll(async () => (await listPoses()).find(task => task.request.revision)?.job.status).toBe('generating');
  const revised = (await listPoses()).find(task => task.request.revision)!;
  expect(await stagedScene(revised.job.id)).toEqual(bytes);
  await fs.copyFile(path.join(ART, corrected), path.join(profile, 'pose.png'));
  await release(revised.job.id);
  await ready(revised.job.id);
});

test('closing the pose dialog during import still updates and reveals the original plan', async () => {
  test.skip(live);
  await page.getByRole('button', { name: 'Continuer ce plan', exact: true }).click();
  await page.getByTestId('shot-card-0').click();

  const id = await begin();
  const filename = `pose-${id}.png`;
  type ImportGate = typeof globalThis & { resumePoseImport?: () => void };
  await app.evaluate((_, filename) => {
    const files = process.getBuiltinModule('node:fs')!.promises;
    const writeFile = files.writeFile;
    files.writeFile = async (target, data, options) => {
      if (typeof target === 'string' && target.endsWith(filename)) {
        await new Promise<void>(resolve => { (globalThis as ImportGate).resumePoseImport = resolve; });
      }
      return writeFile(target, data, options);
    };
  }, filename);
  await release(id);
  await ready(id);
  await dialog().getByRole('button', { name: 'Utiliser cette pose dans le plan', exact: true }).click();
  await expect.poll(() => app.evaluate(() => !!(globalThis as ImportGate).resumePoseImport)).toBe(true);
  await dialog().getByRole('button', { name: 'Réduire', exact: true }).click();
  await page.getByTestId('shot-card-1').click();
  await app.evaluate(() => (globalThis as ImportGate).resumePoseImport!());
  await expect(page.locator('.toast')).toContainText('Pose affectée au plan 01');
  await expect(page.getByTestId('shot-card-1')).toHaveClass(/active/);

  await openCenter();
  await expect(center().getByText('Pose utilisée dans :')).toContainText('Plan 01');
  await center().getByRole('button', { name: 'Voir le plan 01 de « Les émotions de Radis »', exact: true }).click();
  await expect(center()).toHaveCount(0);
  await expect(page.getByTestId('shot-card-0')).toHaveClass(/active/);
  const pose = page.locator(`.canvas-fit image[href*="${filename}"]`);
  await expect(pose).toBeVisible();
  await expect.poll(() => pose.evaluate(async node => {
    const image = new Image();
    image.src = node.getAttribute('href')!;
    await image.decode();
    return image.naturalWidth;
  })).toBeGreaterThan(0);
  const saved = await save();
  expect(saved.shots[0].actors[0].asset).toContain(filename);
  expect(saved.shots[1].actors[0].asset).toBe(`library://${current}`);
});

test('ready proposal survives restart and can be imported without assigning it', async () => {
  test.skip(live); const id = await begin(); await release(id); await ready(id);
  await dialog().getByRole('button', { name: 'Réduire', exact: true }).click(); await stop(); await boot(); await openCenter();
  await expect(center().getByAltText('Proposition de la tâche')).toBeVisible();
  await center().getByRole('button', { name: 'Ajouter à la bibliothèque', exact: true }).click();
  await expect(center().locator('.image-task-title')).toContainText('À affecter');
  expect((await page.evaluate(id => window.lunaria!.getPoseGeneration(id), id)).poseRef).toBeTruthy();
  await center().getByRole('button', { name: 'Fermer', exact: true }).click();
  expect((await save()).shots[0].actors[0].asset).toBe(`library://${current}`);
});

test('cancellation stays cancelled, can be relaunched and is tracked in the common panel', async () => {
  test.skip(live); const id = await begin();
  await dialog().getByRole('button', { name: 'Annuler la génération', exact: true }).click();
  await release(id);
  await expect.poll(async () => (await page.evaluate(id => window.lunaria!.getPoseGeneration(id),id)).status).toBe('cancelled');
  await dialog().getByRole('button', { name: 'Réduire', exact: true }).click(); await openCenter();
  await center().getByRole('button', { name: 'Relancer cette tâche', exact: true }).click();
  await expect(center().locator('.image-task-card')).toHaveCount(2);
});

test('another project with identical actor IDs requires an explicit destination', async () => {
  test.skip(live); const id = await begin(); await release(id); await ready(id);
  await dialog().getByRole('button', { name: 'Réduire', exact: true }).click();
  const other = JSON.parse(await fs.readFile(projectFile,'utf8')); other.id = 'another_project'; other.title = 'Autre projet';
  const otherFile = path.join(folder,'other.game.json'); await fs.writeFile(otherFile, JSON.stringify(other));
  await app.evaluate(({ dialog }, file) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [file] }); }, otherFile);
  await page.getByRole('button', { name: 'Actions du fichier projet' }).click(); await page.getByRole('button', { name: 'Ouvrir un projet…', exact: true }).click();
  await expect(page.locator('.studio-project-state')).toContainText('other.game.json');
  await expect(page.locator('.pose-window-bar')).toHaveCount(0);
  await openCenter();
  await expect(center().getByLabel('Personnage de destination')).toHaveValue('');
  await expect(center().getByRole('button', { name: 'Utiliser cette pose dans le plan', exact: true })).toBeDisabled();
  await center().getByLabel('Personnage de destination').selectOption(JSON.stringify([film.id,film.shots[0].id,film.shots[0].actors[1].id]));
  await center().getByRole('button', { name: 'Utiliser cette pose dans le plan', exact: true }).click();
  await expect(center().getByText('Pose utilisée dans :')).toContainText('Radis témoin');
});

test('opaque result is refused and the creation form remains usable in a narrow window', async () => {
  test.skip(live);
  const opaque = await app.evaluate(({ nativeImage }) => Array.from(nativeImage.createFromBitmap(Buffer.alloc(100*120*4,255),{width:100,height:120}).toPNG()));
  await fs.writeFile(path.join(profile,'pose.png'), Buffer.from(opaque));
  await page.setViewportSize({ width: 1050, height: 800 }); const id = await begin();
  await page.screenshot({ path: path.join(captures,'pose-form.png') });
  await release(id);
  await expect.poll(async () => (await page.evaluate(id => window.lunaria!.getPoseGeneration(id),id)).status).toBe('failed');
  await expect(dialog()).toContainText('véritable fond transparent');
  await expect(dialog().getByRole('button', { name: 'Générer une autre proposition', exact: true })).toBeEnabled();
});

test('the reference picker can change the pose while the Master stays attached', async () => {
  test.skip(live);
  await page.getByRole('button', { name: 'Sélectionner Radis', exact: true }).click();
  await page.getByRole('button', { name: 'Générer une pose avec Codex', exact: true }).click();
  await expect(dialog().locator('.lp-image-current')).toContainText('Petit radis feuillu souriant.png');
  await expect(dialog().getByText('Master joint automatiquement')).toBeVisible();
  await dialog().getByRole('button', { name: 'Prendre le Master comme référence de pose', exact: true }).click();
  await expect(dialog().locator('.lp-image-current')).toContainText('radis_stage_01_master_v01.png');
  await dialog().getByRole('button', { name: 'Revenir à l’image sélectionnée', exact: true }).click();
  await expect(dialog().locator('.lp-image-current')).toContainText('Petit radis feuillu souriant.png');
  const imported=path.join(folder,'reference-radis.png'); await fs.copyFile(path.join(ART,corrected),imported);
  await app.evaluate(({dialog},file)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[file]});},imported);
  await dialog().getByRole('button',{name:'Choisir une autre référence',exact:true}).click();
  const picker=page.getByRole('dialog',{name:'Bibliothèque d’images pour Image de référence',exact:true});
  await picker.getByRole('button',{name:/Importer/}).click(); await expect(picker).toHaveCount(0);
  await expect(dialog().locator('.lp-image-current')).toContainText('reference-radis.png');
  await dialog().getByLabel('Décris la pose souhaitée').fill('Radis pleure.');
  await dialog().getByRole('button',{name:'Générer la pose',exact:true}).click();
  await expect.poll(async()=> (await page.evaluate(()=>window.lunaria!.listImageTasks())).find(item=>item.kind==='pose')?.request).toMatchObject({
    ref: 'library://studio_imports/reference-radis.png', masterRef: `library://${master}`,
  });
  const task = (await page.evaluate(() => window.lunaria!.listImageTasks())).find(item => item.kind === 'pose')!;
  const files = await fs.readdir(path.join(profile, 'pose-generations', task.job.id));
  expect(files).toEqual(expect.arrayContaining(['reference.png', 'master.png', 'current.png']));
});

test('generation is blocked until an unresolved Master is selected', async () => {
  test.skip(live);
  await stop();
  await fs.unlink(path.join(library, master));
  await boot();
  await page.getByRole('button', { name: 'Sélectionner Radis', exact: true }).click();
  await page.getByRole('button', { name: 'Générer une pose avec Codex', exact: true }).click();
  await dialog().getByLabel('Décris la pose souhaitée').fill('Radis pleure.');
  const generate = dialog().getByRole('button', { name: 'Générer la pose', exact: true });
  await expect(generate).toBeDisabled();
  await app.evaluate(({ dialog }, file) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [file] }); }, path.join(ART, master));
  await dialog().getByRole('button', { name: 'Choisir le Master', exact: true }).click();
  await page.getByRole('dialog', { name: 'Bibliothèque d’images pour Master du personnage (obligatoire)', exact: true }).getByRole('button', { name: /Importer/ }).click();
  await expect(generate).toBeEnabled();
  await generate.click();
  await expect.poll(async () => (await page.evaluate(() => window.lunaria!.listImageTasks())).find(task => task.kind === 'pose')?.request).toMatchObject({
    ref: `library://${current}`, masterRef: `library://studio_imports/${path.basename(master)}`,
  });
});

test('applying a fixed pose removes the catalogue animation and undo restores it', async () => {
  test.skip(live);
  const project=fixturePresentation(JSON.parse(await fs.readFile(projectFile,'utf8')),`library://${current}`);
  const document=project.cinematics![0]; document.schemaVersion=4; document.presentationCatalog={projectId:project.id,file:''};
  document.shots[0].actors[0].animation={mode:'species',speciesId:project.balance.plants[0].id,animationId:'',slot:'idle',speed:1};
  const animatedFile=path.join(folder,'animated.game.json'); await fs.writeFile(animatedFile,JSON.stringify(project));
  await app.evaluate(({dialog},file)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[file]});},animatedFile);
  await page.getByRole('button',{name:'Actions du fichier projet'}).click(); await page.getByRole('button',{name:'Ouvrir un projet…',exact:true}).click();
  await expect(page.locator('.studio-project-state')).toContainText('animated.game.json'); projectFile=animatedFile;
  const id=await begin(); await release(id); await ready(id);
  await dialog().getByRole('button',{name:'Utiliser cette pose dans le plan',exact:true}).click(); await expect(dialog().getByText('Pose utilisée dans :')).toBeVisible();
  await dialog().getByRole('button',{name:'Réduire',exact:true}).click();
  expect(Object.hasOwn((await save()).shots[0].actors[0],'animation')).toBe(false);
  await page.keyboard.press('Control+z'); expect((await save()).shots[0].actors[0].animation).toEqual(document.shots[0].actors[0].animation);
});

test('corrects a pose from the preview and task history while retaining earlier versions', async () => {
  test.skip(live);
  test.setTimeout(90000);
  const firstId = await begin();
  await release(firstId);
  await ready(firstId);

  const correction = 'Remonte légèrement le regard de Radis.';
  const label = 'Que veux-tu corriger sur cette pose ?';
  const submit = 'Relancer avec cette correction';
  const firstForm = dialog().getByRole('button', { name: submit });
  await expect(firstForm).toBeDisabled();
  await dialog().getByLabel(label).fill(correction);
  await firstForm.click();
  await expect(dialog().getByText('Pose avant correction', { exact: true })).toBeVisible();
  const tasks = () => page.evaluate(async () => (await window.lunaria!.listImageTasks()).filter(task => task.kind === 'pose'));
  const second = (await tasks()).find(task => task.request.revision?.parentId === firstId)!;
  expect(second.request.instructions).toBe(correction);
  expect(second.request.codexModel).toBe('test-model');
  const jobFile = (id: string, name: string) => path.join(profile, 'pose-generations', id, name);
  expect(await fs.readFile(jobFile(second.job.id, 'reference.png'))).toEqual(await fs.readFile(jobFile(firstId, 'pose.png')));
  expect(await fs.readFile(jobFile(second.job.id, 'master.png'))).toEqual(await fs.readFile(jobFile(firstId, 'master.png')));
  await fs.copyFile(path.join(ART, corrected), path.join(profile, 'pose.png'));
  await release(second.job.id);
  await ready(second.job.id);
  await dialog().getByRole('button', { name: 'Réduire', exact: true }).click();

  await openCenter();
  await expect(center().locator('.image-task-card')).toHaveCount(2);
  await expect(center().getByText('Pose avant correction', { exact: true })).toBeVisible();
  await center().getByLabel(label).fill('Ferme un peu la bouche.');
  await center().getByRole('button', { name: submit }).click();
  await expect(center().locator('.image-task-card')).toHaveCount(3);
  const third = (await tasks()).find(task => task.request.revision?.parentId === second.job.id)!;
  expect(await fs.readFile(jobFile(third.job.id, 'reference.png'))).toEqual(await fs.readFile(jobFile(second.job.id, 'pose.png')));
  await center().getByRole('button', { name: 'Annuler la génération', exact: true }).click();
  await expect.poll(async () => (await tasks()).find(task => task.job.id === third.job.id)?.job.status).toBe('cancelled');

  await stop();
  await boot();
  await openCenter();
  await center().getByRole('button', { name: 'Relancer cette tâche', exact: true }).click();
  await expect(center().locator('.image-task-card')).toHaveCount(4);
  const retried = (await tasks()).find(task => task.request.revision?.parentId === second.job.id && task.job.id !== third.job.id)!;
  await fs.copyFile(path.join(library, current), path.join(profile, 'pose.png'));
  await release(retried.job.id);
  await ready(retried.job.id);
  await center().getByRole('button', { name: 'Utiliser cette pose dans le plan', exact: true }).click();
  await expect(center().getByText('Pose utilisée dans :')).toBeVisible();
  await center().getByRole('button', { name: 'Fermer', exact: true }).click();
  expect((await save()).shots[0].actors[0].asset).toContain(`/pose-${retried.job.id}.png`);
});

test('native Codex compares a transparent Radis pose with and without the current scene', async () => {
  test.skip(!live); test.setTimeout(900000);
  const instructions = 'Radis se tourne et tend la main droite vers le personnage à côté de lui.';
  await openPose();
  await dialog().getByLabel('Décris la pose souhaitée').fill(instructions);
  await dialog().getByRole('checkbox', { name: 'Tenir compte du plan actuel' }).check();
  await expect(dialog().getByAltText('Aperçu du plan actuel')).toBeVisible();
  await dialog().getByRole('button', { name: 'Générer la pose', exact: true }).click();
  const tasks = () => page.evaluate(async () => (await window.lunaria!.listImageTasks()).filter(task => task.kind === 'pose'));
  await expect.poll(async () => (await tasks()).length).toBe(1);
  const id = (await tasks())[0].job.id;
  await ready(id);
  await fs.copyFile(path.join(profile,'pose-generations',id,'scene.jpg'), path.join(captures,'pose-live-scene.jpg'));
  await page.screenshot({ path: path.join(captures,'pose-live-result.png') });
  const job = await page.evaluate(id => window.lunaria!.getPoseGeneration(id), id);
  await fs.copyFile(path.join(profile,'pose-generations',id,'pose.png'), path.join(captures,'radis-avec-plan.png'));
  await fs.writeFile(path.join(captures,'pose-live-job.json'), JSON.stringify(job,null,2));
  await dialog().getByRole('checkbox', { name: 'Tenir compte du plan actuel' }).uncheck();
  await dialog().getByRole('button', { name: 'Générer une autre proposition', exact: true }).click();
  await expect.poll(async () => (await tasks()).length).toBe(2);
  const comparison = (await tasks()).find(task => task.job.id !== id)!;
  await ready(comparison.job.id);
  await fs.copyFile(path.join(profile,'pose-generations',comparison.job.id,'pose.png'), path.join(captures,'radis-sans-plan.png'));
  await dialog().getByRole('button', { name: 'Utiliser cette pose dans le plan', exact: true }).click();
  await expect(dialog().getByText('Pose utilisée dans :')).toBeVisible();
  await dialog().getByRole('button', { name: 'Réduire', exact: true }).click();
  expect((await save()).shots[0].actors[0].asset).toContain('/poses/generated/pose-');
  await page.screenshot({ path: path.join(captures,'pose-live-applied.png') });
});
