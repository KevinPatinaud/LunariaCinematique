import test from 'node:test';
import assert from 'node:assert/strict';
import { newActor, newCinematic, newBubble, copy, removeActor, upgradeCinematicFormat, type Actor, type Asset, type MotionPreset } from '../src/shared/model.js';
import { newMotion, newMovement, restPose, actorPose, actorAnchor, actorTransform, travelOffset, actorVisualBox, entryEnd, movementStart, setMovementDestination, setMovementBend } from '../src/shared/motion.js';
import { bubbleTarget, cameraTransform, prepareCinematic } from '../src/shared/geometry.js';
import { parseCinematic, validationIssues } from '../src/shared/schema.js';
import { classifyAsset } from '../src/shared/assets.js';
import { assetMatchesTab } from '../src/shared/libraryBrowser.js';
import { resizeActor, centeredObject } from '../src/shared/editing.js';
import { duplicateObjects, smartDuplicate, createTemplate, moveObjects, applyObjectChanges } from '../src/shared/studio.js';
import { createHistory, historyReducer } from '../src/shared/history.js';
import { editCommand } from '../src/shared/commands.js';
import { diagnose } from '../src/shared/diagnostics.js';
import { movementTimingAt } from '../src/shared/presentation/cinematicMotion.js';
const asset: Asset = {ref:'library://07_props/lanterne.png', path:'07_props/lanterne.png', folder:'07_props', kind:'prop',name:'Lanterne',bytes:1,modified:1,url:'x',thumbnail:'x'};
const actor = (): Actor => newActor(asset,0.8,0.2,0.45);
const near = (a:number,b:number,e=1e-6) => assert.ok(Math.abs(a-b)<e, `${a} != ${b}`);
const samePose = (a: ReturnType<typeof actorPose>, b: ReturnType<typeof actorPose>) => {for(const k of ['x','y','opacity','rotation','scale','pivotX','pivotY'] as const)near(a[k],b[k]);};
for (const path of ['07_props/lanterne.png','props/pierre.png','objets/table.png','02_africa/oasis/objets/table.png','01_europe/decoration/table.png','Objets de décoration/Meubles/table.png','07_Décorations/rose.png','accessoires/arrosoir.png','mobilier/table.png']) test(`classify decoration path: ${path}`,()=>assert.equal(classifyAsset(path),'prop'));
for (const path of ['01_europe/lunaria/decor.png','05_environments/serre.png','01_europe/decors/serre.png']) test(`background classification unchanged: ${path}`,()=>assert.equal(classifyAsset(path),'environment'));
test('prop has its own tab and is not a background/character/UI',()=>{
 assert.equal(assetMatchesTab(asset,'prop'),true);for(const tab of ['character','environment','audio','ui'] as const)assert.equal(assetMatchesTab(asset,tab),false);
});
test('legacy scene stays version 1 without motion fields',()=>{const d=newCinematic();d.shots[0].actors=[actor()];assert.equal(parseCinematic(prepareCinematic(d)).schemaVersion,1);});
test('decoration role explicitly upgrades to version 2; old reader cannot ignore it',()=>{const d=newCinematic();d.shots[0].actors=[{...actor(),role:'prop'}];assert.ok(validationIssues(d).length);upgradeCinematicFormat(d);assert.equal(parseCinematic(d).schemaVersion,2);});
test('prepare makes format 2 without mutating source',()=>{const d=newCinematic();d.shots[0].actors=[{...actor(),motion:newMotion('float')}];const out=prepareCinematic(d);assert.equal(out.schemaVersion,2);assert.equal(d.schemaVersion,1);assert.equal(parseCinematic(out).shots[0].actors[0].motion?.preset,'float');});
test('new format round-trips without image payloads',()=>{const d=newCinematic();d.shots[0].actors=[{...actor(),role:'prop',motion:newMotion('sway'),movement:newMovement(actor())}];upgradeCinematicFormat(d);assert.deepEqual(parseCinematic(JSON.parse(JSON.stringify(d))),d);assert.ok(!JSON.stringify(d).includes('base64'));});
test('untouched old pose is stable over arbitrary times',()=>{const a=actor();for(const t of [-1,0,1,60,Infinity,NaN])samePose(actorPose(a,t),restPose(a));});
test('a 2.3 second entrance delay hides the character until its fade begins',()=>{
 const a=actor();a.entry={preset:'fade',duration:.8,delay:2.3};
 near(actorPose(a,2.29).opacity,0);
 near(actorPose(a,2.3).opacity,0);
 assert.ok(actorPose(a,2.7).opacity>0);
 near(actorPose(a,3.1).opacity,a.opacity);
});
const presets:MotionPreset[]=['float','sway','pulse','spin','shake','bounce'];
for(const preset of presets) {
 test(`${preset}: motion starts from rest`,()=>{const a={...actor(),motion:newMotion(preset)};samePose(actorPose(a,0),restPose(a));});
 test(`${preset}: looping periodicity and deterministic scrub`,()=>{const a={...actor(),motion:newMotion(preset)};const t=a.motion.period*.27;const x=actorPose(a,t);actorPose(a,150);samePose(actorPose(a,t),x);samePose(actorPose(a,t+a.motion.period*3),x);});
 test(`${preset}: one-shot returns to rest`,()=>{const a={...actor(),motion:{...newMotion(preset),loop:false}};samePose(actorPose(a,a.motion.period),restPose(a));samePose(actorPose(a,200),restPose(a));});
 test(`${preset}: entrance and separate delay precede motion`,()=>{const a=actor();a.entry={preset:'fade',duration:1,delay:.5};a.motion={...newMotion(preset),delay:2};samePose(actorPose(a,3.5),restPose(a));const baseline=actorPose({...a,entry:{preset:'none',duration:1,delay:0},motion:{...a.motion,delay:0}},.6);samePose(actorPose(a,4.1),baseline);});
}
test('float amplitude is measured in logical pixels',()=>{const a=actor();a.motion={...newMotion('float'),intensity:1,period:4};near(actorPose(a,1).y,a.y*900-45);});
test('sway adds to static angle rather than overwriting it',()=>{const a=actor();a.rotation=15;a.motion={...newMotion('sway'),intensity:.5,period:4};near(actorPose(a,1).rotation,25);});
test('reverse spin reverses angle, not texture orientation',()=>{const a=actor();a.motion={...newMotion('spin'),period:4};near(actorPose(a,1).rotation,90);a.motion.reverse=true;near(actorPose(a,1).rotation,-90);assert.equal(a.flipX,false);});
test('pulse never scales to zero',()=>{const a=actor();a.motion={...newMotion('pulse'),intensity:1,period:4};near(actorPose(a,3).scale,.88);});
test('bottom pivot stays fixed during breathing',()=>{const a=actor();a.pivot='bottom';a.motion=newMotion('pulse');const before=actorAnchor(a,0,true,.5,1);const after=actorAnchor(a,1,true,.5,1);near(before.x,after.x);near(before.y,after.y);});
test('top pivot stays fixed during sway',()=>{const a=actor();a.pivot='top';a.motion=newMotion('sway');const before=actorAnchor(a,0,true,.5,0);const after=actorAnchor(a,1,true,.5,0);near(before.x,after.x);near(before.y,after.y);});
test('disabled travel is a no-op',()=>{const a=actor();a.movement={...newMovement(a),enabled:false};samePose(actorPose(a,200),restPose(a));});
test('one-way travel holds exact end even during long player dialogue',()=>{const a=actor();a.movement={...newMovement(a),dx:.3,dy:-.1,duration:2};near(actorPose(a,2).x,(a.x+.3)*1600);near(actorPose(a,2000).y,(a.y-.1)*900);});
test('linear and smooth travel interpolation differ before midpoint',()=>{const a=actor();a.movement={...newMovement(a),dx:.4,duration:4,easing:'linear'};near(travelOffset(a,1).x,.1*1600);a.movement.easing='smooth';near(travelOffset(a,1).x,.4*1600*.15625);});
test('pingpong covers forward, reverse and several whole cycles',()=>{const a=actor();a.movement={...newMovement(a),dx:.2,dy:0,duration:2,repeat:'pingpong'};near(travelOffset(a,2).x,320);near(travelOffset(a,3).x,160);near(travelOffset(a,4).x,0);near(travelOffset(a,10).x,320);});
test('bending the path keeps both endpoints and makes the walk follow the arc length', () => {
  const a = actor();
  const straight = { ...newMovement(a), dx: 0.25, dy: 0, duration: 2, easing: 'linear', repeat: 'pingpong' } as const;
  a.movement = setMovementBend(straight, 25, -90);
  near(a.movement.bend!, -0.1);
  assert.deepEqual(travelOffset(a, 0), { x: 0, y: 0 });
  assert.deepEqual(travelOffset(a, 1), { x: 200, y: -90 });
  assert.deepEqual(travelOffset(a, 2), { x: 400, y: 0 });
  assert.deepEqual(travelOffset(a, 3), travelOffset(a, 1));
  assert.deepEqual(travelOffset(a, 4), travelOffset(a, 0));
  const timing = movementTimingAt(a, 1);
  assert.ok(timing.traveledPx > 200);
  near(movementTimingAt(a, 0.5).traveledPx, timing.traveledPx / 2);
  near(movementTimingAt(a, 3).traveledPx, timing.traveledPx * 3);
  assert.equal(movementTimingAt(a, 3).directionX, -1);
});

