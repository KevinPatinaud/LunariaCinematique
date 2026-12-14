import { _electron, expect, test, type ElectronApplication } from '@playwright/test';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { DEFAULT_STARTUP_IMAGE } from '../../src/shared/game/startupScreen.js';
import { emptyProject } from '../../src/shared/projectSession.js';
import { PIXEL_PNG } from '../presentation-fixture.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

test('configure, preview and save an annual startup illustration', async ({}, info) => {
  test.setTimeout(120000);
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'lunaria-startup-e2e-'));
  const library = path.join(dir, 'library');
  const profile = path.join(dir, 'profile');
  const projectFile = path.join(dir, 'lunaria.game.json');
  const summer = '05_environments/01_europe/ete.png';
  const compatible = '05_environments/01_europe/panorama.png';
  const source = path.join(dir, 'illustration.webp');
  const candidate = path.join(profile, 'candidate.png');
  let app: ElectronApplication | undefined;
  try {
    await fs.mkdir(profile);
    for (const relative of [DEFAULT_STARTUP_IMAGE.slice(10), summer]) {
      const file = path.join(library, relative);
      await fs.mkdir(path.dirname(file), { recursive: true });
      await fs.writeFile(file, PIXEL_PNG);
    }
    const background = '#356145';
    const summerPixels = Buffer.alloc(1774 * 887 * 3);
    for (let y = 0; y < 887; y++) {
      for (let x = 0; x < 1774; x++) {
        summerPixels.set([x % 205 + 40, y % 179 + 55, (x + y) % 150 + 70], (y * 1774 + x) * 3);
      }
    }
    const summerSource = await sharp(summerPixels, { raw: { width: 1774, height: 887, channels: 3 } }).png().toBuffer();
    await fs.writeFile(path.join(library, summer), summerSource);
    const original = await sharp({ create: { width: 1774, height: 887, channels: 3, background } }).webp().toBuffer();
    await fs.writeFile(source, original);
    await sharp({ create: { width: 2000, height: 900, channels: 3, background } }).png().toFile(path.join(library, compatible));
    await sharp({ create: { width: 2001, height: 900, channels: 3, background } }).png().toFile(candidate);
    await fs.writeFile(path.join(profile, 'settings.json'), JSON.stringify({ libraryRoot: library }));
    const env: NodeJS.ProcessEnv = {
      ...process.env, LUNARIA_E2E: '1', LUNARIA_TEST_USER_DATA: profile, LUNARIA_E2E_IMAGE_RESULT: candidate,
    };
    delete env.LUNARIA_DEV_URL;
    app = await _electron.launch({ args: [ROOT], env: env as Record<string, string> });
    const page = await app.firstWindow();
    page.setDefaultTimeout(15000);
    await page.waitForURL('app://studio/index.html');
    await app.evaluate(({ dialog }, files) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath: files.projectFile });
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [files.source] });
    }, { projectFile, source });

    await page.getByRole('button', { name: 'Plus de sections et options avancées' }).click();
    await page.getByRole('button', { name: /Écran de démarrage.*Illustrations/ }).click();
    await expect(page.getByRole('heading', { name: 'Écran de démarrage' })).toBeVisible();
    const date = page.getByLabel('Date de l’aperçu');
    const preview = page.locator('.gd-startup-preview');
    const previewAsset = preview.locator('figcaption span').first();
    const apply = page.getByRole('button', { name: 'Appliquer au projet' });
    await expect(previewAsset).toHaveText('Illustration Lunaria intégrée');
    const addPeriod = page.getByRole('button', { name: 'Ajouter une période' });
    await date.fill('2029-06-21');
    await addPeriod.click();
    const addedPeriod = page.getByRole('region', { name: 'Le 21 juin' });
    await expect(addedPeriod.getByLabel('Jour · Début')).toBeFocused();
    await expect(addedPeriod).toContainText('Choisis une image PNG, JPEG ou WebP pour cette période (Le 21 juin).');
    await expect(preview.getByRole('status')).toContainText('Aperçu du calendrier appliqué');
    await expect(preview.locator('img')).toBeVisible();
    await expect(apply).toBeDisabled();
    await addedPeriod.getByLabel('Mois · Fin').selectOption('9');
    const period = page.getByRole('region', { name: 'Du 21 juin au 21 septembre' });
    await period.getByRole('button', { name: 'Choisir l’image de la période' }).click();
    const picker = page.getByRole('dialog', { name: /Bibliothèque d’images/ });
    await picker.locator(`[data-asset-ref="library://${summer}"]`).dblclick();
    const format = page.getByRole('dialog', { name: 'Adapter l’image de démarrage' });
    await expect(format).toContainText('1774 × 887 px');
    await expect(format.getByRole('button', { name: 'Utiliser l’original' })).toHaveCount(0);
    const crop = page.getByRole('dialog', { name: 'Recadrer en 20:9' });
    await format.getByRole('button', { name: 'Recadrer en 20:9' }).click();
    await expect(crop.getByLabel('Dimensions de la copie')).toHaveText('1760 × 792 px');
    await crop.getByRole('button', { name: 'Retour' }).click();
    await expect(format).toBeVisible();
    expect(await fs.readdir(path.join(library, 'studio_generated', 'startup')).catch(() => [])).toEqual([]);
    await format.getByRole('button', { name: 'Recadrer en 20:9' }).click();
    const stage = crop.getByRole('group', { name: 'Cadre de recadrage' });
    const validPreview = crop.getByRole('img', { name: 'Aperçu de la copie recadrée' });
    await stage.focus();
    await stage.press('Shift+ArrowDown');
    await expect(validPreview).toHaveAttribute('viewBox', '7 58 1760 792');
    await stage.press('Control+z');
    await expect(validPreview).toHaveAttribute('viewBox', '7 48 1760 792');
    await crop.getByRole('button', { name: 'Rétablir', exact: true }).click();
    await expect(validPreview).toHaveAttribute('viewBox', '7 58 1760 792');
    await crop.getByRole('button', { name: 'Réinitialiser' }).click();
    const handle = (await stage.locator('circle').nth(4).boundingBox())!;
    await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
    await page.mouse.down();
    await page.mouse.move(handle.x - 55, handle.y - 28, { steps: 5 });
    await page.mouse.up();
    await expect(crop.getByLabel('Dimensions de la copie')).not.toHaveText('1760 × 792 px');
    for (const [label, value] of [['Largeur (px)', '1200'], ['X (px)', '77'], ['Y (px)', '123']]) {
      await crop.getByLabel(label, { exact: true }).fill(value);
      await crop.getByLabel(label, { exact: true }).press('Enter');
    }
    await expect(validPreview).toHaveAttribute('viewBox', '77 123 1200 540');
    await crop.screenshot({ path: info.outputPath('recadrage-20x9.png') });
    await crop.getByRole('button', { name: 'Créer et utiliser la copie' }).click();
    await expect(crop).not.toBeVisible();
    const cropDir = 'studio_generated/startup';
    const croppedSummer = `${cropDir}/${(await fs.readdir(path.join(library, cropDir)))[0]}`;
    const summerCopy = await sharp(path.join(library, croppedSummer)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    expect([summerCopy.info.width, summerCopy.info.height]).toEqual([1200, 540]);
    expect(summerCopy.data).toEqual(await sharp(summerSource).extract({ left: 77, top: 123, width: 1200, height: 540 }).raw().toBuffer());
    expect(await fs.readFile(path.join(library, summer))).toEqual(summerSource);
    for (const value of ['2027-06-21', '2028-09-21', '2029-07-14']) {
      await date.fill(value);
      await expect(previewAsset).toHaveAttribute('title', croppedSummer);
    }
    await date.fill('2029-09-22');
    await expect(previewAsset).toHaveText('Illustration Lunaria intégrée');
    await date.fill('2029-07-14');
    await page.screenshot({ path: info.outputPath('ecran-demarrage.png') });

    await test.step('Appliquer le calendrier au projet en cours', async () => {
      await apply.click();
      await expect(apply).toBeDisabled();
      await expect(date).toHaveValue('2029-07-14');

      await addPeriod.click();
      const secondPeriod = page.getByRole('region', { name: 'Le 14 juillet' });
      await expect(secondPeriod).toContainText('Aucune image choisie');
      await expect(secondPeriod).not.toContainText('Entièrement masquée');
      await expect(previewAsset).toHaveAttribute('title', croppedSummer);
      await page.getByRole('button', { name: 'Annuler les modifications' }).click();
      await expect(secondPeriod).not.toBeVisible();
      await expect(preview.getByRole('status')).not.toBeVisible();
    });

    await test.step('Choisir une image déjà au format 20:9', async () => {
      await page.getByRole('button', { name: 'Choisir l’image par défaut' }).click();
      await picker.locator(`[data-asset-ref="library://${summer}"]`).dblclick();
      await format.getByRole('button', { name: 'Choisir une autre image' }).click();
      await picker.locator(`[data-asset-ref="library://${compatible}"]`).dblclick();
      const defaultImage = page.getByRole('region', { name: 'Image par défaut' });
      await expect(defaultImage.getByTitle(compatible)).toBeVisible();
      await expect(format).not.toBeVisible();
      await expect(preview.locator('img')).toHaveCSS('aspect-ratio', '20 / 9');
    });

    await test.step('Importer un WebP et affecter sa variante 20:9 à la période', async () => {
      await period.getByRole('button', { name: 'Choisir l’image de la période' }).click();
      await picker.getByRole('button', { name: 'Importer des fichiers…' }).click();
      await expect(format).toContainText('1774 × 887 px');
      await format.screenshot({ path: info.outputPath('adaptation-demarrage.png') });
      await format.getByRole('button', { name: 'Adapter en 20:9 avec l’IA' }).click();
      const tasks = page.getByRole('dialog', { name: 'Tâches et résultats' });
      await expect(tasks.getByRole('heading', { name: 'Démarrage · Du 21 juin au 21 septembre' })).toBeVisible();
      await expect(tasks.getByAltText('Image de référence de la tâche')).toHaveJSProperty('naturalWidth', 1774);
      const proposal = tasks.getByAltText('Proposition de la tâche');
      await expect(proposal).toHaveJSProperty('naturalWidth', 2000);
      await expect(proposal).toHaveJSProperty('naturalHeight', 900);
      const id = new URL((await proposal.getAttribute('src'))!).pathname.split('/')[1];
      const taskFolder = path.join(profile, 'background-corrections', id);
      const { width, height } = await sharp(path.join(taskFolder, 'core.png')).metadata();
      expect([width, height]).toEqual([1774, 887]);
      const canvas = await sharp(path.join(taskFolder, 'canvas.png')).raw().toBuffer({ resolveWithObject: true });
      expect([canvas.info.width, canvas.info.height, canvas.data[3]]).toEqual([1980, 891, 0]);

      await tasks.getByRole('button', { name: 'Fermer' }).click();
      await page.getByRole('navigation', { name: 'Navigation du Studio' }).getByRole('button', { name: /^Niveaux/ }).click();
      await page.getByRole('button', { name: /Tâches et résultats/ }).click();
      await tasks.getByRole('button', { name: 'Utiliser cette version' }).click();
      await expect(tasks).not.toBeVisible();
      const variant = `studio_generated/startup/startup-${id}-20x9.png`;
      await date.fill('2029-07-14');
      await expect(previewAsset).toHaveAttribute('title', variant);
      expect(await fs.readFile(source)).toEqual(original);
      expect(await fs.readFile(path.join(library, 'studio_imports/illustration.webp'))).toEqual(original);
      await expect.poll(async () => (await sharp(path.join(library, variant)).metadata()).height).toBe(900);

      await page.getByRole('button', { name: 'Appliquer au projet' }).click();
      await page.getByRole('button', { name: 'Enregistrer le projet', exact: true }).click();
      await expect.poll(async () => JSON.parse(await fs.readFile(projectFile, 'utf8').catch(() => '{}')).startupScreen).toEqual({
        image: 'library://' + compatible,
        periods: [{ start: '06-21', end: '09-21', image: 'library://' + variant }],
      });
      await expect(page.locator('.studio-project-state')).toContainText('Projet enregistré');
    });

    await test.step('Recadrer le WebP importé pour l’image par défaut', async () => {
      await page.getByRole('button', { name: 'Choisir l’image par défaut' }).click();
      await picker.locator('[data-asset-ref="library://studio_imports/illustration.webp"]').dblclick();
      await format.getByRole('button', { name: 'Recadrer en 20:9' }).click();
      await crop.getByRole('button', { name: 'Pivoter à droite' }).click();
      await crop.getByLabel('Angle (°)', { exact: true }).fill('6.5');
      await crop.getByLabel('Angle (°)', { exact: true }).press('Enter');
      const box = (await validPreview.getAttribute('viewBox'))!.split(' ').map(Number);
      expect(box[2] * 9).toBe(box[3] * 20);
      await crop.getByRole('button', { name: 'Créer et utiliser la copie' }).click();
      await expect(crop).not.toBeVisible();
      await date.fill('2029-09-22');
      await expect(previewAsset).toHaveAttribute('title', /^studio_generated\/startup\/startup-crop-/);
      const defaultRef = (await previewAsset.getAttribute('title'))!;
      const output = await sharp(path.join(library, defaultRef)).metadata();
      expect([output.width, output.height]).toEqual(box.slice(2));
      expect(await fs.readFile(path.join(library, 'studio_imports/illustration.webp'))).toEqual(original);
      await apply.click();
      await page.getByRole('button', { name: 'Enregistrer le projet', exact: true }).click();
      await expect.poll(async () => JSON.parse(await fs.readFile(projectFile, 'utf8')).startupScreen.image).toBe('library://' + defaultRef);
    });

    await test.step('Donner la priorité aux périodes courtes et gérer les saisons et événements uniques', async () => {
      const calendar = page.getByRole('region', { name: 'Périodes et événements' });
      const headings = calendar.getByRole('heading', { level: 3 });
      await date.fill('2029-12-20');
      await addPeriod.click();
      await calendar.getByRole('region', { name: 'Le 20 décembre' }).getByLabel('Mois · Fin').selectOption('1');
      await calendar.getByRole('region', { name: 'Du 20 décembre au 20 janvier' }).getByLabel('Jour · Fin').selectOption('5');
      const winter = calendar.getByRole('region', { name: 'Du 20 décembre au 5 janvier' });
      await winter.getByRole('button', { name: 'Choisir l’image de la période' }).click();
      await picker.locator(`[data-asset-ref="library://${compatible}"]`).dblclick();

      // The seasonal event overlaps the longer summer period above it.
      await date.fill('2029-09-21');
      await addPeriod.click();
      const eventCard = calendar.locator('.gd-startup-period').nth(2);
      await expect(eventCard.getByRole('heading', { level: 3 })).toHaveText('Le 21 septembre');
      await expect(eventCard.getByLabel('Jour · Début')).toBeFocused();
      await eventCard.getByLabel('Type · Début').selectOption('season');
      await expect(eventCard.getByRole('heading', { level: 3 })).toHaveText('Du premier jour de l’été au 21 septembre');
      await eventCard.getByLabel('Repère · Début').selectOption('end');
      await eventCard.getByLabel('Saison · Début').selectOption('summer');
      await eventCard.getByLabel('Type · Fin').selectOption('season');
      await eventCard.getByLabel('Repère · Fin').selectOption('end');
      await eventCard.getByLabel('Saison · Fin').selectOption('summer');
      const lastSummerDay = calendar.getByRole('region', { name: 'Le dernier jour de l’été' });
      await expect(lastSummerDay).toContainText('→ 21 septembre 2029');
      await expect(previewAsset).toHaveAttribute('title', /^studio_generated\/startup\/startup-/);
      await lastSummerDay.getByRole('button', { name: 'Choisir l’image de la période' }).click();
      await picker.locator(`[data-asset-ref="library://${compatible}"]`).dblclick();

      await expect(headings).toHaveText([
        'Du 21 juin au 21 septembre',
        'Du 20 décembre au 5 janvier',
        'Le dernier jour de l’été',
      ]);
      await expect(lastSummerDay).toContainText('Prioritaire en 2029 sur #1 « Du 21 juin au 21 septembre » (1 j).');
      await expect(lastSummerDay).not.toContainText('Entièrement masquée');
      await expect(period).toContainText('Recouverte 1 j en 2029 par #3 « Le dernier jour de l’été ».');
      await expect(period.getByRole('button', { name: 'Passer devant' })).toHaveCount(0);
      await expect(previewAsset).toHaveAttribute('title', compatible);
      await page.screenshot({ path: info.outputPath('periodes-saisons-priorite.png') });

      // Sorting by start date is explicit and preserves every period's image.
      await calendar.getByRole('button', { name: 'Trier par date' }).click();
      await expect(headings).toHaveText([
        'Du 21 juin au 21 septembre',
        'Le dernier jour de l’été',
        'Du 20 décembre au 5 janvier',
      ]);
      await expect(previewAsset).toHaveAttribute('title', compatible);
      await lastSummerDay.getByRole('button', { name: 'Monter la période « Le dernier jour de l’été » dans la liste' }).click();
      await expect(headings).toHaveText([
        'Le dernier jour de l’été',
        'Du 21 juin au 21 septembre',
        'Du 20 décembre au 5 janvier',
      ]);
      await expect(winter.getByTitle(compatible)).toBeVisible();

      // Add a unique one-off event (June 1..12, 2027) that only occurs in 2027.
      await addPeriod.click();
      const uniqueCard = calendar.locator('.gd-startup-period').nth(3);
      await uniqueCard.getByRole('button', { name: 'Événement unique' }).click();
      await uniqueCard.getByLabel('Date de début').fill('2027-06-01');
      await uniqueCard.getByLabel('Date de fin').fill('2027-06-12');
      const festival2027 = calendar.getByRole('region', { name: 'Du 1er juin 2027 au 12 juin 2027' });
      await expect(festival2027).toContainText('Unique · 2027');
      await expect(festival2027).toContainText('Inactive en 2029 (active uniquement en 2027).');
      await festival2027.getByRole('button', { name: 'Choisir l’image de la période' }).click();
      await picker.locator(`[data-asset-ref="library://${compatible}"]`).dblclick();
      await festival2027.getByRole('button', { name: 'Aperçu' }).click();
      await expect(date).toHaveValue('2027-06-01');
      await expect(previewAsset).toHaveAttribute('title', compatible);
      await page.screenshot({ path: info.outputPath('evenement-unique-2027.png') });
      await date.fill('2028-06-05');
      await expect(previewAsset).not.toHaveAttribute('title', compatible);

      for (const section of [page.getByRole('region', { name: 'Image par défaut' }), period, winter]) {
        const thumbnail = section.locator('.gd-startup-thumbnail');
        expect((await thumbnail.boundingBox())!.width).toBeGreaterThanOrEqual(128);
      }

      await apply.click();
      await page.getByRole('button', { name: 'Enregistrer le projet', exact: true }).click();
      await expect.poll(async () => JSON.parse(await fs.readFile(projectFile, 'utf8')).startupScreen.periods
        .map(({ start, end }: { start: unknown; end: unknown }) => [start, end])).toEqual([
        [{ kind: 'season', season: 'summer', bound: 'end' }, { kind: 'season', season: 'summer', bound: 'end' }],
        ['06-21', '09-21'],
        ['12-20', '01-05'],
        ['2027-06-01', '2027-06-12'],
      ]);
      await date.fill('2030-01-04');
      await expect(previewAsset).toHaveAttribute('title', compatible);
      await page.screenshot({ path: info.outputPath('periodes-annuelles-triees.png') });
    });

    await test.step('Garder l’aperçu et les réglages accessibles dans une fenêtre étroite', async () => {
      await page.setViewportSize({ width: 800, height: 680 });
      const settings = page.getByRole('group', { name: 'Réglages de l’écran de démarrage' });
      const previewBox = (await preview.boundingBox())!;
      const settingsBox = (await settings.boundingBox())!;
      expect(settingsBox.y).toBeGreaterThanOrEqual(previewBox.y + previewBox.height);
      expect(await page.locator('.gd-startup').evaluate(node => node.scrollWidth)).toBeLessThanOrEqual(800);
      await period.getByRole('button', { name: 'Choisir l’image de la période' }).scrollIntoViewIfNeeded();
      await expect(period.getByRole('button', { name: 'Choisir l’image de la période' })).toBeInViewport();
    });
  } finally {
    if (app) {
      const child = app.process();
      if (child.exitCode === null && child.signalCode === null) {
        const exited = new Promise<void>(resolve => child.once('exit', () => resolve()));
        await app.evaluate(({ app: electron }) => {
          setImmediate(() => electron.exit(0));
        }).catch(() => { child.kill(); });
        await exited;
      }
    }
    await fs.rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
});

