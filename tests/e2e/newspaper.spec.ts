import {test, expect, _electron, type ElectronApplication} from '@playwright/test';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
import {seedProject} from '../../src/shared/game/seed.js';
import {newLevel} from '../../src/shared/game/types.js';

test('newspaper settings and wave survive a Studio save',async({},info)=>{
  test.setTimeout(180000);
  const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
  const temp=await fs.mkdtemp(path.join(os.tmpdir(),'lunaria-newspaper-'));
  const profile=path.join(temp,'profile'),target=path.join(temp,'newspaper.game.json');
  let app:ElectronApplication|undefined;
  try{
    await fs.mkdir(profile);
    await fs.writeFile(path.join(profile,'settings.json'),JSON.stringify({libraryRoot:'C:/dev/Lunaria/LunariaArtLibrary'}));
    const project=seedProject();
    project.levels=[newLevel(['radish'],'newspaper')];
    project.campaign={steps:[{id:'step_newspaper',kind:'level',levelId:project.levels[0].id}],cinematics:[]};
    await fs.writeFile(target,JSON.stringify(project));
    const env=Object.fromEntries(Object.entries(process.env).filter((e):e is [string,string]=>typeof e[1]==='string'));
    delete env.LUNARIA_DEV_URL;
    app=await _electron.launch({args:[root],env:{...env,LUNARIA_E2E:'1',LUNARIA_TEST_USER_DATA:profile},timeout:90000});
    const page=await app.firstWindow();
    await page.waitForURL('app://studio/index.html');
    await app.evaluate(({dialog},file)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[file]});},target);
    await page.locator('.studio-modebar').getByRole('button',{name:/^Niveaux/}).click();
    await page.getByRole('button',{name:'Actions du fichier projet'}).click();
    await page.getByRole('button',{name:'Ouvrir un projet…',exact:true}).click();
    await expect(page.locator('.gd-message')).toContainText('Projet ouvert.',{timeout:30000});
    await page.locator('.gd-message button').click();
    await page.locator('.studio-sections').getByRole('button',{name:/^Ennemis/}).click();
    await page.getByRole('complementary',{name:'Catalogue des ennemis'}).getByRole('button',{name:/^Le Journal/}).click();
    await page.getByRole('button',{name:'Règles du plateau',exact:true}).click();
    await expect(page.getByLabel('Vitesse mouillée (%)')).toHaveValue('30');
    const drying=page.getByLabel('Séchage après la pluie (s)');
    await expect(drying).toHaveValue('3');
    await drying.fill('4');
    await drying.press('Tab');
    await page.screenshot({path:info.outputPath('newspaper.png')});
    await page.locator('.studio-modebar').getByRole('button',{name:'Enregistrer le projet'}).click();
    await expect.poll(async()=>JSON.parse(await fs.readFile(target,'utf8')).balance.enemies.find((e:{id:string})=>e.id==='newspaper').rules.paperFlight.drySeconds,{timeout:20000}).toBe(4);
    expect(JSON.parse(await fs.readFile(target,'utf8')).levels[0].waves[0].groups[0].enemyId).toBe('newspaper');
  }finally{
    if(app){
      await app.evaluate(({BrowserWindow})=>{for(const win of BrowserWindow.getAllWindows())win.destroy();}).catch(()=>undefined);
      await app.close();
    }
    await fs.rm(temp,{recursive:true,force:true});
  }
});
