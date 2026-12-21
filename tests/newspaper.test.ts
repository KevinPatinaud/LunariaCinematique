import test from 'node:test';
import assert from 'node:assert/strict';
import {seedProject} from '../src/shared/game/seed.js';
import {installNewspaper} from '../src/shared/game/newspaper.js';
import {gameIssues,parseGameProject} from '../src/shared/game/validation.js';
import {resolveAnimation} from '../src/shared/presentation/runtime.js';
import {compilePublishedCampaign} from '../src/shared/game/publishCompiler.js';

test('newspaper flight and contact are available without editing the existing waves',()=>{
  const project=seedProject();
  const enemy=project.balance.enemies.find(e=>e.id==='newspaper')!;
  assert.equal(enemy.rules?.paperFlight?.wetSpeedFactor,.3);
  assert.equal(enemy.rules?.paperFlight?.drySeconds,3);
  const old=structuredClone(project);
  installNewspaper(project);
  assert.deepEqual(project,old);
  const saved=parseGameProject(JSON.parse(JSON.stringify(project)));
  assert.deepEqual(gameIssues(saved).filter(i=>i.severity==='error'),[]);
  for (const slot of ['idle','move','attack','gust','soak','roll','headbutt','dry'])
    assert.equal(resolveAnimation(saved,enemy,slot)?.ownerSpeciesId,'newspaper');
  assert.equal(saved.levels.some(l=>l.waves.some(w=>w.groups.some(g=>g.enemyId===enemy.id))),false);
  assert.deepEqual(compilePublishedCampaign(saved).project.balance.enemies.find(e=>e.id===enemy.id)?.rules,enemy.rules);
});
test('newspaper flight rejects inverted intervals and unreachable drying times',()=>{
  const p=seedProject(),rules=p.balance.enemies.find(e=>e.id==='newspaper')!.rules!;
  for(const delta of [{gustMin:10,gustMax:6},{drySeconds:16},{wetSpeedFactor:0}]){
    const original=rules.paperFlight!;
    rules.paperFlight={...original,...delta};
    assert.throws(()=>parseGameProject(p));
    rules.paperFlight=original;
  }
});
