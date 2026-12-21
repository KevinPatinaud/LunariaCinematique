import {test,expect,_electron,type ElectronApplication} from '@playwright/test';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');

test('Lavender shows healing and relay timing in a new project',async()=>{
 test.setTimeout(90000);
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'lunaria-lavender-'));
 const target=path.join(dir,'lavender.game.json');
 const env=Object.fromEntries(Object.entries(process.env).filter((e):e is [string,string]=>typeof e[1]==='string'));
 delete env.LUNARIA_DEV_URL;
 let app:ElectronApplication|undefined;
 try{
  app=await _electron.launch({args:[ROOT],env:{...env,LUNARIA_E2E:'1',LUNARIA_TEST_USER_DATA:path.join(dir,'profile')}});
  const page=await app.firstWindow();
  await page.waitForURL('app://studio/index.html');
  await app.evaluate(({dialog},file)=>{dialog.showSaveDialog=async()=>({canceled:false,filePath:file});dialog.showMessageBox=async()=>({response:1,checkboxChecked:false});},target);
  await page.locator('.studio-sections').getByRole('button',{name:/^Plantes/}).click();

  await page.getByRole('complementary',{name:'Catalogue des plantes'}).getByRole('button',{name:/^Lavande/}).click();
  await page.getByRole('button',{name:'Capacités',exact:true}).click();
  await expect(page.getByLabel('Nom de la capacité')).toHaveValue('Brume bienfaisante');
  await page.getByText('Cible d’essai et calcul des résultats',{exact:true}).click();
  const probe=page.locator('.gd-combat-probe');
  await probe.locator('summary').click();
  await expect(probe).toContainText('cible blessée');
  await expect(probe).toContainText('3 s');
  await expect(probe).toContainText('9 PV');
  await expect(probe.locator('tbody tr')).toHaveCount(4);
  await expect(probe.locator('tbody td:nth-child(4)')).toHaveText(['9.0','9.0','9.0','9.0']);
  await page.locator('.studio-modebar').getByRole('button',{name:'Enregistrer le projet'}).click();
  await expect(page.locator('.gd-message')).toContainText('enregistrés');
  const saved=JSON.parse(await fs.readFile(target,'utf8'));
  expect(saved.combat.effects.find((x:{id:string})=>x.id==='fx_lavender_mist')).toMatchObject({duration:4,amount:9,tickInterval:1});
 }finally{
  if(app){const child=app.process();try{await app.evaluate(({app})=>{setTimeout(()=>app.exit(0),0);});}catch{}await Promise.race([app.close().catch(()=>{}),new Promise<void>(resolve=>setTimeout(resolve,5000))]);if(child.exitCode===null)child.kill();}
  await fs.rm(dir,{recursive:true,force:true,maxRetries:15,retryDelay:200});
 }
});
