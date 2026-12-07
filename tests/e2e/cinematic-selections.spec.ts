import { test, expect, _electron, type ElectronApplication, type Page } from '@playwright/test';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { prepareCinematic } from '../../src/shared/geometry.js';
import { newCinematic, type Cinematic } from '../../src/shared/model.js';
import { seedProject } from '../../src/shared/game/seed.js';
import type { GameProject } from '../../src/shared/game/types.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

test('sélection par cinématique dans le menu de gauche : repérage, retrait, changement de dossier, isolation et persistance', async ({}, testInfo) => {
  test.setTimeout(90000);
  const errors: string[] = [];
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'lunaria-cinematic-sel-e2e-'));
  const library = path.join(temp, 'library');
  const projectFile = path.join(temp, 'selection-test.game.json');
  let app: ElectronApplication | undefined;

  try {
    await fs.cp(path.join(ROOT, 'example-library'), library, { recursive: true });
    // Create two distinct folders with clear environment images so we can verify cross-folder persistence.
    const gareDir = path.join(library, '01_europe/quartier_ferroviaire');
    const serreDir = path.join(library, '01_europe/lunaria/interieur_serre');
    await fs.mkdir(gareDir, { recursive: true });
    const sampleBg = path.join(serreDir, 'greenhouse_aisle_wide_variant_v01.png');
    await fs.copyFile(sampleBg, path.join(gareDir, 'gare_quai_01.png'));
    await fs.copyFile(sampleBg, path.join(gareDir, 'gare_quai_02.png'));

    const usedBg = 'library://01_europe/quartier_ferroviaire/gare_quai_01.png' as const;
    const candidateBg = 'library://01_europe/quartier_ferroviaire/gare_quai_02.png' as const;
    const serreBg = 'library://01_europe/lunaria/interieur_serre/greenhouse_aisle_wide_variant_v01.png' as const;

    const film1: Cinematic = newCinematic();
    film1.id = 'CIN_GARE';
    film1.title = '9 - Gare Radis à soif';
    film1.shots[0].name = 'Plan 01 Gare';
    film1.shots[0].background.asset = usedBg;

    const film2: Cinematic = newCinematic();
    film2.id = 'CIN_SERRE';
    film2.title = '10 - Retour à la serre';
    film2.shots[0].name = 'Plan 01 Serre';
    film2.shots[0].background.asset = serreBg;

    const project = seedProject();
    project.title = 'Test sélection cinématique';
    project.cinematics = [prepareCinematic(film1), prepareCinematic(film2)];
    await fs.writeFile(projectFile, JSON.stringify(project, null, 2));

    const profile = path.join(temp, 'profile');
    await fs.mkdir(profile, { recursive: true });
    await fs.writeFile(path.join(profile, 'settings.json'), JSON.stringify({ libraryRoot: library }));

    const env = Object.fromEntries(
      Object.entries(process.env).filter((entry): entry is [string, string] => typeof entry[1] === 'string'),
    );
    delete env.LUNARIA_DEV_URL;

    app = await _electron.launch({ args: [ROOT], env: { ...env, LUNARIA_E2E: '1', LUNARIA_TEST_USER_DATA: profile } });
    const page: Page = await app.firstWindow();
    page.on('pageerror', e => errors.push(e.message));
    await page.waitForURL('app://studio/index.html');
    await expect(page.getByRole('navigation', { name: 'Navigation du Studio' })).toBeVisible();

    await app.evaluate(({ dialog }, file) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [file] });
      dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false });
    }, projectFile);

    await page.getByRole('button', { name: 'Actions du fichier projet' }).click();
    await page.getByRole('button', { name: 'Ouvrir un projet…', exact: true }).click();
    await expect(page.getByLabel('Titre de la cinématique')).toHaveValue('9 - Gare Radis à soif');

    const panel = page.getByLabel('Bibliothèque de ressources');
    const selectionSection = panel.locator('[data-section="cinematic-selection"]');
    const allGrid = panel.locator('[data-section="library-all"]');

    // 1. The image already used in Plan 01 appears automatically in the top section with its shot badge.
    await expect(selectionSection).toBeVisible();
    await expect(selectionSection.locator('.asset-card')).toHaveCount(1);
    await expect(selectionSection.locator(`[data-asset-ref="${usedBg}"]`)).toBeVisible();
    await expect(selectionSection.locator('.asset-used-badge')).toHaveText('1 plan');

    // 2. Pin another image from the main library grid -> appears immediately in the top section.
    const candidateTile = allGrid.locator('.asset-tile').filter({ has: page.locator(`[data-asset-ref="${candidateBg}"]`) });
    const candidatePin = candidateTile.locator('.asset-cinematic-pin');
    await candidateTile.hover();
    await expect(candidatePin).toHaveCSS('opacity', '1');
    // Verify pin button never overlaps top-right actions even on S (small) tiles.
    const pinBoxS = (await candidatePin.boundingBox())!;
    const favBoxS = (await candidateTile.locator('.asset-favorite').boundingBox())!;
    expect(pinBoxS.y).toBeGreaterThanOrEqual(favBoxS.y + favBoxS.height);
    await candidatePin.click();

    await expect(candidatePin).toHaveAttribute('aria-pressed', 'true');
    await expect(selectionSection.locator('.asset-card')).toHaveCount(2);
    await expect(selectionSection.locator(`[data-asset-ref="${candidateBg}"]`)).toBeVisible();

    // 3. Navigate into another folder ("Intérieur de la serre") -> top selection remains visible!
    await panel.getByRole('button', { name: 'Choisir un dossier' }).click();
    await panel.locator('.folder-popover').getByLabel('Filtrer les dossiers').fill('serre');
    await panel.locator('.folder-popover .folder-name', { hasText: 'Intérieur de la serre' }).click();

    await expect(selectionSection.locator('.asset-card')).toHaveCount(2);
    await expect(selectionSection.locator(`[data-asset-ref="${candidateBg}"]`)).toBeVisible();

    // Capture screenshot of the left sidebar showing both sections cleanly (in M size as well as S).
    await panel.getByRole('button', { name: 'Vignettes moyennes', exact: true }).click();
    const shotPath = testInfo.outputPath('library-cinematic-selection-m.png');
    await panel.screenshot({ path: shotPath });
    await testInfo.attach('library-cinematic-selection', { path: shotPath, contentType: 'image/png' });
    await panel.getByRole('button', { name: 'Vignettes petites', exact: true }).click();

    // 4. Verify list view has no overlapping action buttons on pinned tiles.
    await panel.getByRole('button', { name: 'Vue en liste', exact: true }).click();
    const listTile = selectionSection.locator('.asset-tile').first();
    await listTile.hover();
    const listPinBox = (await listTile.locator('.asset-cinematic-pin').boundingBox())!;
    const listFavBox = (await listTile.locator('.asset-favorite').boundingBox())!;
    expect(listPinBox.x + listPinBox.width).toBeLessThanOrEqual(listFavBox.x);
    await panel.getByRole('button', { name: 'Vue en grille', exact: true }).click();

    // 5. Remove the used image from the top section -> leaves the selection WITHOUT removing it from Plan 01!
    const usedSelectionTile = selectionSection.locator('.asset-tile').filter({ has: page.locator(`[data-asset-ref="${usedBg}"]`) });
    await usedSelectionTile.locator('.asset-cinematic-pin').click();
    await expect(selectionSection.locator('.asset-card')).toHaveCount(1);
    await expect(selectionSection.locator(`[data-asset-ref="${usedBg}"]`)).toHaveCount(0);

    // 6. Remove the pinned image too -> section becomes empty with helpful hint.
    await selectionSection.locator('.asset-cinematic-pin').click();
    await expect(selectionSection.locator('.asset-card')).toHaveCount(0);
    await expect(selectionSection).toContainText('Épingle une vignette');

    // 7. Undo restores the pinned image, then restore used image by re-pinning from all folders.
    await page.keyboard.press('Control+z');
    await expect(selectionSection.locator('.asset-card')).toHaveCount(1);
    await expect(selectionSection.locator(`[data-asset-ref="${candidateBg}"]`)).toBeVisible();

    // 8. Switch to the second cinematic -> completely isolated selection!
    await page.getByRole('button', { name: 'Cinématique du projet' }).click();
    await page.getByRole('region', { name: 'Choisir une cinématique' })
      .getByRole('button', { name: '10 - Retour à la serre', exact: true }).click();
    await expect(page.getByLabel('Titre de la cinématique')).toHaveValue('10 - Retour à la serre');
    await expect(selectionSection.locator('.asset-card')).toHaveCount(1);
    await expect(selectionSection.locator(`[data-asset-ref="${serreBg}"]`)).toBeVisible();

    // 9. Save project, verify JSON on disk, reload via "Ouvrir un projet…", verify persistence & shot integrity!
    await page.getByRole('button', { name: 'Enregistrer le projet', exact: true }).click();
    await expect(page.locator('.studio-project-state')).toContainText('Projet enregistré');
    const saved = JSON.parse(await fs.readFile(projectFile, 'utf8')) as GameProject;
    expect(saved.cinematicSelections).toEqual([
      { id: 'CIN_GARE', pinned: [candidateBg], hidden: [usedBg] },
    ]);
    // Plan 01 of CIN_GARE still keeps its background untouched!
    expect(saved.cinematics?.find(f => f.id === 'CIN_GARE')?.shots[0].background.asset).toBe(usedBg);

    await page.getByRole('button', { name: 'Actions du fichier projet' }).click();
    await page.getByRole('button', { name: 'Ouvrir un projet…', exact: true }).click();
    await expect(page.getByLabel('Titre de la cinématique')).toHaveValue('9 - Gare Radis à soif');
    await expect(selectionSection.locator('.asset-card')).toHaveCount(1);
    await expect(selectionSection.locator(`[data-asset-ref="${candidateBg}"]`)).toBeVisible();
  } finally {
    if (app) {
      await app.evaluate(({ BrowserWindow }) => {
        for (const win of BrowserWindow.getAllWindows()) win.destroy();
      }).catch(() => undefined);
      await app.close().catch(() => undefined);
    }
    await fs.rm(temp, { recursive: true, force: true });
    expect(errors).toEqual([]);
  }
});
