import {test, expect, _electron} from '@playwright/test';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {seedProject} from '../../src/shared/game/seed.js';
import {createProjectLevel} from '../../src/shared/game/levelManagement.js';
import {parseGameProject} from '../../src/shared/game/validation.js';

test('edit and save the battery discharge in an isolated project', async () => {
  test.setTimeout(90000);
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'lunaria-battery-'));
  const file = path.join(dir,'battery.game.json');
  const project = seedProject();
  createProjectLevel(project, {kind: 'campaign', beforeId: null});
  project.levels[0]!.waves[0]!.groups[0]!.enemyId = 'battery';
  await fs.writeFile(file, JSON.stringify(project));
  await fs.writeFile(path.join(dir,'settings.json'),JSON.stringify({libraryRoot:'C:/dev/Lunaria/LunariaArtLibrary'}));
  await fs.writeFile(path.join(dir,'game-recents.json'),JSON.stringify([{path:file,title:'Lunaria',updatedAt:new Date().toISOString()}]));
  const env = {...process.env,LUNARIA_E2E:'1',LUNARIA_TEST_USER_DATA:dir};
  delete env.LUNARIA_DEV_URL;
  const app = await _electron.launch({args:[process.cwd()],env:env as Record<string,string>});
  try {
    const page = await app.firstWindow();
    await page.waitForURL('app://studio/index.html');
    await page.locator('.studio-sections').getByRole('button',{name:/^Ennemis/}).click();
    await page.locator('.gd-catalog').getByRole('button',{name:/^La Pile/}).click();
    await page.getByRole('navigation',{name:'Fiche de La Pile'}).getByRole('button',{name:'Règles du plateau',exact:true}).click();
    const radius = page.getByLabel('Rayon de la décharge (cases)',{exact:true});
    await expect(radius).toHaveValue('1.5');
    await radius.fill('1,25');
    await radius.press('Tab');
    const damage = page.getByLabel('Dégâts de la décharge',{exact:true});
    await damage.fill('37');
    await damage.press('Tab');
    await page.getByRole('button',{name:'Enregistrer le projet',exact:true}).click();
    await expect(page.locator('.studio-project-state')).toContainText('Projet enregistré');
    const saved = parseGameProject(JSON.parse(await fs.readFile(file,'utf8')));
    expect(saved.balance.enemies.find(e => e.id === 'battery')?.rules?.discharge).toEqual({radius:1.25,damage:37});
  } finally {
    await app.close();
    await fs.rm(dir, {recursive:true,force:true});
  }
});
