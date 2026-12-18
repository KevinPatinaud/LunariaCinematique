import test from 'node:test';
import assert from 'node:assert/strict';
import { newActor, newBubble, newCinematic, type Bubble } from '../src/shared/model.js';
import { bubbleLayout, composeShot, prepareCinematic, tailPoints, thoughtTrail } from '../src/shared/geometry.js';
import { placeBubble, applyObjectChanges } from '../src/shared/studio.js';
import { validationIssues } from '../src/shared/schema.js';
import { bubbleTextUnits } from '../src/shared/textAnimation.js';

function example(text: string, kind: Bubble['kind'] = 'speech') {
  const film = newCinematic(), shot = film.shots[0], b = newBubble(null, kind);
  b.text = text;
  if (kind !== 'thought') {
    b.style = 'simple';
    b.frameAsset = 'library://08_ui/panels/dialogue_panel_simple_v01.png';
  }
  const bubble = placeBubble(shot,b);
  shot.bubbles.push(bubble);
  return {film,shot,bubble};
}

test('dialogue and thought respect clauses, dependent words, punctuation and author breaks', () => {
  for (const kind of ['speech','thought'] as const) {
    for (const [text, expected] of [
      ['Où sont passés les humains qui prenaient soin de nous ?', ['Où sont passés les humains', 'qui prenaient soin de nous ?']],
      ['Venir de quelque part, ça ne veut pas dire pousser.', ['Venir de quelque part,', 'ça ne veut pas dire pousser.']],
      ['Bonjour, Tilleul !', ['Bonjour, Tilleul !']],
      ['\nLe jour.\n\nLa nuit…\n', ['Le jour.', '', 'La nuit…']],
      ['« Encore\u202f? »', ['« Encore ? »']]
    ] as const) {
      const {bubble, film} = example(text, kind);
      assert.equal(bubble.layoutMode, 'auto');
      assert.deepEqual(bubble.lines,expected);
      assert.equal(bubble.text,text);
      assert.equal(bubbleLayout(bubble).fontSize,28);
      assert.deepEqual(validationIssues(film),[]);
      assert.deepEqual(prepareCinematic(film).shots[0].bubbles[0], bubble);
      const box = {x:bubble.x*1600,y:bubble.y*900,width:bubble.width*1600,height:bubble.height*900};
      const tip = {x:bubble.tail.x*1600,y:bubble.tail.y*900};
      if (kind === 'thought') assert.equal(thoughtTrail(box,tip).length,3);
      else assert.ok(tailPoints(box,tip));
    }
  }
});

test('one and two lines share a narration frame, overflow grows upward', () => {
  for (const count of [1,2,3]) {
    const {bubble:b} = example(Array(count).fill('La serre dort.').join('\n'),'narration');
    assert.equal(b.width,880/1600);
    assert.equal(b.x*1600,360);
    assert.ok(Math.abs((b.y+b.height)*900-864)<1e-6);
    if (count < 3) assert.equal(b.height*900,174);
    else assert.ok(b.height*900>174);
  }
});

test('automatic geometry avoids heads, stays visible and survives switching to manual', () => {
  const {shot,bubble:b} = example('Rose… tu sais où poussent les nuages ?');
  const actor = newActor({ref:'library://roles/rose.png',path:'roles/rose.png',name:'Rose',kind:'character',folder:'roles',bytes:1,modified:0,url:'',thumbnail:''},1);
  Object.assign(actor,{x:b.x,y:b.y,width:b.width,height:b.height*2});
  shot.actors=[actor];
  b.speakerId=actor.id;
  b.tail.mode='auto';
  composeShot(shot);
  assert.ok(b.x>=.04 && b.y>=.04 && b.x+b.width<=.960001 && b.y+b.height<=.960001);
  assert.ok(b.y+b.height<=actor.y+.025*actor.height || b.y>=actor.y+.415*actor.height ||
    b.x+b.width<=actor.x+.225*actor.width || b.x>=actor.x+.775*actor.width);
  applyObjectChanges(shot,[{kind:'bubble',id:b.id,patch:{width:.5,height:.28}}]);
  b.text='Ne bouge plus.';
  composeShot(shot);
  assert.equal(b.layoutMode,'manual');
  assert.equal(b.width,.5);
  assert.equal(b.height,.28);
  assert.deepEqual(b.lines,[b.text]);
  assert.ok(placeBubble(shot,b).width < b.width);
});

test('long text, rare graphemes and edited animated lines retain every visible character', () => {
  const {shot,bubble:b} = example('Un mot.');
  const old = bubbleTextUnits(b);
  b.text='Forêt 👩🏽‍🌾 '+ 'Lunaria'.repeat(140);
  composeShot(shot);
  assert.notEqual(old,bubbleTextUnits(b));
  assert.ok(bubbleLayout(b).splitRecommended);
  assert.equal(b.lines!.join('').replace(/\s/g,''),b.text.replace(/\s/g,''));
  assert.ok(b.lines!.some(line=>line.includes('👩🏽‍🌾')));
  assert.ok(b.width<=.92 && b.height<=.92);
});
