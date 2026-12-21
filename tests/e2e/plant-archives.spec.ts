import { test, expect, _electron, type ElectronApplication } from '@playwright/test';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { seedProject } from '../fixtures/seed40.js';
import { fixturePresentation, PIXEL_PNG } from '../presentation-fixture.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

test('plant archives keep existing references and filter new choices across save and reopen', async () => {
  test.setTimeout(120000);
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'lunaria-plant-archives-'));
  const profile = path.join(dir, 'profile');
  const library = path.join(dir, 'library');
  const file = path.join(dir, 'archives.game.json');
  let app: ElectronApplication | undefined;
  try {
    await fs.mkdir(profile);
    await fs.mkdir(library);
    await fs.writeFile(path.join(library, 'pixel.png'), PIXEL_PNG);
    const project = fixturePresentation(seedProject(), 'library://pixel.png');
    const active = ['radish', 'rose', 'hazel', 'ivy', 'lavender'];
    for (const plant of project.balance.plants) {
      if (!active.includes(plant.id)) plant.archived = true;
    }
    project.levels[0].allowedPlants = ['radish', 'rose'];
    await fs.writeFile(file, JSON.stringify(project));
    await fs.writeFile(path.join(profile, 'settings.json'), JSON.stringify({ libraryRoot: library }));
    await fs.writeFile(path.join(profile, 'game-recents.json'), JSON.stringify([
      { path: file, title: project.title, updatedAt: new Date().toISOString() },
    ]));
    const env = Object.fromEntries(Object.entries(process.env).filter((e): e is [string, string] => typeof e[1] === 'string'));
    delete env.LUNARIA_DEV_URL;
    app = await _electron.launch({ args: [root], env: { ...env, LUNARIA_E2E: '1', LUNARIA_TEST_USER_DATA: profile } });
    const page = await app.firstWindow();
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.waitForURL('app://studio/index.html');
    await expect(page.locator('.studio-project-state')).toContainText('archives.game.json', { timeout: 30000 });
    await app.evaluate(({ dialog }, target) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [target] });
      dialog.showSaveDialog = async () => ({ canceled: false, filePath: target });
    }, file);
    const nav = page.locator('.studio-sections');
    const plants = nav.getByRole('button', { name: /^Plantes/ });
    const catalog = page.getByRole('complementary', { name: 'Catalogue des plantes' });
    const save = async () => {
      await page.locator('.studio-modebar').getByRole('button', { name: 'Enregistrer le projet' }).click();
      await expect(page.locator('.studio-project-state')).toContainText('Projet enregistré');
    };
    await plants.click();
    await expect(catalog.locator('button small')).toHaveText(active);
    await expect(catalog.getByRole('button', { name: 'Archives (20)' })).toBeVisible();
    await catalog.getByRole('button', { name: /^Radis/ }).click();
    await page.getByRole('button', { name: 'Archiver la plante' }).click();
    await expect(catalog.getByRole('button', { name: 'Archives (21)' })).toBeVisible();
    await expect(catalog.getByRole('button', { name: /^Radis/ })).toHaveCount(0);
    await nav.getByRole('button', { name: /^Niveaux/ }).click();
    await page.getByRole('button', { name: 'Plantes disponibles' }).click();
    const picker = page.locator('.gd-plant-picker');
    await expect(picker.getByLabel('Autoriser Radis')).toBeChecked();
    await expect(picker).toContainText('Radis (archivée)');
    await expect(picker.getByRole('checkbox')).toHaveCount(5);
    await page.getByRole('button', { name: 'Toutes', exact: true }).click();
    await expect(picker.locator('input:checked')).toHaveCount(5);
    await page.locator('.gd-level-list').getByRole('button', { name: '+ Créer un niveau' }).click();
    await page.getByRole('button', { name: 'Plantes disponibles' }).click();
    await expect(picker.getByLabel('Autoriser Radis')).toHaveCount(0);
    await expect(picker.getByRole('checkbox')).toHaveCount(4);
    await save();
    const saved = JSON.parse(await fs.readFile(file, 'utf8'));
    expect(saved.levels.find((l: {id:string}) => l.id === project.levels[0].id).allowedPlants).toEqual(active);
    expect(saved.balance.plants[0].archived).toBe(true);
    await page.getByRole('button', { name: 'Actions du fichier projet' }).click();
    await page.getByRole('button', { name: 'Ouvrir un projet…', exact: true }).click();
    await expect(page.locator('.gd-message')).toContainText('Projet ouvert.');
    await plants.click();
    await catalog.getByRole('button', { name: 'Archives (21)' }).click();
    await catalog.getByRole('searchbox').fill('radis');
    await catalog.getByRole('button', { name: /^Radis/ }).click();
    await page.getByRole('button', { name: 'Restaurer la plante' }).click();
    await expect(catalog.locator('button small')).toHaveText(active);
    await expect(catalog.getByRole('button', { name: 'Archives (20)' })).toBeVisible();
    await page.keyboard.press('Control+z');
    await expect(catalog.getByRole('button', { name: /^Radis/ })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Restaurer la plante' })).toBeVisible();
    await page.getByRole('button', { name: 'Restaurer la plante' }).click();
    await save();
    expect(JSON.parse(await fs.readFile(file, 'utf8')).balance.plants).toEqual(project.balance.plants);
    expect(errors).toEqual([]);
  } finally {
    if (app) {
      const child = app.process();
      const shutdown = async () => {
        await app.evaluate(({ app }) => { setTimeout(() => app.exit(0), 0); }).catch(() => undefined);
        await app.close().catch(() => undefined);
      };
      await Promise.race([shutdown(), new Promise<void>(resolve => setTimeout(resolve, 5000))]);
      if (child.exitCode === null) child.kill();
    }
    await fs.rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
});
