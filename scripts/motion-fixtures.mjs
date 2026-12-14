// Run after `npm test`. Fixtures are a language-neutral contract, not a Godot execution.
import { mkdir, writeFile } from 'node:fs/promises';
import { newActor } from '../dist-tests/src/shared/model.js';
import { motionLabels, newMotion, newMovement, actorPose, actorAnchor } from '../dist-tests/src/shared/motion.js';
import { movementTimingAt } from '../dist-tests/src/shared/presentation/cinematicMotion.js';
const asset={name:'Test',ref:'library://07_props/panneau.png'},vectors=[];
for(const preset of Object.keys(motionLabels))for(const pivot of ['top','center','bottom'])for(const flipX of [false,true])for(const loop of [false,true]){
 const actor={...newActor(asset,.8,.18,.36),id:'actor',role:'prop',rotation:31,pivot,flipX,entry:{preset:'fade',delay:.2,duration:.6},motion:{...newMotion(preset),period:2.4,delay:.1,reverse:flipX,loop}};
 actor.movement={...newMovement(actor),dx:.2,dy:-.1,delay:.15,repeat:'pingpong',duration:1.7};
 const start=actor.entry.delay+actor.entry.duration+actor.motion.delay,period=actor.motion.period;
 for(const elapsed of [0,.3,1.5,3.7,9.1,start,start+period*(1-1e-6),start+period,start+period*(1+1e-6),start+2*period]){
 const pose=actorPose(actor,elapsed),anchor=actorAnchor(actor,elapsed,true,.3,.22);
 vectors.push({actor,elapsed,expected:{x:pose.x,y:pose.y,opacity:pose.opacity,rotation:pose.rotation,scale:pose.scale,pivotX:pose.pivotX,pivotY:pose.pivotY,anchorX:anchor.x,anchorY:anchor.y}});
 }
}
for (const movement of [
  { dx: 0.25, dy: 0, bend: -0.12, easing: 'linear', repeat: 'pingpong' },
  { dx: 0, dy: 0.3, bend: 0.24, easing: 'smooth', repeat: 'once' },
  { dx: -0.15, dy: -0.2, bend: 0.3, easing: 'smooth', repeat: 'pingpong' },
]) {
  const actor = { ...newActor(asset, 0.8, 0.18, 0.36), id: 'curved-actor',
    movement: { enabled: true, duration: 2, delay: 0.5, ...movement } };
  actor.exit = movement.repeat === 'once' ? { preset: 'fade', start: 1, duration: 1 } : undefined;
  for (const elapsed of [0.5, 0.8, 1.5, 2.31, 2.5, 2.69, 4.5]) {
    const pose = actorPose(actor, elapsed);
    const timing = movementTimingAt(actor, elapsed);
    vectors.push({ actor, elapsed, expected: { x: pose.x, y: pose.y, ...(actor.exit ? { opacity: pose.opacity } : {}) },
      expectedTiming: { traveled_px: timing.traveledPx, direction_x: timing.directionX } });
  }
}
for (const spec of [
  { entry: { preset: 'fade', delay: 0.4, duration: 0.8 }, movement: { mode: 'arrive', dx: -0.22, dy: 0.08, duration: 1.4, delay: 0, easing: 'smooth', repeat: 'once' } },
  { entry: { preset: 'fade', delay: 0.3, duration: 1.0 }, movement: { mode: 'arrive', dx: -0.25, dy: -0.05, bend: -0.14, duration: 1.8, delay: 0.1, easing: 'linear', repeat: 'pingpong' } },
  { entry: { preset: 'left', delay: 0.2, duration: 0.6 }, movement: { mode: 'arrive', dx: 0.2, dy: 0.1, bend: 0.18, duration: 1.2, delay: 0.2, easing: 'smooth', repeat: 'once' } },
  { entry: { preset: 'fade', delay: 0.2, duration: 0.8 }, movement: { mode: 'arrive', dx: -0.2, dy: 0, duration: 2, delay: 0, easing: 'linear', repeat: 'once' }, exit: { preset: 'fade', start: 1.2, duration: 0.8 } },
]) {
  const actor = { ...newActor(asset, 0.8, 0.48, 0.44), id: 'arrival-actor', entry: spec.entry,
    movement: { enabled: true, ...spec.movement }, ...(spec.exit ? { exit: spec.exit } : {}) };
  for (const elapsed of [0, 0.2, 0.4, 0.7, 1.0, 1.4, 1.8, 2.2, 3.0, 4.2]) {
    const pose = actorPose(actor, elapsed);
    const timing = movementTimingAt(actor, elapsed);
    vectors.push({ actor, elapsed, expected: { x: pose.x, y: pose.y, opacity: pose.opacity },
      expectedTiming: { traveled_px: timing.traveledPx, direction_x: timing.directionX } });
  }
}
await mkdir('godot/tests',{recursive:true});
await writeFile('godot/tests/motion_vectors.json',JSON.stringify(vectors,null,2)+'\n');
console.log(`${vectors.length} motion vectors written (Godot parity NOT executed by this script).`);