test('save startup periods from the toolbar, the shortcut and native window close', async () => {
  test.setTimeout(120000);
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'lunaria-startup-save-e2e-'));
  const library = path.join(dir, 'library');
  const profile = path.join(dir, 'profile');
  const file = path.join(dir, 'lunaria.game.json');
  const winter = '05_environments/01_europe/hiver.png';
  const spring = '05_environments/01_europe/printemps.png';
  const env = { ...process.env, LUNARIA_E2E: '1', LUNARIA_TEST_USER_DATA: profile };
  delete env.LUNARIA_DEV_URL;
  const project = emptyProject();
  let app: ElectronApplication | undefined;
  const readPeriods = async () => JSON.parse(await fs.readFile(file, 'utf8')).startupScreen?.periods ?? [];
  const firstPeriod = { start: '01-01', end: '01-14', image: 'library://' + winter };
  const secondPeriod = { start: '04-15', end: '04-30', image: 'library://' + spring };
  async function launch() {
    const electron = await _electron.launch({ args: [ROOT], env: env as Record<string, string> });
    app = electron;
    await electron.evaluate(({ dialog }) => {
      dialog.showMessageBox = async () => ({ response: 0, checkboxChecked: false });
    });
    const page = await electron.firstWindow();
    await page.waitForURL('app://studio/index.html');
    await expect(page.locator('.studio-project-state')).toContainText('Projet enregistré');
    await page.getByRole('button', { name: 'Plus de sections et options avancées' }).click();
    await page.getByRole('button', { name: /Écran de démarrage.*Illustrations/ }).click();
    return { electron, page };
  }
  try {
    await fs.mkdir(profile);
    await fs.mkdir(path.dirname(path.join(library, winter)), { recursive: true });
    for (const [image, background] of [[winter, '#645c42'], [spring, '#375539']]) {
      await sharp({ create: { width: 200, height: 90, channels: 3, background } }).png().toFile(path.join(library, image));
    }
    await fs.writeFile(file, JSON.stringify(project));
    await fs.writeFile(path.join(profile, 'settings.json'), JSON.stringify({ libraryRoot: library }));
    await fs.writeFile(path.join(profile, 'game-recents.json'), JSON.stringify([
      { path: file, title: project.title, updatedAt: new Date().toISOString() },
    ]));
    const { electron, page } = await launch();
    const date = page.getByLabel('Date de l’aperçu');
    const add = page.getByRole('button', { name: 'Ajouter une période' });
    const savedState = page.locator('.studio-project-state');
    const save = page.getByRole('button', { name: 'Enregistrer le projet', exact: true });
    const picker = page.getByRole('dialog', { name: /Bibliothèque d’images/ });

    await date.fill('2029-01-01');
    await add.click();
    await page.getByRole('region', { name: 'Le 1er janvier' }).getByLabel('Jour · Fin').selectOption('14');
    const winterRow = page.getByRole('region', { name: 'Du 1er janvier au 14 janvier' });
    await winterRow.getByRole('button', { name: 'Choisir l’image de la période' }).click();
    await picker.locator(`[data-asset-ref="library://${winter}"]`).dblclick();
    await expect(winterRow.getByTitle(winter)).toBeVisible();
    await expect(savedState).toContainText('Modifications non enregistrées');
    expect(await readPeriods()).toEqual([]);
    await save.click();
    await expect.poll(readPeriods).toEqual([firstPeriod]);
    await expect(savedState).toContainText('Projet enregistré');

    await winterRow.getByLabel('Jour · Fin').selectOption('15');
    await page.keyboard.press('Control+s');
    const updatedWinter = { ...firstPeriod, end: '01-15' };
    await expect.poll(readPeriods).toEqual([updatedWinter]);
    await expect(savedState).toContainText('Projet enregistré');

    await date.fill('2029-04-15');
    await add.click();
    await page.getByRole('region', { name: 'Le 15 avril' }).getByLabel('Jour · Fin').selectOption('30');
    const springRow = page.getByRole('region', { name: 'Du 15 avril au 30 avril' });
    await electron.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0].close(); });
    await expect(page.locator('.gd-message')).toContainText('Corrige ou annule les modifications de l’écran de démarrage');
    await expect(springRow).toBeVisible();
    expect(await readPeriods()).toEqual([updatedWinter]);

    await springRow.getByRole('button', { name: 'Choisir l’image de la période' }).click();
    await picker.locator(`[data-asset-ref="library://${spring}"]`).dblclick();
    await expect(springRow.getByTitle(spring)).toBeVisible();
    await page.getByRole('navigation', { name: 'Navigation du Studio' }).getByRole('button', { name: /^Cinématiques/ }).click();
    await expect(savedState).toContainText('Modifications non enregistrées');
    const exited = new Promise<void>(resolve => electron.process().once('exit', () => resolve()));
    await electron.evaluate(({ BrowserWindow }) => { setImmediate(() => BrowserWindow.getAllWindows()[0].close()); });
    await exited;
    app = undefined;
    expect(await readPeriods()).toEqual([updatedWinter, secondPeriod]);

    const reopened = await launch();
    await expect(reopened.page.getByRole('region', { name: 'Du 1er janvier au 15 janvier' }).getByTitle(winter)).toBeVisible();
    await expect(reopened.page.getByRole('region', { name: 'Du 15 avril au 30 avril' }).getByTitle(spring)).toBeVisible();
    await reopened.page.getByLabel('Date de l’aperçu').fill('2030-04-18');
    await expect(reopened.page.locator('.gd-startup-preview figcaption span').first()).toHaveAttribute('title', spring);
  } finally {
    if (app) {
      const child = app.process();
      if (child.exitCode === null && child.signalCode === null) {
        const exited = new Promise<void>(resolve => child.once('exit', () => resolve()));
        await app.evaluate(({ app: electron }) => { setImmediate(() => electron.exit(0)); }).catch(() => { child.kill(); });
        await exited;
      }
    }
    const target = path.resolve(dir);
    if (path.dirname(target) === path.resolve(os.tmpdir()) && path.basename(target).startsWith('lunaria-startup-save-e2e-')) {
      await fs.rm(target, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }
  }
});

