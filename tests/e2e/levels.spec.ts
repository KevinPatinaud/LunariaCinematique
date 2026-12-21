/** Native Electron regression scenarios. Provided for npm run test:e2e;
 * not executed in the delivery environment (see TEST_REPORT_V1_6.md).
 */
import { test, expect, _electron, type ElectronApplication, type Page } from '@playwright/test';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { seedProject } from '../fixtures/seed40.js';
import { fixturePresentation, PIXEL_PNG } from '../presentation-fixture.js';
import {OBJECTIVE_LABELS} from '../../src/shared/game/types.js';
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
let app:ElectronApplication,page:Page,temp:string,target:string,library:string,profile:string,errors:string[];
test.beforeEach(async()=>{
 temp=await fs.mkdtemp(path.join(os.tmpdir(),'lunaria-levels-e2e-'));target=path.join(temp,'campaign.game.json');library=path.join(temp,'library');profile=path.join(temp,'profile');errors=[];
 await fs.mkdir(library);await fs.mkdir(profile);await fs.writeFile(path.join(library,'pixel.png'),PIXEL_PNG);await fs.writeFile(path.join(library,'second.png'),PIXEL_PNG);
 await fs.writeFile(path.join(profile,'settings.json'),JSON.stringify({libraryRoot:library}));await fs.writeFile(target,JSON.stringify(fixturePresentation(seedProject(),'library://pixel.png')));
 const env=Object.fromEntries(Object.entries(process.env).filter((e):e is [string,string]=>typeof e[1]==='string'));
 delete env.LUNARIA_DEV_URL;
 app=await _electron.launch({args:[ROOT],env:{...env,LUNARIA_E2E:'1',LUNARIA_TEST_USER_DATA:profile}});
 page=await app.firstWindow();page.on('pageerror',e=>errors.push(e.message));
 await page.waitForURL('app://studio/index.html');
 await app.evaluate(({dialog},target)=>{
  dialog.showSaveDialog=async()=>({canceled:false,filePath:target});
  dialog.showOpenDialog=async()=>({canceled:false,filePaths:[target]});
  dialog.showMessageBox=async()=>({response:1,checkboxChecked:false});
 },target);
 await page.locator('.studio-sections').getByRole('button',{name:'Campagne',exact:true}).click();
 await page.getByRole('button',{name:'Actions du fichier projet'}).click();await page.getByRole('button',{name:'Ouvrir un projet…',exact:true}).click();
 await expect(page.getByLabel('Titre du projet')).toBeVisible();
 await expect(page.locator('.gd-message')).toContainText('Projet ouvert.');
 await page.locator('.studio-sections').getByRole('button',{name:/^Niveaux/}).click();
});
test.afterEach(async({},info)=>{
 if(page&&!page.isClosed()&&info.status!==info.expectedStatus)await info.attach('niveaux',{body:await page.screenshot(),contentType:'image/png'});
 if(app){await app.evaluate(({BrowserWindow})=>{for(const window of BrowserWindow.getAllWindows())window.destroy();}).catch(()=>undefined);await app.close();}await fs.rm(temp,{recursive:true,force:true});expect(errors).toEqual([]);
});
async function save(){
 await page.locator('.studio-modebar').getByRole('button',{name:'Enregistrer le projet'}).click();
 await expect(page.locator('.gd-message')).toContainText('enregistrés');
 return JSON.parse(await fs.readFile(target,'utf8'));
}
test('balanced lane preview resamples without writing the illustrated lanes', async()=>{
 await page.getByRole('button',{name:'Vagues & ennemis',exact:true}).click();
 const lane=page.getByLabel('Allée du groupe 1',{exact:true});
 await expect(lane.getByRole('option',{name:'Aléatoire équilibré',exact:true})).toHaveCount(1);
 await lane.selectOption('-1');
 const count=page.getByLabel('Nombre du groupe 1',{exact:true});
 await count.fill('20');
 await count.press('Tab');
 const preview=page.getByRole('img',{name:'Planning d’apparition sur les cinq allées'});
 // The other groups still have their authored lanes and interleave with these arrivals.
 const rows=()=>preview.locator('g').filter({hasText:'(exemple)'}).locator('circle').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('cy')));
 await expect.poll(async()=>(await rows()).length).toBe(20);
 const before=await rows();
 expect(new Set(before.slice(0,5)).size).toBe(5);
 await page.getByRole('button',{name:'Autre tirage',exact:true}).click();
 await expect.poll(rows).not.toEqual(before);
 const after=await rows();
 for(let i=0;i<20;i+=5)expect(new Set(after.slice(i,i+5)).size).toBe(5);
 await page.getByLabel('Temps de l’aperçu des arrivées').press('End');
 expect(await rows()).toEqual(after);
 const data=await save();
 expect(data.levels[0].waves[0].groups[0]).toMatchObject({lane:-1,count:20});
 expect(JSON.stringify(data)).not.toContain('previewLane');
});
test('choisir une image de terrain différente pour chaque niveau',async()=>{
 await page.getByRole('button',{name:'Paramètres',exact:true}).click();
 const terrain=page.getByRole('region',{name:'Terrain du niveau'});
 await terrain.getByRole('button',{name:'Choisir ou importer une image'}).click();
 let browser=page.getByRole('dialog',{name:'Bibliothèque d’images pour Image du terrain'});
 await browser.getByRole('button',{name:'Pixel',exact:true}).click();
 await browser.getByRole('button',{name:'Utiliser cette image',exact:true}).click();
 await page.locator('.gd-level-items button').nth(1).click();
 await expect(terrain).toContainText('Aucune image sélectionnée');
 await terrain.getByRole('button',{name:'Choisir ou importer une image'}).click();
 browser=page.getByRole('dialog',{name:'Bibliothèque d’images pour Image du terrain'});
 await browser.getByRole('button',{name:'Second',exact:true}).click();
 await browser.getByRole('button',{name:'Utiliser cette image',exact:true}).click();
 const data=await save();
 expect(data.levels[0].terrainImage).toBe('library://pixel.png');
 expect(data.levels[1].terrainImage).toBe('library://second.png');
 await page.locator('.gd-level-items button').first().click();
 await expect(terrain).toContainText('pixel.png');
 await terrain.getByRole('button',{name:'Retirer l’image du terrain'}).click();
 await expect(terrain).toContainText('Aucune image sélectionnée');
 await save();
 await expect.poll(async()=>JSON.parse(await fs.readFile(target,'utf8')).levels[0].terrainImage).toBeUndefined();
 expect((await fs.readFile(target,'utf8'))).toContain('library://second.png');
});

