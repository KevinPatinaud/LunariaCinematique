import { test, expect, _electron, type ElectronApplication, type Page } from '@playwright/test';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { seedProject } from '../../src/shared/game/seed.js';
import { newLevel } from '../../src/shared/game/types.js';
import { fixturePresentation, PIXEL_PNG } from '../presentation-fixture.js';
import { ensureCampaign } from '../../src/shared/game/campaign.js';
import { newCinematic, type AssetRef } from '../../src/shared/model.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEPLOY_BUTTON = 'Builder et Déployer sur le téléphone connecté';

test('missing library assets block delivery from Cinématiques mode, open the affected animation, and recover from game/LunariaArtLibrary in one click', async () => {
  test.setTimeout(90000);
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'lunaria-missing-asset-e2e-'));
  const game = path.join(temp, 'repository', 'game');
  const library = path.join(temp, 'library');
  const profile = path.join(temp, 'profile');
  const file = path.join(temp, 'lunaria.game.json');
  const godot = path.join(temp, 'fake-godot.exe');
  const sheetRelative = '03_enemies/sac plastique/animations/plastic_bag_locomotion_sheet_v01.png';
  const sheetRef: AssetRef = `library://${sheetRelative}`;

  let app: ElectronApplication | undefined;
  let page: Page | undefined;
  try {
    await fs.mkdir(library, { recursive: true });
    await fs.mkdir(profile, { recursive: true });
    for (const folder of ['content/design', 'app/controllers', 'domain/logic', 'domain/presentation']) {
      await fs.mkdir(path.join(game, folder), { recursive: true });
    }
    for (const marker of ['project.godot', 'app/controllers/campaign_flow.gd', 'domain/logic/event_runtime.gd', 'domain/presentation/animation_registry.gd']) {
      await fs.writeFile(path.join(game, marker), 'marker');
    }
    await fs.writeFile(path.join(game, 'content/design/game_content.json'), '{}');
    await fs.writeFile(
      path.join(game, 'export_presets.cfg'),
      '[preset.0]\nplatform="Android"\n[preset.0.options]\npackage/unique_name="com.savelunaria.game"\n',
    );
    await fs.writeFile(godot, 'fake');
    await fs.writeFile(path.join(library, 'pixel.png'), PIXEL_PNG);
    // Simulate the exact incident: sheet exists in game/LunariaArtLibrary, missing from source library.
    const gameSheetPath = path.join(game, 'LunariaArtLibrary', ...sheetRelative.split('/'));
    await fs.mkdir(path.dirname(gameSheetPath), { recursive: true });
    await fs.writeFile(gameSheetPath, PIXEL_PNG);

    const project = fixturePresentation(seedProject(), 'library://pixel.png');
    const level = newLevel(['radish', 'rose'], 'plastic_bag');
    level.title = 'Niveau de contrôle';
    project.levels = [level];
    project.campaign = undefined;
    ensureCampaign(project);
    const bagAnim = project.presentation!.animations.find((a) => a.ownerSpeciesId === 'plastic_bag')!;
    bagAnim.frames = [{ asset: sheetRef, duration: 0.25 }];
    const film = newCinematic();
    film.id = 'CIN_CHECK';
    film.title = 'Scène de contrôle';
    film.shots[0].background.asset = 'library://pixel.png';
    project.cinematics = [film];
    project.campaign!.cinematics = [{ id: 'film_check', title: film.title, file: 'check.json', documentId: film.id }];
    project.campaign!.steps.unshift({ id: 'step_check', kind: 'cinematic', cinematicId: 'film_check', skippable: true });

    await fs.writeFile(file, JSON.stringify(project));
    await fs.writeFile(path.join(profile, 'settings.json'), JSON.stringify({ libraryRoot: library }));
    await fs.writeFile(path.join(profile, 'game-preview.json'), JSON.stringify({ gameRoot: game, godotPath: godot }));
    await fs.writeFile(
      path.join(profile, 'game-recents.json'),
      JSON.stringify([{ path: file, title: project.title, updatedAt: new Date().toISOString() }]),
    );

    const env = { ...process.env, LUNARIA_E2E: '1', LUNARIA_TEST_USER_DATA: profile };
    delete (env as NodeJS.ProcessEnv).LUNARIA_DEV_URL;
    app = await _electron.launch({ args: [ROOT], env: env as Record<string, string> });
    page = await app.firstWindow();
    await page.waitForURL('app://studio/index.html');
    await page.setViewportSize({ width: 1280, height: 800 });

    // Even in Cinématiques mode, Publier immediately flags the missing enemy animation sheet.
    await expect(page.locator('.gd-delivery-badge')).toBeVisible();
    await page.locator('.gd-delivery > summary').click();
    await expect(page.getByRole('button', { name: DEPLOY_BUTTON, exact: true })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Publier la campagne', exact: true })).toBeDisabled();
    await page.getByRole('button', { name: /1 point à corriger avant de continuer/ }).click();

    const dialog = page.getByRole('dialog', { name: 'Vérifier le projet' });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('plastic_bag_locomotion_sheet_v01.png');
    const recovery = dialog.getByRole('region', { name: 'Restaurer les ressources manquantes' });
    await expect(recovery).toBeVisible();
    await expect(recovery).toContainText('1 ressource récupérable depuis la copie du jeu');

    // Clicking the issue opens the owning species' animation editor directly.
    await dialog.getByRole('button', { name: /plastic_bag_locomotion_sheet_v01\.png/ }).click();
    await expect(dialog).not.toBeVisible();
    await expect(page.getByRole('heading', { name: /Animations et sons de Sac Plastique/ })).toBeVisible();

    // Reopen Vérifier le projet and restore the missing sheet in one click.
    await page.locator('.gd-footer button.gd-error').click();
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Restaurer 1 ressource dans la bibliothèque', exact: true }).click();
    await expect(page.locator('.gd-message')).toContainText('1 ressource restaurée dans la bibliothèque');
    await expect(dialog).toContainText('Aucune erreur détectée');
    await dialog.getByRole('button', { name: 'Fermer', exact: true }).click();

    // The file is physically restored in the source library and Android deployment succeeds.
    const restoredPath = path.join(library, ...sheetRelative.split('/'));
    expect(await fs.readFile(restoredPath)).toEqual(PIXEL_PNG);
    await expect(page.locator('.gd-delivery-badge')).toHaveCount(0);
    await page.locator('.gd-delivery > summary').click();
    await expect(page.getByRole('button', { name: DEPLOY_BUTTON, exact: true })).toBeEnabled();
    await page.getByRole('button', { name: DEPLOY_BUTTON, exact: true }).click();
    await page.getByRole('button', { name: 'Synchroniser et déployer sur le téléphone' }).click();
    await expect(page.getByRole('region', { name: 'Suivi du déploiement Android' })).toContainText('Lunaria installé et lancé');

    // Live deletion outside the Studio triggers immediate detection and disables delivery again.
    await fs.unlink(restoredPath);
    await expect(page.locator('.gd-delivery-badge')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('.gd-message')).toContainText('a disparu de la bibliothèque');
  } finally {
    await app?.close();
    await fs.rm(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
});
