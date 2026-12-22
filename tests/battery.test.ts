import test from 'node:test';
import assert from 'node:assert/strict';
import {seedProject} from '../src/shared/game/seed.js';
import {installBattery, BATTERY} from '../src/shared/game/battery.js';
import {parseGameProject} from '../src/shared/game/validation.js';
import {createProjectLevel} from '../src/shared/game/levelManagement.js';
import {compilePublishedCampaign} from '../src/shared/game/publishCompiler.js';
import {resolveAnimation} from '../src/shared/presentation/runtime.js';

test('a battery wave keeps its custom discharge, artwork and attack marker', () => {
  const project = seedProject();
  createProjectLevel(project, {kind: 'campaign', beforeId: null});
  project.levels[0]!.waves[0]!.groups[0]!.enemyId = BATTERY.id;
  const settings = {radius: 1.25, damage: 37};
  project.balance.enemies.find(e => e.id === BATTERY.id)!.rules!.discharge = settings;
  const before = structuredClone(project);
  installBattery(project);
  assert.deepEqual(project, before);
  const compiled = compilePublishedCampaign(parseGameProject(JSON.parse(JSON.stringify(project))));
  const enemy = compiled.project.balance.enemies.find(e => e.id === BATTERY.id)!;
  assert.deepEqual(enemy.rules!.discharge, settings);
  assert.deepEqual(enemy.ability_ids, ['ab_battery_arc']);
  const attack = compiled.project.combat!.abilities.find(a => a.id === 'ab_battery_arc')!;
  assert.equal(attack.delivery, 'instant');
  assert.equal(attack.selection, 'one');
  assert.equal(attack.rowRadius, 0);
  assert.equal(attack.priority, 'nearest');
  assert.equal(attack.rangeSource, 'species');
  assert.equal(enemy.reach, 1.1);
  assert.equal(!!attack.mechanics?.contact, false);
  assert.equal(attack.presentation!.releaseCue.vfxId, 'vfx_battery_arc');
  assert.equal(attack.presentation!.releaseCue.soundId, 'sound_battery_arc');
  assert.ok(compiled.assets.some(a => a.ref === 'library://combat/audio/battery_arc.wav'));
  assert.ok(compiled.assets.some(a => a.ref === BATTERY.visual!.sprite.asset));
  for (const slot of ['idle','move','hit','attack','death','spawn']) {
    const clip = resolveAnimation(compiled.project, enemy, slot)!;
    assert.equal(clip.ownerSpeciesId, BATTERY.id);
    if (slot === 'attack') assert.equal(clip.markers.filter(m => m.type === 'release').length, 1);
  }
});

test('invalid discharge settings cannot be published', () => {
  for (const change of [{damage: -1}, {radius: 3.1}, {radius: 0}]) {
    const p = seedProject();
    Object.assign(p.balance.enemies.find(e => e.id === BATTERY.id)!.rules!.discharge!, change);
    assert.throws(() => parseGameProject(p));
  }
  const p = seedProject();
  p.balance.enemies.find(e => e.id === BATTERY.id)!.rules!.boss = true;
  assert.throws(() => parseGameProject(p));
});
