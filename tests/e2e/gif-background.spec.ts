import { test, expect, _electron, type ElectronApplication } from '@playwright/test';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { newCinematic, newShot } from '../../src/shared/model.js';
import { seedProject } from '../../src/shared/game/seed.js';
import { SAMPLE_GIF } from '../fixtures/gif.js';
import { readGifTiming } from '../../src/shared/gif.js';
import sharp from 'sharp';

test('imports the original GIF and advances its backdrop on the plan clock', async () => {
  test.setTimeout(60_000);
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'lunaria-gif-'));
  const library = path.join(dir, 'library'), profile = path.join(dir, 'profile');
  const source = path.join(dir, 'test.game.json'), gif = path.join(dir, 'quai-animé.gif');
  const destination = path.join(dir, 'jpg');
  await Promise.all([fs.mkdir(library), fs.mkdir(profile), fs.mkdir(destination), fs.writeFile(gif, SAMPLE_GIF)]);
  await fs.writeFile(path.join(profile, 'settings.json'), JSON.stringify({ libraryRoot: library }));
  const project = seedProject();
  const film = newCinematic();
  film.title = 'Quai animé';
  film.shots[0].duration = 8;
  project.cinematics = [film];
  await fs.writeFile(source, JSON.stringify(project));
  const env = { ...process.env, LUNARIA_E2E: '1', LUNARIA_TEST_USER_DATA: profile };
  delete env.LUNARIA_DEV_URL;
  let app: ElectronApplication | undefined;
  try {
    app = await _electron.launch({ args: [process.cwd()], env: env as Record<string, string> });
    const page = await app.firstWindow();
    await page.waitForURL('app://studio/index.html');
    await app.evaluate(({ dialog }, file) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [file] });
    }, source);
    await page.getByRole('button', { name: 'Actions du fichier projet' }).click();
    await page.getByRole('button', { name: 'Ouvrir un projet…', exact: true }).click();
    await expect(page.getByLabel('Titre de la cinématique')).toHaveValue(film.title);
    await app.evaluate(({ dialog }, file) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [file] });
    }, gif);
    await page.getByRole('button', { name: 'Importer un décor' }).click();
    const card = page.locator('[data-asset-ref="library://studio_imports/quai-anime.gif"]').last();
    await expect(card).toBeVisible();
    await card.dblclick();
    const canvas = page.getByTestId('scene').locator('canvas');
    const rgb = () => canvas.evaluate((el: HTMLCanvasElement) =>
      Array.from(el.getContext('2d')!.getImageData(8, 4, 1, 1).data).slice(0, 3));
    await expect.poll(rgb).toEqual([255, 0, 0]);
    await page.getByRole('button', { name: 'Enregistrer le projet', exact: true }).click();
    await expect.poll(async () => JSON.parse(await fs.readFile(source, 'utf8')).cinematics[0].shots[0].background.asset)
      .toBe('library://studio_imports/quai-anime.gif');
    expect(await fs.readdir(path.join(library, 'studio_imports'))).toEqual(['quai-anime.gif']);
    expect(await fs.readFile(path.join(library, 'studio_imports', 'quai-anime.gif'))).toEqual(SAMPLE_GIF);
    await page.getByTestId('play-from-current').click();
    await page.getByRole('button', { name: 'Pause', exact: true }).click();
    const paused = await rgb();
    await page.waitForTimeout(800);
    expect(await rgb()).toEqual(paused);
    await page.getByRole('button', { name: 'Reprendre', exact: true }).click();
    await expect.poll(rgb, { intervals: [25, 50, 75] }).not.toEqual(paused);
    await page.getByRole('button', { name: 'Quitter l’aperçu', exact: true }).click();
    await expect.poll(rgb).toEqual([255, 0, 0]);
    await app.evaluate(({ dialog }, folder) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
    }, destination);
    await page.getByRole('button', { name: 'Exporter en JPG' }).click();
    await expect(page.locator('.toast')).toContainText('1 JPG exporté');
    expect(await fs.readdir(destination)).toHaveLength(1);
  } finally {
    if (app) {
      await app.evaluate(({ BrowserWindow }) => { for (const window of BrowserWindow.getAllWindows()) window.destroy(); }).catch(() => {});
      await app.close();
    }
    await fs.rm(dir, { recursive: true, force: true });
  }
});


