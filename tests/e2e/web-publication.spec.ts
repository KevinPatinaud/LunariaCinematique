import { test, expect, _electron } from '@playwright/test';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { seedProject } from '../fixtures/seed40.js';
import { fixturePresentation, PIXEL_PNG } from '../presentation-fixture.js';

const studio = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

test('Studio only offers game deliveries and cannot publish to the website', async () => {
  test.setTimeout(60000);
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'lunaria-web-e2e-'));
  const file = path.join(profile, 'project.game.json');
  const library = path.join(profile, 'library');
  await fs.mkdir(library);
  await fs.writeFile(path.join(library, 'pixel.png'), PIXEL_PNG);
  await fs.writeFile(path.join(profile, 'settings.json'), JSON.stringify({ libraryRoot: library }));
  const project = fixturePresentation(seedProject(), 'library://pixel.png');
  await fs.writeFile(file, JSON.stringify(project));
  // An old preference must not reactivate the retired delivery.
  await fs.writeFile(path.join(profile, 'web-publication.json'), JSON.stringify({ website: path.join(profile, 'LunariaWebsite') }));
  const env = { ...process.env, LUNARIA_E2E: '1', LUNARIA_TEST_USER_DATA: profile };
  delete env.LUNARIA_DEV_URL;
  const app = await _electron.launch({ args: [studio], env: env as Record<string, string> });
  try {
    const page = await app.firstWindow();
    await page.waitForURL('app://studio/index.html');
    await app.evaluate(({ dialog }, projectFile) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [projectFile] });
      dialog.showMessageBox = async () => ({ response: 0, checkboxChecked: false });
    }, file);
    await page.locator('.studio-modebar').getByRole('button', { name: 'Niveaux', exact: true }).click();
    await page.getByRole('button', { name: 'Actions du fichier projet' }).click();
    await page.getByRole('button', { name: 'Ouvrir un projet…', exact: true }).click();
    const status = page.locator('.gd-message');
    await expect(status).toContainText('Projet ouvert');
    const menu = page.locator('.gd-delivery');
    await menu.locator('summary').click();
    for (const name of ['Publier la campagne', 'Exporter pour PC', 'Exporter pour Android']) {
      await expect(menu.getByRole('button', { name, exact: true })).toBeVisible();
    }
    await expect(menu.getByRole('button', { name: /web|savelunaria/i })).toHaveCount(0);
    const capabilities = await page.evaluate(() => Object.keys(Reflect.get(window, 'lunariaGame')));
    expect(capabilities).toContain('preparePublish');
    expect(capabilities).not.toContain('publishWeb');
  } finally {
    await app.close();
    await fs.rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});