test('choisir, enregistrer, rouvrir et retirer le décor restauré',async()=>{
 await page.getByRole('button',{name:'Paramètres',exact:true}).click();
 const terrain=page.getByRole('region',{name:'Terrain du niveau'});
 await terrain.getByRole('button',{name:'Choisir ou importer le décor restauré'}).click();
 const browser=page.getByRole('dialog',{name:'Bibliothèque d’images pour Décor restauré'});
 await browser.getByRole('button',{name:'Second',exact:true}).click();
 await browser.getByRole('button',{name:'Utiliser cette image',exact:true}).click();
 expect((await save()).levels[0].restoredTerrainImage).toBe('library://second.png');
 await page.getByRole('button',{name:'Actions du fichier projet'}).click();
 await page.getByRole('button',{name:'Ouvrir un projet…',exact:true}).click();
 await expect(page.locator('.gd-message')).toContainText('Projet ouvert.');
 await page.locator('.studio-sections').getByRole('button',{name:/^Niveaux/}).click();
 await page.locator('.gd-level-items button').first().click();
 await page.getByRole('button',{name:'Paramètres',exact:true}).click();
 await expect(terrain).toContainText('second.png');
 await terrain.getByRole('button',{name:'Retirer le décor restauré'}).click();
 expect((await save()).levels[0].restoredTerrainImage).toBeUndefined();
});
test('configurer et enregistrer un niveau qui protège une case',async()=>{
 await page.getByRole('button',{name:'Paramètres',exact:true}).click();
 await page.getByLabel('Objectif du niveau').selectOption('protect_cell');
 const panel=page.getByRole('region',{name:'Case à protéger'});
 await expect(panel.getByRole('button',{name:'Allée 3, colonne 2'})).toHaveAttribute('aria-pressed','true');
 await panel.getByRole('button',{name:'Allée 2, colonne 3'}).click();
 await panel.getByRole('button',{name:'Choisir ou importer une image'}).click();
 const browser=page.getByRole('dialog',{name:'Bibliothèque d’images pour Image du personnage à protéger (PNG ou WebP transparent)'});
 await browser.getByRole('button',{name:'Pixel',exact:true}).click();
 await browser.getByRole('button',{name:'Utiliser cette image',exact:true}).click();
 await page.getByLabel('Points de vie de la cible').fill('450');
 await page.getByLabel('Points de vie de la cible').press('Tab');
 await page.getByLabel('Armure physique (0 à 0,95)').fill('0.25');
 await page.getByLabel('Armure physique (0 à 0,95)').press('Tab');
 const data=await save();
 expect(data.levels[0].objective).toEqual({type:'protect_cell',target:0});
 expect(data.levels[0].protectedCell).toMatchObject({row:1,col:2,image:'library://pixel.png',maxHp:450,armor:.25});
});
test('Removed objectives stay out of the editor',async()=>{
 await page.getByRole('button',{name:'Paramètres',exact:true}).click();
 const objective=page.getByLabel('Objectif du niveau');
 await expect(objective.locator('option')).toHaveText(Object.values(OBJECTIVE_LABELS));
 await expect(objective.locator('option[value="operation"],option[value="rescue"]')).toHaveCount(0);
});
test('catalogue global enregistré une seule fois et conservation entre modes',async()=>{
 await page.locator('.studio-sections').getByRole('button',{name:'Plantes',exact:true}).click();
 await page.getByRole('button',{name:'Capacités',exact:true}).click();
 await page.getByText('Organisation du combat et valeurs de référence',{exact:true}).click();
 await page.getByLabel('Référence d’attaque (PV)',{exact:true}).fill('47');
 await page.getByLabel('Référence d’attaque (PV)',{exact:true}).press('Tab');
 await page.locator('.studio-modebar').getByRole('button',{name:/^Cinématiques/}).click();
 await expect(page.locator('.studio-modebar').getByRole('button',{name:/^Cinématiques/})).toHaveAttribute('aria-pressed','true');
 await page.locator('.studio-modebar').getByRole('button',{name:/^Niveaux/}).click();
 const data=await save();expect(data.balance.plants[0].damage).toBe(47);expect(data.levels).toEqual(seedProject().levels);
});
test('image du personnage et animations par planche ou fichiers séparés',async()=>{
 await fs.writeFile(path.join(library,'sheet.png'),Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAADklEQVR4nGP4z8AAQv8BD/kD/YURmXYAAAAASUVORK5CYII=','base64'));
 await fs.writeFile(path.join(library,'second.png'),PIXEL_PNG);
 await page.locator('.studio-sections').getByRole('button',{name:'Plantes',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Image du personnage'})).toBeVisible();
 await page.getByRole('region',{name:'Image principale de Radis',exact:true}).getByRole('button',{name:'Choisir ou importer une image'}).click();
 const characterBrowser=page.getByRole('dialog',{name:'Bibliothèque d’images pour Image principale de Radis'});
 await expect(characterBrowser.getByRole('navigation',{name:'Continent et lieu'}).getByRole('button',{name:/Tous les lieux/})).toBeVisible();
 await characterBrowser.getByRole('textbox',{name:'Rechercher un asset'}).fill('sheet');
 await expect(characterBrowser.getByRole('button',{name:'Second',exact:true})).toHaveCount(0);
 await characterBrowser.getByRole('button',{name:'Sheet',exact:true}).click();
 await characterBrowser.getByRole('button',{name:'Utiliser cette image',exact:true}).click();
 await page.getByRole('button',{name:'Animations et sons de Radis',exact:true}).click();
   await page.getByRole('button',{name:/^Ses animations \(/}).click();
 await page.getByLabel('Créer une animation pour Radis').selectOption('attack');
 await page.getByLabel('Style de l’animation').selectOption('frames');
 await page.getByRole('button',{name:'Une planche de frames'}).click();
 await page.getByRole('button',{name:'Choisir ou importer une planche'}).click();
 const sheetBrowser=page.getByRole('dialog',{name:'Bibliothèque d’images pour Planche à découper'});
 await sheetBrowser.getByRole('button',{name:'Sheet',exact:true}).click();
 await sheetBrowser.getByRole('button',{name:'Utiliser cette image',exact:true}).click();
 await expect(page.locator('.lp-sheet-format')).toContainText('Format non détecté');
 await page.getByLabel('Colonnes',{exact:true}).fill('2');
 await page.getByLabel('Colonnes',{exact:true}).press('Tab');
 await page.getByRole('button',{name:'Ajouter les 2 frames'}).click();
 await expect(page.getByLabel('Images de l’animation').getByRole('button')).toHaveCount(2);
 expect(await page.getByLabel('Images de l’animation').locator('svg').evaluateAll(elements=>elements.map(element=>element.getAttribute('viewBox')))).toEqual(['0 0 1 1','1 0 1 1']);
 await page.getByRole('button',{name:'Plusieurs images'}).click();
 await page.getByRole('button',{name:'Sélectionner ou importer plusieurs images'}).click();
 const framesBrowser=page.getByRole('dialog',{name:'Bibliothèque d’images pour Images séparées dans l’ordre'});
 await framesBrowser.getByRole('button',{name:'Second',exact:true}).dblclick();
 await framesBrowser.getByRole('button',{name:'Pixel',exact:true}).dblclick();
 await framesBrowser.getByRole('button',{name:'Ajouter 2 images'}).click();
 await expect(page.getByLabel('Images de l’animation').getByRole('button')).toHaveCount(4);
 const data=await save();
 expect(data.balance.plants[0].visual.sprite.asset).toBe('library://sheet.png');
 const animation=data.presentation.animations.find((entry:any)=>entry.ownerSpeciesId==='radish'&&entry.name==='Radis — Attaque');
 expect(animation).toBeTruthy();
 expect(animation.frames.map((frame:any)=>frame.asset)).toEqual(['library://sheet.png','library://sheet.png','library://second.png','library://pixel.png']);
 expect(animation.frames[0].region).toEqual({x:0,y:0,width:1,height:1});
 expect(animation.frames[1].region).toEqual({x:1,y:0,width:1,height:1});
 await page.locator('.studio-modebar').getByRole('button',{name:/^Cinématiques/}).click();
 await page.getByRole('button',{name:'Agrandir la bibliothèque'}).click();
 await expect(page.getByRole('dialog',{name:'Bibliothèque agrandie'})).toBeVisible();
});
test('A transparent sprite sheet is sliced automatically and remains editable',async()=>{
 const spriteSheet=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAHgAAAB4CAYAAAA5ZDbSAAAA60lEQVR42u3doRWAMAxAwZRZmArNEKgKFEOgmaq7wAIg+lCBO9uavF9XkQgAAKBPeTpo83RmHmzcj9Jzv63J56338w7e+LcJLDACIzACIzACI7DACIzACIzACIzAAiMwAiMwAiMwAiOwwAiMwAiMwAiMwAIjMAIjMAIjMAILjMAIjMAIjMAIjMACAwAAAAAAxJvdhUvy3YVb5+7C5PPWze7C8F2IwAiMwAiMwAgsMAIjMAIjMAIjMAILjMAIjMAIjMAILDACIzACIzACIzACC4zACIzACIzACCwwAiMwAiMwAiOwwAgMAADwCxe8WxC/YWj0ugAAAABJRU5ErkJggg==','base64');
 await fs.writeFile(path.join(library,'auto-sheet.png'),spriteSheet);
 await page.locator('.studio-sections').getByRole('button',{name:'Plantes',exact:true}).click();
 await page.getByRole('button',{name:'Animations et sons de Radis',exact:true}).click();
   await page.getByRole('button',{name:/^Ses animations \(/}).click();
 await page.getByLabel('Créer une animation pour Radis').selectOption('attack');
 await page.getByLabel('Style de l’animation').selectOption('frames');
 await page.getByRole('button',{name:'Une planche de frames'}).click();
 await page.getByRole('button',{name:'Choisir ou importer une planche'}).click();
 const browser=page.getByRole('dialog',{name:'Bibliothèque d’images pour Planche à découper'});
 await browser.getByRole('button',{name:'Auto-sheet',exact:true}).dblclick();
 await expect(page.locator('.lp-sheet-format')).toContainText('Format détecté : 2 colonnes × 2 lignes');
 await expect(page.getByLabel('Colonnes',{exact:true})).toHaveCount(0);
 await expect(page.locator('.lp-sheet-preview>div')).toHaveCount(4);
 await page.getByRole('button',{name:'Corriger manuellement'}).click();
 await expect(page.getByLabel('Colonnes',{exact:true})).toHaveValue('2');
 await page.getByLabel('Lignes',{exact:true}).fill('1');
 await page.getByLabel('Lignes',{exact:true}).press('Tab');
 await expect(page.locator('.lp-sheet-preview>div')).toHaveCount(2);
 await page.getByRole('button',{name:'Utiliser le format détecté'}).click();
 await expect(page.getByLabel('Colonnes',{exact:true})).toHaveCount(0);
 await expect(page.locator('.lp-sheet-preview>div')).toHaveCount(4);
});
test('importer une image externe dans la bibliothèque depuis la fiche du personnage',async()=>{
 const external=path.join(temp,'new-character.png');await fs.writeFile(external,PIXEL_PNG);
 await app.evaluate(({dialog},selected)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[selected]});},external);
 await page.locator('.studio-sections').getByRole('button',{name:'Plantes',exact:true}).click();
 await page.getByRole('region',{name:'Image principale de Radis'}).getByRole('button',{name:'Choisir ou importer une image'}).click();
 await page.getByRole('button',{name:'Importer des fichiers…'}).click();
 await expect(page.getByRole('region',{name:'Image principale de Radis',exact:true})).toContainText('studio_imports/new-character.png');
 expect(await fs.readFile(path.join(library,'studio_imports','new-character.png'))).toEqual(PIXEL_PNG);
 const data=await save();expect(data.balance.plants[0].visual.sprite.asset).toBe('library://studio_imports/new-character.png');
});
test('dossiers favoris partagés entre cinématiques et choix d’image, puis retirables',async()=>{
 const names=['Radis','Rose','Noisetier','Capucine','Tournesol','Coquelicot'];
 for(const name of names){
  const folder=path.join(library,'02_characters',name);await fs.mkdir(folder,{recursive:true});
  await fs.writeFile(path.join(folder,name.toLowerCase()+'.png'),PIXEL_PNG);
 }
 await page.locator('.studio-modebar').getByRole('button',{name:/^Cinématiques/}).click();
 await page.getByRole('button',{name:'Actualiser la bibliothèque'}).click();
 await page.locator('.library [data-tab="character"]').click();
 await page.getByRole('button',{name:'Agrandir la bibliothèque'}).click();
 const cinema=page.getByRole('dialog',{name:'Bibliothèque agrandie'});
 const tree=cinema.getByRole('navigation',{name:'Continent et lieu'});
 for(const name of names) await tree.getByRole('button',{name:`Ajouter le dossier ${name} aux favoris`}).click();
 const cinemaFolders=cinema.getByRole('group',{name:'Dossiers favoris'});
 await expect(cinemaFolders.getByRole('button',{name:'Radis',exact:true})).toBeVisible();
 await expect(cinemaFolders.getByRole('button',{name:'Rose',exact:true})).toBeVisible();
 await page.keyboard.press('Escape');
 const sidebarFolders=page.locator('.library').getByRole('group',{name:'Dossiers favoris'});
 await page.getByRole('separator',{name:'Largeur de la bibliothèque'}).press('Home');
 const links=sidebarFolders.locator('.favorite-folder-link');
 await expect(links).toHaveCount(names.length);
 const rows=await links.evaluateAll(items=>new Set(items.map(item=>item.getBoundingClientRect().top)).size);
 expect(rows).toBeGreaterThan(1);
 const linkList=sidebarFolders.locator(':scope > div');
 expect(await linkList.evaluate(list=>list.scrollWidth-list.clientWidth)).toBe(0);
 await sidebarFolders.getByRole('button',{name:'Radis',exact:true}).click();
 await expect(page.getByRole('button',{name:'Choisir un dossier'})).toContainText('Radis');
 await page.locator('.studio-modebar').getByRole('button',{name:/^Niveaux/}).click();
 await page.locator('.studio-sections').getByRole('button',{name:'Plantes',exact:true}).click();
 await page.getByRole('region',{name:'Image principale de Radis',exact:true}).getByRole('button',{name:'Choisir ou importer une image'}).click();
 const picker=page.getByRole('dialog',{name:'Bibliothèque d’images pour Image principale de Radis'});
 const pickerFolders=picker.getByRole('group',{name:'Dossiers favoris'});
 await pickerFolders.getByRole('button',{name:'Rose',exact:true}).click();
 await expect(picker.getByRole('navigation',{name:'Dossier sélectionné'})).toContainText('Rose');
 await pickerFolders.getByRole('button',{name:'Retirer le dossier Rose des favoris'}).click();
 await expect(pickerFolders.getByRole('button',{name:'Rose',exact:true})).toHaveCount(0);
 await page.keyboard.press('Escape');
 await page.locator('.studio-modebar').getByRole('button',{name:/^Cinématiques/}).click();
 await expect(sidebarFolders.getByRole('button',{name:'Radis',exact:true})).toBeVisible();
 await expect(sidebarFolders.getByRole('button',{name:'Rose',exact:true})).toHaveCount(0);
 const persisted=await page.evaluate(root=>JSON.parse(localStorage.getItem('lunaria-collections-v13:'+root)??'null'),library);
 expect(persisted.favoriteFolders).toEqual(names.filter(name=>name!=='Rose').reverse().map(name=>`02_characters/${name}`));
});
test('effectif de vague et roster sont enregistrés sans recopier les statistiques',async({},testInfo)=>{
 await page.getByLabel('Nombre du groupe 1',{exact:true}).fill('7');await page.getByLabel('Nombre du groupe 1',{exact:true}).press('Tab');
 await page.getByLabel('Graines pour la vague éliminée').fill('125');await page.getByLabel('Graines pour la vague éliminée').press('Tab');
 await page.getByRole('tab',{name:/Vague 2/}).click();
 await expect(page.getByLabel('Graines pour la vague éliminée')).toHaveValue('50');
 await page.getByLabel('Graines pour la vague éliminée').fill('80');await page.getByLabel('Graines pour la vague éliminée').press('Tab');
 await page.screenshot({path:testInfo.outputPath('wave-reward.png')});
 await page.getByRole('button',{name:'Plantes disponibles',exact:true}).click();
 await page.getByLabel('Autoriser Lierre',{exact:true}).check();
 const data=await save();expect(data.levels[0].waves[0].groups[0].count).toBe(7);expect(data.levels[0].waves[0].seedReward).toBe(125);expect(data.levels[0].waves[1].seedReward).toBe(80);expect(data.levels[0].allowedPlants).toContain('ivy');
 expect(Object.hasOwn(data.levels[0],'damage')).toBe(false);
});
test('interface simplifiée sans récit ni objectifs bonus',async()=>{
 await expect(page.getByRole('button',{name:'Récit & objectifs bonus',exact:true})).toHaveCount(0);
 await expect(page.getByText(/Objectifs bonus/)).toHaveCount(0);
 await page.getByRole('button',{name:'Événements',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Dialogue pendant la mission'})).toHaveCount(0);
 const data=await save();expect(Object.hasOwn(data.levels[0],'optionalGoals')).toBe(false);
});
for(const changedAsset of [false,true])test(`le niveau sélectionné est lancé dans une copie isolée${changedAsset?' malgré un décor déjà publié différent':''}`,async()=>{
 const game=path.join(temp,'preview-game'),godot=path.join(temp,'fake-godot.exe');
 for(const folder of ['content/design','app/controllers','domain/logic','domain/presentation'])await fs.mkdir(path.join(game,folder),{recursive:true});
 for(const marker of ['project.godot','app/controllers/campaign_flow.gd','domain/logic/event_runtime.gd','domain/presentation/animation_registry.gd'])await fs.writeFile(path.join(game,...marker.split('/')),'marker');
 await fs.writeFile(path.join(game,'content/design/game_content.json'),'{}');await fs.writeFile(godot,'fake');
 if(changedAsset){await fs.mkdir(path.join(game,'LunariaArtLibrary'));await fs.writeFile(path.join(game,'LunariaArtLibrary/pixel.png'),'previous image');}
 await app.evaluate(({dialog},{game,godot})=>{dialog.showOpenDialog=async(...args:any[])=>{const options=args.at(-1);return{canceled:false,filePaths:[options.title?.includes('Godot pour lancer')?godot:game]};};},{game,godot});
 const title=(await page.locator('.gd-section-heading h1').first().textContent())?.trim()??'';
 expect(title).not.toBe('');
 await page.getByRole('button',{name:/Jouer ce niveau/}).click();
 await expect(page.locator('.gd-message')).toContainText(`Lunaria lancé sur « ${title} »`);
 const snapshots=await fs.readdir(path.join(profile,'level-previews'));expect(snapshots).toHaveLength(1);
 const preview=path.join(profile,'level-previews',snapshots[0]);
 expect(await fs.readFile(path.join(game,'content/design/game_content.json'),'utf8')).toBe('{}');
 const published=JSON.parse(await fs.readFile(path.join(preview,'content/design/game_content.json'),'utf8'));
 expect(published.levels.some((level:any)=>level.title===title)).toBe(true);
 if(changedAsset){
  const ref=published.balance.plants[0].visual.sprite.asset;
  expect(ref).toBe('library://pixel.png');
  expect(await fs.readFile(path.join(preview,'LunariaArtLibrary','pixel.png'))).toEqual(PIXEL_PNG);
  expect(await fs.readFile(path.join(game,'LunariaArtLibrary/pixel.png'),'utf8')).toBe('previous image');
  expect(JSON.parse(await fs.readFile(target,'utf8')).balance.plants[0].visual.sprite.asset).toBe('library://pixel.png');
 }
 const settings=JSON.parse(await fs.readFile(path.join(profile,'game-preview.json'),'utf8'));
 expect(settings.gameRoot).toBe(await fs.realpath(game));expect(typeof settings.godotPath).toBe('string');
});
test('Desktop and Android builds sync the project and produce their artifacts',async()=>{
 const repository=path.join(temp,'build-repository'),game=path.join(repository,'game');
 const godot=path.join(temp,'fake-godot.exe');
 await fs.writeFile(godot,'fake');
 await fs.writeFile(path.join(profile,'game-preview.json'),JSON.stringify({godotPath:godot}));
 for(const folder of ['content/design','app/controllers','domain/logic','domain/presentation'])await fs.mkdir(path.join(game,folder),{recursive:true});
 for(const marker of ['project.godot','app/controllers/campaign_flow.gd','domain/logic/event_runtime.gd','domain/presentation/animation_registry.gd'])await fs.writeFile(path.join(game,...marker.split('/')),'marker');
 await fs.writeFile(path.join(game,'content/design/game_content.json'),'{}');
 await app.evaluate(({dialog},game)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[game]});},game);
 await page.locator('.gd-delivery > summary').click();await page.getByRole('button',{name:'Exporter pour PC',exact:true}).click();
 const preview=page.getByRole('dialog',{name:'Exporter sur PC'});
 await expect(preview).toContainText('Jeu local à actualiser');
 await expect(preview).toContainText(await fs.realpath(game));
 await expect(preview).toContainText('Aucun envoi vers Google Play');
 await preview.getByRole('button',{name:'Annuler'}).click();
 expect(await fs.readFile(path.join(game,'content/design/game_content.json'),'utf8')).toBe('{}');
 await expect(fs.stat(path.join(repository,'build/windows/Lunaria.exe'))).rejects.toThrow();
 await page.locator('.gd-delivery > summary').click();await page.getByRole('button',{name:'Exporter pour PC',exact:true}).click();
 await preview.getByRole('button',{name:'Synchroniser et exporter sur PC'}).click();
 await expect(page.locator('.gd-message')).toContainText('Export PC terminé');
 const before=(await fs.stat(path.join(game,'content/design/game_content.json'))).mtimeMs;
 await expect.poll(()=>fs.stat(path.join(repository,'build/windows/Lunaria.exe')).then(s=>s.size)).toBeGreaterThan(0);
 await page.locator('.gd-delivery > summary').click();await page.getByRole('button',{name:'Exporter pour Android',exact:true}).click();
 await expect(page.locator('.gd-message')).toContainText('Export Android terminé');
 expect((await fs.stat(path.join(game,'content/design/game_content.json'))).mtimeMs).toBe(before);
 await expect.poll(()=>fs.stat(path.join(repository,'build/android/Lunaria.apk')).then(s=>s.size)).toBeGreaterThan(0);
 const published=JSON.parse(await fs.readFile(path.join(game,'content/design/game_content.json'),'utf8'));
 expect(published.title).toBe(seedProject().title);
});
test('publication native choisit le projet Godot et ne modifie que le contenu de jeu',async()=>{
 const game=path.join(temp,'game');await fs.mkdir(path.join(game,'content/design'),{recursive:true});
 await fs.mkdir(path.join(game,'domain/logic'),{recursive:true});await fs.mkdir(path.join(game,'domain/presentation'),{recursive:true});await fs.writeFile(path.join(game,'domain/logic/event_runtime.gd'),'extends RefCounted');
 await fs.writeFile(path.join(game,'project.godot'),'[application]\n');
 await fs.writeFile(path.join(game,'content/design/game_content.gd'),'extends RefCounted\n');
 await fs.mkdir(path.join(game,'app/controllers'),{recursive:true});await fs.writeFile(path.join(game,'app/controllers/campaign_flow.gd'),'extends RefCounted\n');
 await fs.writeFile(path.join(game,'domain/presentation/animation_registry.gd'),'extends RefCounted\n');
 await fs.writeFile(path.join(game,'content/design/game_content.json'),JSON.stringify(seedProject()));
 await fs.writeFile(path.join(game,'art.png'),'sentinel');
 await app.evaluate(({dialog},game)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[game]});},game);
 await page.locator('.studio-sections').getByRole('button',{name:'Campagne',exact:true}).click();
 await page.getByLabel('Titre du projet').fill('Campagne publiée');
 await page.locator('.gd-delivery > summary').click();await page.getByRole('button',{name:'Publier la campagne',exact:true}).click();
 const publishDialog=page.getByRole('dialog',{name:'Publier la campagne'});
 await expect(publishDialog).toBeVisible();
 await publishDialog.getByRole('button',{name:'Confirmer la publication',exact:true}).click();
 await expect(page.locator('.gd-message')).toContainText('Publié');
 const document=JSON.parse(await fs.readFile(path.join(game,'content/design/game_content.json'),'utf8'));
 expect(document.title).toBe('Campagne publiée');expect(await fs.readFile(path.join(game,'art.png'),'utf8')).toBe('sentinel');
 expect(JSON.parse(await fs.readFile(path.join(game,'content/design/game_content.json.bak'),'utf8')).title).toBe(seedProject().title);
});
async function preparePlayStoreFixture() {
 const repository=path.join(temp,'play-store-repo'),game=path.join(repository,'game');
 const outDir=path.join(repository,'build','android','play-store');
 for(const folder of ['content/design','app/controllers','domain/logic','domain/presentation'])await fs.mkdir(path.join(game,folder),{recursive:true});
 for(const marker of ['project.godot','app/controllers/campaign_flow.gd','domain/logic/event_runtime.gd','domain/presentation/animation_registry.gd'])await fs.writeFile(path.join(game,...marker.split('/')),'marker');
 await fs.writeFile(path.join(game,'content/design/game_content.json'),'{}');
 await fs.writeFile(path.join(game,'export_presets.cfg'),'[preset.0]\nname="Android"\n[preset.0.options]\nversion/code=15\nversion/name="7.2.0"\npackage/unique_name="com.savelunaria.game"\n');
 await fs.mkdir(outDir,{recursive:true});
 await fs.writeFile(path.join(outDir,'Lunaria-Founder-Edition-17.aab'),'old-bundle');
 await fs.writeFile(path.join(outDir,'Lunaria-17-verification.json'),JSON.stringify({manifest:{versionName:'7.2.0'},signatureVerified:true}));
 await app.evaluate(({dialog},game)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[game]});},game);

 return outDir;
}