test('creates a GIF plan and applies a checked 20:9 extension as a separate media file', async ({}, testInfo) => {
  test.setTimeout(75_000);
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'lunaria-gif-plan-'));
  const library = path.join(dir, 'library'), profile = path.join(dir, 'profile');
  const source = path.join(dir, 'project.game.json'), gif = path.join(dir, 'quai.gif');
  const generated = path.join(profile, 'extension.png');
  await Promise.all([fs.mkdir(library), fs.mkdir(profile), fs.writeFile(gif, SAMPLE_GIF)]);
  await fs.writeFile(path.join(profile, 'settings.json'), JSON.stringify({ libraryRoot: library }));
  const existing = 'library://quai-large.gif';
  const green = { r: 0, g: 255, b: 0 };
  await sharp({ create: { width: 20, height: 9, channels: 3, background: green } }).png().toFile(generated);
  await sharp({ create: { width: 20, height: 9, channels: 3, background: green } }).gif().toFile(path.join(library, 'quai-large.gif'));

  const project = seedProject();
  const film = newCinematic();
  film.title = 'Plans du quai';
  film.shots[0].name = 'Avant le GIF';
  const next = newShot();
  next.name = 'Après le GIF';
  film.shots.push(next);
  project.cinematics = [film];
  await fs.writeFile(source, JSON.stringify(project));
  const env = { ...process.env, LUNARIA_E2E: '1', LUNARIA_TEST_USER_DATA: profile, LUNARIA_E2E_IMAGE_RESULT: generated };
  delete env.LUNARIA_DEV_URL;
  let app: ElectronApplication | undefined;
  try {
    app = await _electron.launch({ args: [process.cwd()], env: env as Record<string, string> });
    const page = await app.firstWindow();
    await page.waitForURL('app://studio/index.html');
    const pick = (file: string) => app!.evaluate(({ dialog }, pickPath) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [pickPath] });
    }, file);
    await pick(source);
    const open = async () => {
      await page.getByRole('button', { name: 'Actions du fichier projet' }).click();
      await page.getByRole('button', { name: 'Ouvrir un projet…', exact: true }).click();
      await expect(page.getByLabel('Titre de la cinématique')).toHaveValue(film.title);
    };
    await open();
    await page.getByRole('button', { name: 'Ajouter un plan', exact: true }).click();
    const modal = page.getByRole('dialog', { name: 'Créer un plan' });
    await modal.getByRole('button', { name: /^Plan GIF/ }).click();
    await modal.getByLabel('GIF de la bibliothèque').selectOption(existing);
    await expect(modal.getByText('Le GIF est au format 20:9.')).toBeVisible();
    await expect(modal.getByRole('button', { name: 'Adapter en 20:9 (IA)' })).toHaveCount(0);

    await pick(gif);
    await modal.getByRole('button', { name: 'Importer un fichier GIF…' }).click();
    await expect(modal.getByText(/16 × 9 px · 1,1 s par cycle/)).toBeVisible();
    await expect(modal.getByText(/ne correspond pas au format téléphone 20:9/)).toBeVisible();
    await modal.getByRole('button', { name: 'Adapter en 20:9 (IA)' }).click();
    await expect(modal.getByText('Version adaptée · 20 × 9 px')).toBeVisible();
    const adaptedPreview = modal.getByAltText('Aperçu du GIF adapté');
    await expect.poll(() => adaptedPreview.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(20);
    const originals = path.join(library, 'studio_imports');
    expect(await fs.readdir(originals)).toEqual(['quai.gif']);
    await testInfo.attach('Aperçus GIF original et adapté', { body: await modal.screenshot(), contentType: 'image/png' });

    await modal.getByRole('button', { name: 'Créer avec le GIF adapté' }).click();
    await expect(modal).toBeHidden();
    await page.getByRole('button', { name: 'Enregistrer le projet', exact: true }).click();
    const readFilm = async () => JSON.parse(await fs.readFile(source, 'utf8')).cinematics[0] as typeof film;
    await expect.poll(async () => (await readFilm()).shots.length).toBe(3);
    const [before, inserted, after] = (await readFilm()).shots;
    expect(before.id).toBe(film.shots[0].id);
    expect(after.id).toBe(next.id);
    expect(inserted.duration).toBe(1.1);
    expect(inserted.endAdvance).toBe('auto');
    expect(inserted.background.asset).toMatch(/^library:\/\/studio_imports\/quai-20x9-[a-f\d]{8}\.gif$/);
    expect(await fs.readFile(path.join(originals, 'quai.gif'))).toEqual(SAMPLE_GIF);
    const candidatePath = path.join(library, inserted.background.asset!.replace('library://', ''));
    const output = await fs.readFile(candidatePath);
    expect(readGifTiming(output)).toEqual({ ...readGifTiming(SAMPLE_GIF), width: 20 });
    const frames = await sharp(output, { animated: true }).ensureAlpha().raw().toBuffer();
    const rgb = (x: number, y: number, frame: number) => [...frames.subarray(4 * (frame * 20 * 9 + y * 20 + x), 4 * (frame * 20 * 9 + y * 20 + x) + 3)];
    expect(rgb(0, 4, 0)).toEqual([0, 255, 0]);
    expect(rgb(0, 4, 1)).toEqual([0, 255, 0]);
    expect(rgb(10, 4, 0)).toEqual([255, 0, 0]);
    expect(rgb(10, 4, 1)).toEqual([0, 0, 255]);

    await pick(source);
    await open();
    await page.getByTestId('shot-card-1').click();
    await page.getByTestId('play-from-current').click();
    await expect(page.locator('.canvas-topline')).toContainText('Plan 02 / 3');
    await expect(page.locator('.canvas-topline')).toContainText('Plan 03 / 3');
  } finally {
    if (app) {
      await app.evaluate(({ BrowserWindow }) => { for (const window of BrowserWindow.getAllWindows()) window.destroy(); }).catch(() => undefined);
      await app.close();
    }
    await fs.rm(dir, { recursive: true, force: true });
  }
});
