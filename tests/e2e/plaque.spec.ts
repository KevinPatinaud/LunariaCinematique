import {test,expect,_electron,type ElectronApplication,type Page} from '@playwright/test';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
import {seedProject} from '../../src/shared/game/seed.js';
import {newLevel} from '../../src/shared/game/types.js';
import {ensureCampaign} from '../../src/shared/game/campaign.js';
import {fixturePresentation,PIXEL_PNG} from '../presentation-fixture.js';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');

test('Plaque: contrôler la zone par défaut, modifier l’apparition et rouvrir le niveau',async({},info)=>{
 const temp=await fs.mkdtemp(path.join(os.tmpdir(),'lunaria-plaque-e2e-'));
 const target=path.join(temp,'plaque.game.json'),library=path.join(temp,'library'),profile=path.join(temp,'profile');
 let app:ElectronApplication|undefined,page:Page|undefined;
 try{
  await fs.mkdir(library);await fs.mkdir(profile);
  await fs.writeFile(path.join(library,'pixel.png'),PIXEL_PNG);
  await fs.writeFile(path.join(profile,'settings.json'),JSON.stringify({libraryRoot:library}));
  const project=seedProject();project.levels=[newLevel(['radish','rose'],'runner')];ensureCampaign(project);
  await fs.writeFile(target,JSON.stringify(fixturePresentation(project,'library://pixel.png')));
  const env=Object.fromEntries(Object.entries(process.env).filter((entry):entry is [string,string]=>typeof entry[1]==='string'));
  delete env.LUNARIA_DEV_URL;
  app=await _electron.launch({args:[ROOT],env:{...env,LUNARIA_E2E:'1',LUNARIA_TEST_USER_DATA:profile}});
  page=await app.firstWindow();
  await page.waitForURL('app://studio/index.html');
  await app.evaluate(({dialog},filename)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[filename]});},target);
  await page.locator('.studio-modebar').getByRole('button',{name:/^Niveaux/}).click();
  await page.getByRole('button',{name:'Actions du fichier projet'}).click();await page.getByRole('button',{name:'Ouvrir un projet…',exact:true}).click();
  await expect(page.locator('.gd-message')).toContainText('Projet ouvert.');
  await page.locator('.studio-sections').getByRole('button',{name:/^Niveaux/}).click();
  await page.getByRole('button',{name:'Vagues & ennemis'}).click();
  await page.getByLabel('Allée du groupe 1').selectOption('2');
  await page.getByLabel('Ennemi du groupe 1').selectOption('plaque');
  const edit = page.getByRole('button',{name:'Modifier l’apparition du groupe 1'});
  const modal = page.getByRole('dialog',{name:'Apparition de Plaque'});
  const mode = modal.getByLabel('Mode d’apparition');
  const grid = modal.getByRole('group',{name:'Position de Plaque'});
  const cell = (row: number, col: number) => grid.getByRole('button',{name:`Allée ${row}, colonne ${col}`,exact:true});
  const apply = modal.getByRole('button',{name:'Appliquer'});
  const save = page.locator('.studio-modebar').getByRole('button',{name:'Enregistrer le projet'});
  const savedGroup = async () => JSON.parse(await fs.readFile(target,'utf8')).levels[0].waves[0].groups[0];

  await expect(edit).toContainText('Allées 1–5 · colonnes 5–8');
  await expect(page.getByRole('group',{name:'Position de Plaque'})).toHaveCount(0);
  await save.click();
  await expect.poll(savedGroup).toMatchObject({enemyId:'plaque',lane:-1,placement:{rowMin:0,rowMax:4,colMin:4,colMax:7}});

  await edit.click();
  await expect(modal).toContainText('Canette pressée');
  await expect(modal).toContainText('toutes les 30 s');
  await expect(mode).toHaveValue('zone');
  await expect(grid.getByRole('button',{pressed:true})).toHaveCount(20);
  await expect(cell(1,4)).toHaveAttribute('aria-pressed','false');
  await expect(cell(1,5)).toHaveAttribute('aria-pressed','true');
  await expect(cell(5,8)).toHaveAttribute('aria-pressed','true');
  await page.screenshot({path:info.outputPath('plaque-studio.png')});
  await mode.selectOption('cell');
  await cell(4,3).click();
  await modal.getByRole('button',{name:'Annuler'}).click();
  await expect(edit).toBeFocused();
  await expect(edit).toContainText('Allées 1–5 · colonnes 5–8');

  await edit.click();
  await mode.selectOption('cell');
  await cell(4,3).click();
  await apply.click();
  await expect(edit).toContainText('Allée 4 · colonne 3');
  await page.getByLabel('Début du groupe 1').fill('2.5');await page.getByLabel('Début du groupe 1').press('Tab');
  await save.click();
  await expect(page.locator('.gd-message')).toContainText('enregistrés');
  await expect.poll(savedGroup).toMatchObject({enemyId:'plaque',start:2.5,placement:{rowMin:3,rowMax:3,colMin:2,colMax:2}});

  await edit.click();
  await expect(mode).toHaveValue('cell');
  await mode.selectOption('zone');
  await cell(5,4).click();
  await expect(apply).toBeDisabled();
  await cell(3,2).click();
  await expect(modal).toContainText('Les apparitions privilégient les allées qui comptent le moins');
  await apply.click();
  await save.click();
  await expect(page.locator('.gd-message')).toContainText('enregistrés');
  await expect.poll(savedGroup).toMatchObject({placement:{rowMin:2,rowMax:4,colMin:1,colMax:3}});
  await page.getByRole('button',{name:'Actions du fichier projet'}).click();await page.getByRole('button',{name:'Ouvrir un projet…',exact:true}).click();
  await expect(page.locator('.gd-message')).toContainText('Projet ouvert.');
  await page.locator('.studio-sections').getByRole('button',{name:/^Niveaux/}).click();
  await page.getByRole('button',{name:'Vagues & ennemis'}).click();
  await expect(edit).toContainText('Allées 3–5 · colonnes 2–4');
  await edit.click();
  await expect(mode).toHaveValue('zone');
  await expect(grid.getByRole('button',{pressed:true})).toHaveCount(9);
  await modal.press('Escape');
  await expect(modal).toHaveCount(0);
  await expect(page.getByLabel('Ennemi du groupe 1')).toBeEnabled();
  await page.getByLabel('Ennemi du groupe 1').selectOption('runner');
  await save.click();
  await expect.poll(savedGroup).not.toHaveProperty('placement');
 }finally{
  if(app){
   await app.evaluate(({BrowserWindow})=>{for(const window of BrowserWindow.getAllWindows())window.destroy();}).catch(()=>undefined);
   await app.close();
  }
  await fs.rm(temp,{recursive:true,force:true});
 }
});
