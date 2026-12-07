'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { harness } = require('./harness');

const h = harness();
vm.createContext(h.sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'game.js'), 'utf8'), h.sandbox, { filename: 'game.js' });
h.tick(5);

// Training shift guidance progression: Espresso = beans + water
const step1 = vm.runInContext('getTrainingGuidance()', h.sandbox);
if (!step1 || step1.badge !== 'STEP 1' || step1.targetX !== 140) {
  throw new Error('Expected STEP 1 guidance at BEANS: ' + JSON.stringify(step1));
}

// Collect beans + extra wrong milk, test full-cup cap & Q dump guidance
vm.runInContext('player.x = 126; act();', h.sandbox);
const step2 = vm.runInContext('getTrainingGuidance()', h.sandbox);
if (!step2 || step2.badge !== 'STEP 2' || step2.targetX !== 484) {
  throw new Error('Expected STEP 2 guidance at WATER: ' + JSON.stringify(step2));
}

vm.runInContext('player.x = 298; act();', h.sandbox);
const wrongGuide = vm.runInContext('getTrainingGuidance()', h.sandbox);
if (!wrongGuide || !wrongGuide.prompt.includes('press Q')) {
  throw new Error('Expected dump hint for mismatched ingredient: ' + JSON.stringify(wrongGuide));
}

// Attempt third ingredient when cup is full -> rejected
vm.runInContext('player.x = 470; act();', h.sandbox);
if (vm.runInContext('cup.length', h.sandbox) !== 2) {
  throw new Error('Cup accepted more than 2 ingredients');
}
if (!h.elements.get('message').textContent.includes('cup is full')) {
  throw new Error('Full cup message missing');
}

// Dump cup with Q helper and build correct Espresso
vm.runInContext('trashCup();', h.sandbox);
if (vm.runInContext('cup.length', h.sandbox) !== 0) throw new Error('trashCup did not empty cup');
vm.runInContext('player.x = 126; act(); player.x = 470; act();', h.sandbox);
if (!vm.runInContext('cupMatchesCurrent()', h.sandbox)) {
  throw new Error('cupMatchesCurrent should be true for Espresso');
}
const step3 = vm.runInContext('getTrainingGuidance()', h.sandbox);
if (!step3 || step3.badge !== 'SERVE') {
  throw new Error('Expected SERVE guidance when cup matches: ' + JSON.stringify(step3));
}

// Rush Hour: speed tip bonus, order patience expiry, invulnerability window, and timer bar width
vm.runInContext('loadLevel(1); score = 0;', h.sandbox);
if (vm.runInContext('getTrainingGuidance()', h.sandbox) !== null) {
  throw new Error('Training guidance should be null in Rush Hour');
}
vm.runInContext('cup = currentRecipe().items.slice(); player.x = HATCH_X + 12; serve();', h.sandbox);
const rushServe = vm.runInContext('({ score, scoreGainText, timeWidth: dom.timeBar.style.width })', h.sandbox);
if (rushServe.score <= 120) {
  throw new Error('Rush Hour quick-serve tip bonus was not awarded: ' + JSON.stringify(rushServe));
}
if (!rushServe.scoreGainText.startsWith('+')) {
  throw new Error('Score delta text missing: ' + JSON.stringify(rushServe));
}
if (rushServe.timeWidth !== '100.0%') {
  throw new Error('Unexpected initial timeBar width: ' + rushServe.timeWidth);
}

// Patience expiration costs 1 satisfaction and empties cup
vm.runInContext('cup = ["beans"]; patience = 0.02;', h.sandbox);
h.tick(5);
const expired = vm.runInContext('({ satisfaction, cupLen: cup.length })', h.sandbox);
if (expired.satisfaction !== 2 || expired.cupLen !== 0) {
  throw new Error('Patience expiry failed: ' + JSON.stringify(expired));
}

// Invulnerability prevents immediate double-hit
vm.runInContext('blockerGrace = 0; player.invuln = 1.0; player.x = level.blockers[0].x + 4;', h.sandbox);
h.tick(2);
if (vm.runInContext('satisfaction', h.sandbox) !== 2) {
  throw new Error('Invulnerability did not protect player from double-hit');
}

// Restart clears visual effect queues
vm.runInContext('restartLevel();', h.sandbox);
const clean = vm.runInContext('({ floats: floatingTexts.length, rings: impactRings.length, shake: screenShake })', h.sandbox);
if (clean.floats !== 0 || clean.rings !== 0 || clean.shake !== 0) {
  throw new Error('Restart did not reset visual effect queues: ' + JSON.stringify(clean));
}

console.log('gameplay ok - guidance, cup dump/cap, rush hour tips, expiry, invuln and cleanup verified');