test('facing follows the horizontal tangent and an overlapping destination stays put', () => {
  const a = actor();
  a.movement = { ...newMovement(a), dx: 0, dy: 0.3, bend: 0.15, duration: 2, easing: 'linear' };
  assert.equal(movementTimingAt(a, 0.5).directionX, -1);
  assert.equal(movementTimingAt(a, 1).directionX, 0);
  assert.equal(movementTimingAt(a, 1.5).directionX, 1);
  a.movement.dy = 0;
  assert.deepEqual(travelOffset(a, 1), { x: 0, y: 0 });
  assert.equal(movementTimingAt(a, 1).traveling, false);
});

test('curvature is optional, preserved when parsed, and bounded', () => {
  const d = newCinematic(), a = actor();
  a.movement = { ...newMovement(a), bend: -0.15 };
  d.shots[0].actors = [a];
  upgradeCinematicFormat(d);
  assert.equal(parseCinematic(JSON.parse(JSON.stringify(d))).shots[0].actors[0].movement?.bend, -0.15);
  a.movement.bend = 1.01;
  assert.ok(validationIssues(d).some(issue => JSON.stringify(issue).includes('movement.bend')));
});
test('travel begins after entrance then its own delay',()=>{const a=actor();a.entry={preset:'left',delay:1,duration:2};a.movement={...newMovement(a),delay:1,duration:2};assert.equal(entryEnd(a),3);near(travelOffset(a,4).x,0);near(travelOffset(a,5).x,a.movement.dx*800);});
test('no-entrance ignores unused delay/duration',()=>{const a=actor();a.entry={preset:'none',delay:99,duration:8};a.movement=newMovement(a);assert.equal(entryEnd(a),0);assert.ok(travelOffset(a,1).x>0);});
test('travel + effect compose additively without modifying image dimensions',()=>{const a=actor();a.movement={...newMovement(a),dx:.1,dy:.1,duration:1};a.motion={...newMotion('float'),period:4,intensity:1};const pose=actorPose(a,1);near(pose.x,(a.x+.1)*1600);near(pose.y,(a.y+.1)*900-45);near(a.height,.43);});
test('destination uses relative offsets and finite clamps',()=>{const a=actor();const m=setMovementDestination(a,.7,.3);near(a.x+m.dx,.7);near(a.y+m.dy,.3);assert.equal(a.movement,undefined);near(a.x+setMovementDestination(a,10,NaN).dx,2);});
test('group move preserves the same relative travel',()=>{const d=newCinematic(),a=actor();a.movement=newMovement(a);d.shots[0].actors=[a];const before=copy(a.movement);applyObjectChanges(d.shots[0],moveObjects(d.shots[0],[a.id],.1,.1));assert.deepEqual(a.movement,before);near(a.x,.3);});
test('actor duplication clones movement settings and does not share references',()=>{const d=newCinematic(),a=actor();a.movement=newMovement(a);a.motion=newMotion('float');d.shots[0].actors=[a];duplicateObjects(d.shots[0],[a.id]);const b=d.shots[0].actors[1];assert.deepEqual(b.movement,a.movement);b.motion!.intensity=1;assert.notEqual(b.motion!.intensity,a.motion.intensity);});
test('plan duplication keeps same animation timing',()=>{const d=newCinematic(),a=actor();a.movement=newMovement(a);a.motion=newMotion('spin');d.shots[0].actors=[a];const b=smartDuplicate(d.shots[0],{dialogues:true,entrances:true,audio:true});assert.deepEqual(a.movement,b.actors[0].movement);assert.notEqual(a.id,b.actors[0].id);});
test('continue plan places completed one-way travel at endpoint without replaying it',()=>{const d=newCinematic(),a=actor();a.movement={...newMovement(a),duration:2};a.motion=newMotion('pulse');d.shots[0].actors=[a];const next=createTemplate(d.shots[0],'continue');near(next.actors[0].x,a.x+a.movement.dx);assert.equal(next.actors[0].movement?.enabled,false);assert.deepEqual(next.actors[0].motion,a.motion);});
test('dialogue template does not select decorative objects as the default speakers',()=>{const d=newCinematic(),a={...actor(),role:'prop' as const};d.shots[0].actors=[a,actor()];assert.throws(()=>createTemplate(d.shots[0],'dialogue'));});
test('undo/redo of effect also restores the format version',()=>{const d=newCinematic();d.shots[0].actors=[actor()];let h=createHistory(d);const cmd=editCommand(d,n=>{n.shots[0].actors[0].motion=newMotion('spin');upgradeCinematicFormat(n);},'Effet');h=historyReducer(h,{type:'execute',command:cmd});assert.equal(h.present.schemaVersion,2);h=historyReducer(h,{type:'undo'});assert.equal(h.present.schemaVersion,1);h=historyReducer(h,{type:'redo'});assert.equal(h.present.shots[0].actors[0].motion?.preset,'spin');});
for(const pivot of ['top','center','bottom'] as const) for(const angle of [-60,0,75]) test(`rotated resize keeps opposite corner, pivot ${pivot}, angle ${angle}`,()=>{const a=actor();a.pivot=pivot;a.rotation=angle;const before=actorAnchor(a,0,false,0,0);const box=resizeActor(a,'se',.1,.08);const after=actorAnchor({...a,...box},0,false,0,0);near(before.x,after.x);near(before.y,after.y);near(box.width/box.height,a.width/a.height);});
test('visual bounds account for static angle and can be centered',()=>{const a=actor();a.rotation=90;a.pivot='top';const visual=actorVisualBox(a);near(visual.width*1600,a.height*900);near(visual.height*900,a.width*1600);Object.assign(a,centeredObject(a));const center=actorVisualBox(a);near(center.x+center.width/2,.5);near(center.y+center.height/2,.5);});
test('SVG transform contains the authored pivot/rotation/scale',()=>{const a=actor();a.pivot='bottom';a.rotation=32;const value=actorTransform(restPose(a));assert.match(value,/rotate\(32\)/);assert.match(value,/scale\(1\)/);assert.ok(value.includes(String(a.height*900)));});
test('bubble tail follows motion, pivot, camera and flip',()=>{const d=newCinematic(),s=d.shots[0],a=actor();a.rotation=40;a.pivot='bottom';a.flipX=true;a.motion=newMotion('pulse');a.movement=newMovement(a);s.actors=[a];s.camera.preset='zoom_in';const b=newBubble(a.id),t=1.2,c=cameraTransform(s,t),head=actorAnchor(a,t);const target=bubbleTarget(b,s,t,true);near(target.x,head.x*c.zoom+c.x);near(target.y,head.y*c.zoom+c.y);const preview=bubbleTarget(b,s,t,true,false);near(preview.x,head.x);near(preview.y,head.y);});
test('deleting rotated speaker preserves free tail at resting anchor',()=>{const d=newCinematic(),s=d.shots[0],a=actor();a.rotation=60;a.pivot='top';s.actors=[a];s.bubbles=[newBubble(a.id)];const head=bubbleTarget(s.bubbles[0],s,0,false);removeActor(s,a.id);const free=bubbleTarget(s.bubbles[0],s,0,false);near(head.x,free.x);near(head.y,free.y);});
for(const [key,value] of [['period',0],['period',NaN],['period',61],['delay',-1],['intensity',1.1],['preset','execute_script'],['loop','yes']] as const) test(`schema rejects invalid motion ${key}=${value}`,()=>{const d=newCinematic();const a=actor();a.motion=newMotion();(a.motion as unknown as Record<string,unknown>)[key]=value;d.shots[0].actors=[a];d.schemaVersion=2;assert.ok(validationIssues(d).length);});
for(const [key,value] of [['dx',4],['dy',NaN],['duration',0],['delay',-1],['easing','evil'],['repeat','invalid']] as const) test(`schema rejects invalid movement ${key}=${value}`,()=>{const d=newCinematic();const a=actor();a.movement=newMovement(a);(a.movement as unknown as Record<string,unknown>)[key]=value;d.shots[0].actors=[a];d.schemaVersion=2;assert.ok(validationIssues(d).length);});
test('diagnostics warns about late movement without rejecting the cinematic',()=>{const d=newCinematic(),a=actor();a.movement={...newMovement(a),duration:10};d.shots[0].actors=[a];upgradeCinematicFormat(d);const issues=diagnose(d,[asset],true);assert.ok(issues.some(i=>i.message.includes('trajet')&&i.severity==='warning'));assert.equal(validationIssues(d).length,0);});
test('diagnostics distinguishes intentional exits from missing assets',()=>{const d=newCinematic(),a=actor();a.movement={...newMovement(a),dx:1.5};d.shots[0].actors=[a];upgradeCinematicFormat(d);assert.ok(diagnose(d,[asset],true).some(i=>i.message.includes('destination')&&i.severity==='info'));});
test('diagnostics catches delayed effects',()=>{const d=newCinematic(),a=actor();a.motion={...newMotion(),delay:8};d.shots[0].actors=[a];upgradeCinematicFormat(d);assert.ok(diagnose(d,[asset],true).some(i=>i.message.includes('effet')&&i.severity==='warning'));});
test('diagnostics catches stationary trajectories',()=>{const d=newCinematic(),a=actor();a.movement={...newMovement(a),dx:0,dy:0};d.shots[0].actors=[a];upgradeCinematicFormat(d);assert.ok(diagnose(d,[asset],true).some(i=>i.message.includes('sur place')));});
test('deactivated motion has no movement diagnostic',()=>{const d=newCinematic(),a=actor();a.movement={...newMovement(a),enabled:false,duration:200};a.motion=newMotion('none');d.shots[0].actors=[a];upgradeCinematicFormat(d);assert.ok(!diagnose(d,[asset],true).some(i=>i.message.includes('trajet')||i.message.includes('effet')));});