async function openPlayStoreDialog() {
 await page.locator('.gd-delivery > summary').click();
 await page.getByRole('button',{name:'Préparer pour Google Play (.aab)',exact:true}).click();
 const dialog=page.getByRole('dialog').filter({has:page.locator('.gd-play-store-dialog')});
 await expect(dialog).toHaveAccessibleName('Déploiement manuel sur Google Play');
 await expect(dialog.getByRole('checkbox',{name:'Publier sur Google Play'})).not.toBeChecked();
 return dialog;
}

test('Play Store release dialog syncs campaign, updates export_presets and builds verified AAB',async()=>{
 const outDir=await preparePlayStoreFixture();
 const dialog=await openPlayStoreDialog();
 await expect(dialog).toContainText('com.savelunaria.game');
 await expect(dialog).toContainText('Dernier bundle local : code 17 (7.2.0)');
 await expect(dialog.getByLabel('Code de version (versionCode)')).toHaveValue('18');
 await expect(dialog.getByLabel('Nom de version affiché (versionName)')).toHaveValue('7.2.1');
 const publish=dialog.getByRole('checkbox',{name:'Publier sur Google Play'});
 await publish.check();
 await expect(dialog).toHaveAccessibleName('Déploiement automatique sur Google Play');
 await publish.uncheck();
 await expect(dialog).toHaveAccessibleName('Déploiement manuel sur Google Play');
 const notesField=dialog.getByLabel('Notes de version (français · pour Play Console)');
 await expect(notesField).toHaveValue(/La serre de Lunaria continue de fleurir/);
 await expect(dialog.getByRole('button',{name:/Botanique/})).toHaveAttribute('aria-pressed','true');
 await dialog.getByRole('button',{name:/Carnet/}).click();
 await expect(dialog.getByRole('button',{name:/Carnet/})).toHaveAttribute('aria-pressed','true');
 await expect(notesField).toHaveValue(/Journal de la serre/);
 await dialog.getByRole('button',{name:'Synchroniser et construire le .aab signé',exact:true}).click();

 await expect(dialog).toContainText('Bundle Google Play signé et vérifié');
 await expect(dialog).toHaveAccessibleName('Fichier prêt pour Google Play Console');
 await expect(dialog).toContainText('Le Studio n’a rien envoyé à Google.');
 await expect(dialog.getByRole('button',{name:'Copier les notes de version'})).toBeVisible();
 await dialog.screenshot({path:test.info().outputPath('play-manual.png')});
 await expect(dialog).not.toContainText('Simulation de publication');
 await expect(dialog.getByLabel('Aperçu des notes de version')).toContainText('Journal de la serre');
 await expect(dialog).toContainText('Signature ✓');
 await expect(dialog).toContainText('API cible 36 ✓');
 await expect(dialog).toContainText('Pages 16 Ko ✓');
 await expect(dialog.getByRole('button',{name:'Ouvrir le dossier du .aab',exact:true})).toBeVisible();
 await expect(dialog.getByRole('button',{name:'Ouvrir Google Play Console',exact:true})).toBeVisible();
 await dialog.locator('footer').getByRole('button',{name:'Fermer',exact:true}).click();
 await expect(dialog).toHaveCount(0);

 const aab=path.join(outDir,'Lunaria-Founder-Edition-18.aab');
 expect((await fs.stat(aab)).size).toBeGreaterThan(0);
 const presets=await fs.readFile(path.join(temp,'play-store-repo','game','export_presets.cfg'),'utf8');
 expect(presets).toContain('version/code=18');
 expect(presets).toContain('version/name="7.2.1"');

 await openPlayStoreDialog();
 await publish.check();
 const submit=dialog.getByRole('button',{name:'Construire et publier en production'});
 await expect(submit).toBeDisabled();
 await dialog.getByRole('button',{name:'Importer la clé JSON'}).click();
 await expect(dialog).toContainText('studio@simulation.iam.gserviceaccount.com');
 await expect(submit).toBeEnabled();
 await notesField.fill('Nouveaux niveaux dans la serre.');
 await submit.scrollIntoViewIfNeeded();
 await dialog.screenshot({path:test.info().outputPath('play-production.png')});
 await submit.click();
 await expect(dialog).toContainText('Simulation de publication en production. Aucun envoi à Google.');
 await expect(dialog).toHaveAccessibleName('Simulation de déploiement');
 await expect(dialog.getByRole('button',{name:/Ouvrir le dossier|Copier les notes/})).toHaveCount(0);
 await dialog.locator('summary').click();
 await expect(dialog.getByLabel('Aperçu des notes de version')).toHaveText('Nouveaux niveaux dans la serre.');
 await expect(dialog).not.toContainText('Fichier prêt pour Google Play Console');
 expect((await fs.stat(path.join(outDir,'Lunaria-Founder-Edition-19.aab'))).size).toBeGreaterThan(0);
 await dialog.locator('footer').getByRole('button',{name:'Fermer',exact:true}).click();
 await openPlayStoreDialog();
 await expect(dialog.getByRole('button',{name:'Synchroniser et construire le .aab signé'})).toBeEnabled();
});