test('assign startup illustrations in the dedicated 53-week view and preview hierarchy', async ({}, info) => {
  test.setTimeout(120000);
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'lunaria-startup-weeks-e2e-'));
  const library = path.join(dir, 'library');
  const profile = path.join(dir, 'profile');
  const file = path.join(dir, 'lunaria.game.json');
  const periodImg = '05_environments/01_europe/periode.png';
  const weekImg = '05_environments/01_europe/semaine49.png';
  const week53Img = '05_environments/01_europe/semaine53.png';
  const defaultImg = '05_environments/01_europe/defaut.png';
  const env = { ...process.env, LUNARIA_E2E: '1', LUNARIA_TEST_USER_DATA: profile };
  delete env.LUNARIA_DEV_URL;
  const project = emptyProject();
  let app: ElectronApplication | undefined;
  try {
    await fs.mkdir(profile);
    await fs.mkdir(path.dirname(path.join(library, periodImg)), { recursive: true });
    for (const [image, background] of [
      [periodImg, '#6b4226'], [weekImg, '#2b5941'], [week53Img, '#364d6b'], [defaultImg, '#4d4a3a'],
    ]) {
      await sharp({ create: { width: 200, height: 90, channels: 3, background } }).png().toFile(path.join(library, image));
    }
    await fs.writeFile(file, JSON.stringify(project));
    await fs.writeFile(path.join(profile, 'settings.json'), JSON.stringify({ libraryRoot: library }));
    await fs.writeFile(path.join(profile, 'game-recents.json'), JSON.stringify([
      { path: file, title: project.title, updatedAt: new Date().toISOString() },
    ]));

    app = await _electron.launch({ args: [ROOT], env: env as Record<string, string> });
    const page = await app.firstWindow();
    page.setDefaultTimeout(15000);
    await page.waitForURL('app://studio/index.html');
    await expect(page.locator('.studio-project-state')).toContainText('Projet enregistré');
    await page.getByRole('button', { name: 'Plus de sections et options avancées' }).click();
    await page.getByRole('button', { name: /Écran de démarrage.*Illustrations/ }).click();

    const date = page.getByLabel('Date de l’aperçu');
    const preview = page.locator('.gd-startup-preview');
    const previewAsset = preview.locator('figcaption span').first();
    const previewSource = preview.locator('.gd-startup-preview-source');
    const picker = page.getByRole('dialog', { name: /Bibliothèque d’images/ });

    // Configure Priority 3 (default) and Priority 1 (Dec 4–5 period).
    await page.getByRole('button', { name: 'Choisir l’image par défaut' }).click();
    await picker.locator(`[data-asset-ref="library://${defaultImg}"]`).dblclick();
    await date.fill('2026-12-06');
    await expect(previewSource).toContainText('Priorité 3');
    await expect(previewSource).toContainText('Semaine 49');
    await expect(previewAsset).toHaveAttribute('title', defaultImg);

    await date.fill('2026-12-04');
    await page.getByRole('button', { name: 'Ajouter une période' }).click();
    await page.getByRole('region', { name: 'Le 4 décembre' }).getByLabel('Jour · Fin').selectOption('5');
    const decPeriod = page.getByRole('region', { name: 'Du 4 décembre au 5 décembre' });
    await decPeriod.getByRole('button', { name: 'Choisir l’image de la période' }).click();
    await picker.locator(`[data-asset-ref="library://${periodImg}"]`).dblclick();

    // Open dedicated 53-week view and verify all 53 week cards exist.
    const weeksTab = page.getByRole('tab', { name: /Semaines de l’année/ });
    await weeksTab.click();
    await expect(page.locator('.gd-startup-week-card')).toHaveCount(53);

    // Filter to Q4 and assign Week 49 and Week 53.
    await page.getByRole('button', { name: 'T4 · S40–53' }).click();
    await expect(page.locator('.gd-startup-week-card')).toHaveCount(14);
    const week49Card = page.getByRole('region', { name: 'Semaine 49' });
    await expect(week49Card).toContainText('Période sur 2 j/7');
    await week49Card.getByRole('button', { name: 'Choisir une image' }).click();
    await picker.locator(`[data-asset-ref="library://${weekImg}"]`).dblclick();
    await expect(week49Card.getByTitle(weekImg)).toBeVisible();

    const week53Card = page.getByRole('region', { name: 'Semaine 53' });
    await week53Card.getByRole('button', { name: 'Choisir une image' }).click();
    await picker.locator(`[data-asset-ref="library://${week53Img}"]`).dblclick();
    await expect(week53Card.getByTitle(week53Img)).toBeVisible();
    await expect(weeksTab).toContainText('2/53');
    await page.screenshot({ path: info.outputPath('ecran-demarrage-53-semaines.png') });

    // Filter by defined weeks only.
    await page.getByRole('button', { name: 'Définies (2)' }).click();
    await expect(page.locator('.gd-startup-week-card')).toHaveCount(2);

    // Jump straight to preview for Week 53, then verify priority order on Dec 4, Dec 6, Dec 31 & Jun 10.
    await week53Card.getByRole('button', { name: 'Prévisualiser la semaine 53' }).click();
    await expect(date).toHaveValue('2026-12-28');
    await expect(previewSource).toContainText('Priorité 2');
    await expect(previewSource).toContainText('Semaine 53');
    await expect(previewAsset).toHaveAttribute('title', week53Img);

    await date.fill('2026-12-04');
    await expect(previewSource).toContainText('Priorité 1');
    await expect(previewSource).toContainText('Du 4 décembre au 5 décembre');
    await expect(previewAsset).toHaveAttribute('title', periodImg);

    await date.fill('2026-12-06');
    await expect(previewSource).toContainText('Priorité 2');
    await expect(previewSource).toContainText('Semaine 49');
    await expect(previewAsset).toHaveAttribute('title', weekImg);
    await page.screenshot({ path: info.outputPath('ecran-demarrage-hierarchie.png') });

    await date.fill('2026-06-10');
    await expect(previewSource).toContainText('Priorité 3');
    await expect(previewSource).toContainText('Image par défaut');
    await expect(previewAsset).toHaveAttribute('title', defaultImg);

    // Save directly and verify persisted startupScreen.weeks in project JSON.
    await page.getByRole('button', { name: 'Enregistrer le projet', exact: true }).click();
    await expect.poll(async () => JSON.parse(await fs.readFile(file, 'utf8')).startupScreen).toEqual({
      image: 'library://' + defaultImg,
      weeks: [
        { week: 49, image: 'library://' + weekImg },
        { week: 53, image: 'library://' + week53Img },
      ],
      periods: [{ start: '12-04', end: '12-05', image: 'library://' + periodImg }],
    });
  } finally {
    if (app) {
      const child = app.process();
      if (child.exitCode === null && child.signalCode === null) {
        const exited = new Promise<void>(resolve => child.once('exit', () => resolve()));
        await app.evaluate(({ app: electron }) => { setImmediate(() => electron.exit(0)); }).catch(() => { child.kill(); });
        await exited;
      }
    }
    const target = path.resolve(dir);
    if (path.dirname(target) === path.resolve(os.tmpdir()) && path.basename(target).startsWith('lunaria-startup-weeks-e2e-')) {
      await fs.rm(target, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }
  }
});