test('centering oversized rotated props never creates out-of-schema coordinates',()=>{const a=actor();a.width=2;a.height=2;a.pivot='bottom';a.rotation=180;const centered=centeredObject(a);assert.ok(centered.x>=-1&&centered.x<=2&&centered.y>=-1&&centered.y<=2);});

test('arrival movement travels from parameterized origin A to exact resting pose B while fading in', () => {
  const a = actor();
  a.x = 0.45; a.y = 0.5;
  a.entry = { preset: 'fade', delay: 0.4, duration: 0.8 };
  a.movement = { enabled: true, mode: 'arrive', dx: -0.2, dy: 0.1, duration: 1.6, delay: 0, easing: 'linear', repeat: 'once' };
  const rest = restPose(a);
  assert.equal(movementStart(a), 0.4);

  // Hidden at origin A before entry delay.
  const before = actorPose(a, 0.2);
  near(before.opacity, 0);
  near(before.x, (a.x - 0.2) * 1600);
  near(before.y, (a.y + 0.1) * 900);

  // Mid-fade: already moving along A -> B with partial opacity and forward walk direction.
  const midFade = actorPose(a, 0.8);
  near(midFade.opacity, a.opacity * 0.5);
  near(midFade.x, (a.x - 0.15) * 1600);
  near(midFade.y, (a.y + 0.075) * 900);
  const timingMid = movementTimingAt(a, 0.8);
  assert.equal(timingMid.traveling, true);
  assert.equal(timingMid.directionX, 1);

  // Fade finishes before travel finishes: fully opaque, still walking toward B.
  const opaqueMid = actorPose(a, 1.2);
  near(opaqueMid.opacity, a.opacity);
  near(opaqueMid.x, (a.x - 0.1) * 1600);
  near(opaqueMid.y, (a.y + 0.05) * 900);

  // Arrives at exact resting pose B and holds it.
  samePose(actorPose(a, 2.0), rest);
  samePose(actorPose(a, 30), rest);
  assert.equal(movementTimingAt(a, 2.0).traveling, false);
});