test('Play Store displays the production status without asking for another upload', async () => {
  await preparePlayStoreFixture();
  const cases = [
    ['review', 'Google Play examine ta version', 'Version soumise en production et en cours d’examen par Google.'],
    ['published', 'Version publiée sur Google Play', 'Google Play confirme la publication en production.'],
    ['submitted', 'Version envoyée à Google Play', 'La disponibilité publique reste à confirmer par Google.'],
    ['action', 'Vérifie la version dans la Play Console', 'Version approuvée. La mise en ligne attend ta validation dans la Play Console.'],
    ['unknown', 'Envoi à Google Play non confirmé', 'Vérifie la Play Console avant tout nouvel envoi.'],
    ['failed', 'Envoi à Google Play interrompu', 'Envoi refusé par Google.'],
    ['missing', 'Envoi à Google Play non confirmé', 'Vérifie le statut de cette version'],
  ] as const;
  for (const [status, title, message] of cases) {
    await app.evaluate(({ ipcMain }, { status, message }) => {
      ipcMain.removeHandler('game:play-store-build');
      ipcMain.handle('game:play-store-build', (_event, _project, request) => ({
        ...request, artifact: 'Lunaria.aab', bytes: 122305922, targetSdk: 36, permissions: [],
        pageAlignment: 'PAGE_ALIGNMENT_16K', levels: 11, films: 12, sha256: 'a'.repeat(64),
        publication: status === 'missing' ? undefined : { status, message },
      }));
    }, { status, message });
    const dialog = await openPlayStoreDialog();
    await dialog.getByRole('checkbox', { name: 'Publier sur Google Play' }).check();
    await dialog.getByRole('button', { name: 'Importer la clé JSON' }).click();
    await dialog.getByRole('button', { name: 'Construire et publier en production' }).click();
    await expect(dialog).toHaveAccessibleName(title);
    const attention = ['action', 'failed', 'unknown', 'missing'].includes(status);
    await expect(dialog.getByRole(attention ? 'alert' : 'status')).toContainText(message);
    await expect(dialog).toContainText('v7.2.1 (code 18)');
    await expect(dialog.locator('footer .primary')).toHaveText(attention ? 'Ouvrir Google Play Console' : 'Fermer');
    await expect(dialog.getByRole('button', { name: /Ouvrir le dossier|Copier les notes/ })).toHaveCount(0);
    await expect(dialog.getByLabel('Aperçu des notes de version')).toBeHidden();
    if (status === 'review' || status === 'submitted') {
      await expect(dialog).toContainText('Tu peux fermer cette fenêtre.');
    }
    await dialog.screenshot({ path: test.info().outputPath('play-' + status + '.png') });
    await dialog.locator('summary').click();
    await expect(dialog.getByLabel('Aperçu des notes de version')).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Ouvrir le dossier du .aab' })).toHaveCount(status === 'failed' ? 1 : 0);
    await dialog.locator('footer').getByRole('button', { name: 'Fermer' }).click();
  }
});
