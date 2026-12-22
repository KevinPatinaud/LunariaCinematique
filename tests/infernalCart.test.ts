import {createProjectLevel} from '../src/shared/game/levelManagement.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {seedProject} from '../src/shared/game/seed.js';
import {installCart} from '../src/shared/game/infernalCart.js';
import {parseGameProject} from '../src/shared/game/validation.js';
import {producedEnemies} from '../src/shared/game/enemyRules.js';
import {resolveAnimation} from '../src/shared/presentation/runtime.js';
import {compilePublishedCampaign} from '../src/shared/game/publishCompiler.js';

test('a cart wave preserves both phases and includes its passengers',()=>{
  const project=seedProject();
  const old=structuredClone(project);
  installCart(project);
  assert.deepEqual(project,old);
  const cart=project.balance.enemies.find(e=>e.id==='infernal_cart')!;
  assert.deepEqual(producedEnemies(project.balance.enemies,[cart.id]),[cart.id,'runner']);
  createProjectLevel(project,{kind:"campaign",beforeId:null});
  project.levels[0]!.waves[0]!.groups[0]!.enemyId=cart.id;
  const saved=parseGameProject(JSON.parse(JSON.stringify(project)));
  for(const slot of ['move','attack','empty','ram','rebound','leap','hop'])
    assert.equal(resolveAnimation(saved,cart,slot)?.ownerSpeciesId,cart.id);
  assert.deepEqual(compilePublishedCampaign(saved).project.balance.enemies.find(e=>e.id===cart.id)?.rules,cart.rules);
});
test('cart blocks recursive passengers and inverted phase tuning',()=>{
  const p=seedProject(),r=p.balance.enemies.find(e=>e.id==='infernal_cart')!.rules!,ram=r.ram!;
  for(const change of [{passengerId:'missing'},{passengerId:'infernal_cart'},{emptySpeedFactor:1},{emptyDamageFactor:1},{emptyWarning:ram.warning}]){
    r.ram={...ram,...change};
    assert.throws(()=>parseGameProject(p));
  }
});