test('departure movement with fade entry keeps waiting until entry finishes (regression)', () => {
  const a = actor();
  a.entry = { preset: 'fade', delay: 0.4, duration: 0.8 };
  a.movement = { enabled: true, dx: 0.2, dy: 0, duration: 1, delay: 0.2, easing: 'linear', repeat: 'once' };
  near(movementStart(a), 1.4);
  near(travelOffset(a, 1.0).x, 0);
  near(travelOffset(a, 1.9).x, 160);
});

test('arrival movement with curved path, non-fade entry, pingpong, continue template, schema, and diagnostics', () => {
  const a = actor();
  a.x = 0.5; a.y = 0.5;
  const base = { enabled: true, mode: 'arrive' as const, dx: -0.25, dy: 0, duration: 2, delay: 0, easing: 'linear' as const, repeat: 'pingpong' as const };
  a.movement = setMovementBend(base, 0, -90);
  near(a.movement.bend!, -0.1);
  // Start at A = (0.25, 0.5), bow UP by 90px at midpoint, reach B = (0.5, 0.5), return along same arc.
  near(actorPose(a, 0).x, 0.25 * 1600); near(actorPose(a, 0).y, 0.5 * 900);
  near(actorPose(a, 1).x, 0.375 * 1600); near(actorPose(a, 1).y, 0.5 * 900 - 90);
  near(actorPose(a, 2).x, 0.5 * 1600); near(actorPose(a, 2).y, 0.5 * 900);
  near(actorPose(a, 3).x, 0.375 * 1600); near(actorPose(a, 3).y, 0.5 * 900 - 90);
  assert.equal(movementTimingAt(a, 0.5).directionX, 1);
  assert.equal(movementTimingAt(a, 2.5).directionX, -1);

  // Non-fade entry (left) enters to A first, then travels A -> B after entryEnd.
  const b = actor();
  b.x = 0.5; b.y = 0.5;
  b.entry = { preset: 'left', delay: 0, duration: 1 };
  b.movement = { enabled: true, mode: 'arrive', dx: -0.2, dy: 0, duration: 1, delay: 0, easing: 'linear', repeat: 'once' };
  near(movementStart(b), 1);
  near(actorPose(b, 0).x, -b.width * 1600);
  near(actorPose(b, 1).x, 0.3 * 1600);
  near(actorPose(b, 2).x, 0.5 * 1600);

  // Continue template lands at resting pose B after a completed arrival, or intermediate point if cut short.
  const d = newCinematic();
  d.shots[0].duration = 3;
  const c = actor();
  c.x = 0.5; c.y = 0.5;
  c.entry = { preset: 'fade', delay: 0.5, duration: 1 };
  c.movement = { enabled: true, mode: 'arrive', dx: -0.2, dy: 0, duration: 1.5, delay: 0, easing: 'linear', repeat: 'once' };
  d.shots[0].actors = [c];
  upgradeCinematicFormat(d);
  assert.deepEqual(validationIssues(d), []);
  assert.deepEqual(parseCinematic(JSON.parse(JSON.stringify(d))).shots[0].actors[0].movement, c.movement);
  const continued = createTemplate(d.shots[0], 'continue');
  near(continued.actors[0].x, 0.5);
  assert.equal(continued.actors[0].movement?.enabled, false);

  // Diagnostics: off-screen origin A and stationary arrival.
  const off = actor();
  off.x = 0.2; off.y = 0.4;
  off.movement = { enabled: true, mode: 'arrive', dx: -0.8, dy: 0, duration: 1, delay: 0, easing: 'smooth', repeat: 'once' };
  const docDiag = newCinematic();
  docDiag.shots[0].actors = [off];
  upgradeCinematicFormat(docDiag);
  assert.ok(diagnose(docDiag, [asset], true).some(i => i.message.includes('point de départ') && i.severity === 'info'));
  off.movement.dx = 0;
  assert.ok(diagnose(docDiag, [asset], true).some(i => i.detail?.includes('poignée A')));

  // Schema rejects unknown movement.mode.
  (off.movement as unknown as Record<string, unknown>).mode = 'teleport';
  assert.ok(validationIssues(docDiag).some(issue => issue.includes('movement.mode')));
});
